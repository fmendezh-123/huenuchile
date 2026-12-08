// POST /api/reembolsar-pago   cuerpo: { "pedidoId": "...", "monto": 1000 (opcional: sin monto = todo lo que queda) }
// Solo la admin (Authorization: Bearer <token de Firebase>). Reembolsa en Webpay todo o parte de un pedido pagado.
// Si se reembolsa el total, el pedido queda cancelado y los productos vuelven al stock.
const { admin, db } = require("../lib/firebase");
const { reembolsarTransaccion } = require("../lib/transbank");
const { cancelarYDevolverStock } = require("../lib/pedidos");
const { cors, cuerpo, usuarioDe } = require("../lib/http");

module.exports = async (req, res) => {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });

  try {
    const uid = await usuarioDe(req);
    const perfil = uid ? await db.doc(`usuarios/${uid}`).get() : null;
    if (!perfil?.exists || perfil.data().rol !== "admin")
      return res.status(403).json({ error: "Solo la administradora puede hacer reembolsos." });

    const { pedidoId, monto } = cuerpo(req);
    if (!/^[A-Za-z0-9]{10,26}$/.test(String(pedidoId || ""))) return res.status(400).json({ error: "Pedido no válido." });

    const ref = db.doc(`pedidos/${pedidoId}`);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "El pedido no existe." });
    const p = snap.data();
    if (p.metodoPago !== "webpay" || !p.referenciaPago)
      return res.status(400).json({ error: "Solo se pueden reembolsar pedidos pagados con Webpay." });
    if (!["pagado", "enviado", "entregado"].includes(p.estado))
      return res.status(409).json({ error: `El pedido está ${p.estado}; no se puede reembolsar.` });

    const yaReembolsado = p.montoReembolsado || 0;
    const restante = p.total - yaReembolsado;
    const aReembolsar = monto === undefined || monto === null || monto === "" ? restante : Math.round(Number(monto));
    if (!(aReembolsar > 0 && aReembolsar <= restante))
      return res.status(400).json({ error: `El monto debe ser entre $1 y $${restante.toLocaleString("es-CL")}.` });

    const r = await reembolsarTransaccion(p.referenciaPago, aReembolsar);
    const total = yaReembolsado + aReembolsar;

    await ref.update({
      montoReembolsado: total,
      reembolsos: admin.firestore.FieldValue.arrayUnion({
        monto: aReembolsar,
        tipo: r.type || "",
        codigoAutorizacion: r.authorization_code || "",
        codigoRespuesta: r.response_code ?? null,
        fecha: new Date().toISOString(),
        por: uid,
      }),
      actualizadoEn: admin.firestore.FieldValue.serverTimestamp(),
    });

    let cancelado = false;
    if (total >= p.total) {
      cancelado = await cancelarYDevolverStock(pedidoId, "reembolso total en Webpay", ["pagado", "enviado", "entregado"]);
    }

    return res.status(200).json({ ok: true, tipo: r.type, monto: aReembolsar, montoReembolsado: total, cancelado });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: e.message || "No se pudo reembolsar." });
  }
};
