// GET /api/liberar-vencidos  ·  Cancela los pedidos pendientes vencidos y devuelve su stock.
// Lo llaman: el cron de Vercel (1 vez al día, plan gratis) y el de GitHub Actions (cada 10 min).
// Además, crear-pedido lo ejecuta antes de cada compra. Protegido con CRON_SECRET.
const { liberarVencidos } = require("../lib/pedidos");

module.exports = async (req, res) => {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.authorization !== `Bearer ${secreto}`) return res.status(401).json({ error: "No autorizado" });
  try {
    const cancelados = await liberarVencidos();
    return res.status(200).json({ cancelados: cancelados.length, ids: cancelados });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
};
