// POST /api/validar-cupon   cuerpo: { "codigo": "HUENU10" }
// Responde { codigo, porcentaje } o { error } (400). Solo informa: el descuento real se aplica en crear-pedido.
const { cors, cuerpo } = require("../lib/http");
const { validarCupon, ErrorCliente } = require("../lib/pedidos");

module.exports = async (req, res) => {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  try {
    return res.status(200).json(await validarCupon(cuerpo(req).codigo));
  } catch (e) {
    if (e instanceof ErrorCliente) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "No se pudo revisar el cupón." });
  }
};
