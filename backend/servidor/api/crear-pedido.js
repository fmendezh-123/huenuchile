// POST /api/crear-pedido
// cuerpo: { cliente, metodoPago, metodoEntrega, aceptaDatos: true, cupon?, items: [{productoId, color, cantidad}] }
// Responde { id, numero, total, subtotal, descuento, venceEn, items, metodoPago }.
const { cors, cuerpo, usuarioDe } = require("../lib/http");
const { crearPedido, ErrorCliente } = require("../lib/pedidos");
const { avisarPedido } = require("../lib/correo");

module.exports = async (req, res) => {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  try {
    const p = await crearPedido(cuerpo(req), await usuarioDe(req));
    // Webpay/MercadoPago avisan recién cuando el pago se confirma; transferencia avisa altiro (con datos bancarios).
    if (p.metodoPago === "transferencia") await avisarPedido(p, "creado");
    return res.status(200).json({ id: p.id, numero: p.numero, total: p.total, subtotal: p.subtotal, descuento: p.descuento,
      cupon: p.cupon, venceEn: p.venceEn.toISOString(), items: p.items, metodoPago: p.metodoPago, metodoEntrega: p.metodoEntrega });
  } catch (e) {
    if (e instanceof ErrorCliente) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "No se pudo crear el pedido. Intenta de nuevo." });
  }
};
