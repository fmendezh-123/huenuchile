// Ayudas comunes para las funciones de Vercel: CORS, leer el cuerpo y responder.
const { admin } = require("./firebase");

// Dominios que pueden llamar al servidor (separados por coma). Vacío = cualquiera (solo para pruebas).
const PERMITIDOS = (process.env.ORIGENES_PERMITIDOS || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);

function cors(req, res, metodos = "POST, OPTIONS") {
  const origen = req.headers.origin || "";
  const ok = !PERMITIDOS.length || PERMITIDOS.includes(origen);
  res.setHeader("Access-Control-Allow-Origin", ok ? origen || "*" : PERMITIDOS[0]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", metodos);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") { res.status(204).end(); return true; }
  return false;
}

function cuerpo(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === "string") { try { return JSON.parse(b); } catch { return {}; } }
  return b;
}

/** uid de la clienta si mandó su token de Firebase (Authorization: Bearer ...); si no, null. */
async function usuarioDe(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  try { return (await admin.auth().verifyIdToken(h.slice(7))).uid; } catch { return null; }
}

// Tiendas a las que Webpay puede devolver a la clienta (tienen pago-resultado.html).
const TIENDAS = ["https://huenuchile.cl", "https://www.huenuchile.cl", "https://huenuchile.vercel.app"];

/** Origen de la tienda que hizo la compra, si es una tienda conocida (o localhost); si no, null. */
function tiendaDe(req) {
  const origen = String(req.headers.origin || "").replace(/\/+$/, "");
  if (TIENDAS.includes(origen) || PERMITIDOS.includes(origen)) return origen;
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origen)) return origen;
  return null;
}

module.exports = { cors, cuerpo, usuarioDe, tiendaDe };
