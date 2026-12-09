// POST /api/crear-pago   cuerpo: { "pedidoId": "..." }
// Revisa el pedido en Firestore, crea la transacción en Webpay y devuelve { url, token }.
// La página luego envía al cliente a Webpay con un formulario POST (token_ws).
const { admin, db } = require("../lib/firebase");
const { crearTransaccion, ambiente } = require("../lib/transbank");
const { cors, tiendaDe } = require("../lib/http");

module.exports = async (req, res) => {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });

  try {
    const cuerpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const pedidoId = String(cuerpo.pedidoId || "");
    if (!/^[A-Za-z0-9]{10,26}$/.test(pedidoId)) return res.status(400).json({ error: "Número de pedido no válido." });

    const ref = db.doc(`pedidos/${pedidoId}`);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "El pedido no existe." });
    const pedido = snap.data();
    if (pedido.metodoPago !== "webpay") return res.status(400).json({ error: "Este pedido no es para pagar con Webpay." });
    if (pedido.estado !== "pendiente") return res.status(409).json({ error: `El pedido ya está ${pedido.estado}.` });
    if (pedido.venceEn && pedido.venceEn.toMillis() < Date.now())
      return res.status(410).json({ error: "El tiempo para pagar este pedido terminó. Haz el pedido de nuevo." });

    const base = `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
    // Webpay muestra la orden de compra a la clienta y en el comprobante: va el número corto (1001…).
    // El id largo de Firestore viaja como sesión, y con él se encuentra el pedido al volver.
    const { token, url } = await crearTransaccion({
      // En integración el código de comercio es compartido por todos los que prueban: el número solo (1044)
      // choca con órdenes ajenas y los reembolsos parciales no encuentran la transacción. Se agrega un sufijo único.
      ordenCompra: ambiente === "produccion"
        ? String(pedido.numero || pedidoId)
        : `HU${pedido.numero || ""}-${Date.now().toString(36)}`.slice(0, 26),
      sesion: pedidoId, monto: pedido.total,
      urlRetorno: `${base}/api/confirmar-pago`,
    });
    // Webpay devuelve a la clienta a la misma tienda donde compró (huenuchile.cl o huenuchile.vercel.app).
    await ref.update({ referenciaPago: token, urlTienda: tiendaDe(req), actualizadoEn: admin.firestore.FieldValue.serverTimestamp() });
    return res.status(200).json({ url, token });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "No se pudo iniciar el pago con Webpay. Intenta de nuevo." });
  }
};
