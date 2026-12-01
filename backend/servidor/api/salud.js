// GET /api/salud  ·  Para revisar que el servidor está arriba y bien configurado (no muestra secretos).
const { ambiente } = require("../lib/transbank");
const { correoConfigurado } = require("../lib/correo");

module.exports = async (req, res) => {
  res.status(200).json({
    ok: true, webpay: ambiente, correo: correoConfigurado,
    tienda: process.env.URL_TIENDA || "(falta URL_TIENDA)",
    cron: !!process.env.CRON_SECRET,
  });
};
