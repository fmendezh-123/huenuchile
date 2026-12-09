// Webpay vuelve aquí (return_url) al terminar, por GET o POST según el caso.
// Confirma el pago con Transbank, marca el pedido y redirige a la tienda:
//   URL_TIENDA/pago-resultado.html?pedido=NUMERO&estado=pagado|rechazado|anulado|error
const { admin, db } = require("../lib/firebase");
const { confirmarTransaccion } = require("../lib/transbank");
const { cancelarYDevolverStock } = require("../lib/pedidos");
const { avisarPedido } = require("../lib/correo");

const URL_TIENDA = (process.env.URL_TIENDA || "").replace(/\/+$/, "");

function leerParametros(req) {
  let cuerpo = req.body || {};
  if (typeof cuerpo === "string") cuerpo = Object.fromEntries(new URLSearchParams(cuerpo));
  return { ...(req.query || {}), ...cuerpo };
}

async function volverATienda(res, pedidoId, estado) {
  // Se muestra el número corto (1001…); si no se puede leer, el id largo.
  let visible = pedidoId || "";
  let tienda = URL_TIENDA;
  try {
    const d = pedidoId ? (await db.doc(`pedidos/${pedidoId}`).get()).data() : null;
    visible = d?.numero || pedidoId;
    if (d?.urlTienda) tienda = d.urlTienda; // vuelve a la tienda donde se compró
  } catch (e) { console.error(e); }
  const destino = `${tienda}/pago-resultado.html?pedido=${encodeURIComponent(visible)}&estado=${estado}`;
  res.statusCode = 303;
  res.setHeader("Location", destino);
  res.end();
}

module.exports = async (req, res) => {
  const p = leerParametros(req);
  const tokenWs = p.token_ws;
  const tbkToken = p.TBK_TOKEN;
  // La orden de compra es el número corto; el id del pedido en Firestore viaja como sesión.
  // (Las transacciones creadas antes de este cambio traían el id en ambos campos.)
  const idValido = (v) => (/^[A-Za-z0-9]{1,40}$/.test(String(v || "")) ? String(v) : "");
  const ordenCompra = idValido(p.TBK_ID_SESION) || idValido(p.TBK_ORDEN_COMPRA);

  try {
    // Pago anulado por el cliente ("Anular compra y volver") o tiempo agotado: no hay token_ws válido.
    if (!tokenWs || (tokenWs && tbkToken)) {
      const pedidoId = ordenCompra || "";
      if (pedidoId) await cancelarYDevolverStock(pedidoId, tbkToken ? "pago anulado en Webpay" : "tiempo agotado en Webpay");
      return volverATienda(res, pedidoId, "anulado");
    }

    // Si el pedido ya no está pendiente (venció, o la clienta reintentó y se liberó el stock),
    // NO se confirma: Webpay no cobra una transacción sin confirmar.
    const previo = await db.collection("pedidos").where("referenciaPago", "==", tokenWs).limit(1).get();
    if (!previo.empty && previo.docs[0].data().estado !== "pendiente")
      return volverATienda(res, previo.docs[0].id, "anulado");

    // Flujo normal: confirmar (commit) con Transbank
    const r = await confirmarTransaccion(tokenWs);
    const pedidoId = r.session_id || r.buy_order;
    const ref = db.doc(`pedidos/${pedidoId}`);
    const snap = await ref.get();
    if (!snap.exists) return volverATienda(res, pedidoId, "error");
    const pedido = snap.data();

    const aprobado = r.status === "AUTHORIZED" && r.response_code === 0 && r.amount === pedido.total;
    if (aprobado) {
      await ref.update({
        estado: "pagado",
        referenciaPago: tokenWs,
        pagoWebpay: {
          codigoAutorizacion: r.authorization_code || "",
          tarjeta: r.card_detail?.card_number ? "**** " + r.card_detail.card_number : "",
          tipoPago: r.payment_type_code || "",
          cuotas: r.installments_number || 0,
          monto: r.amount,
          fecha: r.transaction_date || "",
        },
        actualizadoEn: admin.firestore.FieldValue.serverTimestamp(),
      });
      await avisarPedido({ id: pedidoId, ...pedido, estado: "pagado" }, "pagado");
      return volverATienda(res, pedidoId, "pagado");
    }
    await cancelarYDevolverStock(pedidoId, `pago rechazado (código ${r.response_code})`);
    return volverATienda(res, pedidoId, "rechazado");
  } catch (e) {
    console.error(e);
    return volverATienda(res, ordenCompra || "", "error");
  }
};
