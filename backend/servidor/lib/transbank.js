// Webpay Plus (API REST v1.2). Por defecto usa el ambiente de INTEGRACIÓN (pruebas, sin dinero real)
// con las credenciales públicas de Transbank. Para cobrar de verdad, la clienta debe tener su
// código de comercio y llave, y se cambian las variables TBK_AMBIENTE, TBK_CODIGO_COMERCIO y TBK_API_KEY.
const AMBIENTES = {
  integracion: "https://webpay3gint.transbank.cl",
  produccion: "https://webpay3g.transbank.cl",
};
const ambiente = process.env.TBK_AMBIENTE === "produccion" ? "produccion" : "integracion";
const BASE = AMBIENTES[ambiente] + "/rswebpaytransaction/api/webpay/v1.2/transactions";
const CODIGO = process.env.TBK_CODIGO_COMERCIO || "597055555532";
const LLAVE = process.env.TBK_API_KEY || "579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C";

async function llamar(metodo, ruta, cuerpo) {
  const r = await fetch(BASE + ruta, {
    method: metodo,
    headers: { "Tbk-Api-Key-Id": CODIGO, "Tbk-Api-Key-Secret": LLAVE, "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Transbank ${r.status}: ${datos.error_message || "error"}`);
  return datos;
}

/** Crea la transacción. Devuelve { token, url }. */
const crearTransaccion = ({ ordenCompra, sesion, monto, urlRetorno }) =>
  llamar("POST", "", { buy_order: ordenCompra, session_id: sesion, amount: monto, return_url: urlRetorno });

/** Confirma (commit) la transacción. Aprobada si status === "AUTHORIZED" y response_code === 0. */
const confirmarTransaccion = (token) => llamar("PUT", "/" + encodeURIComponent(token));

/** Consulta el estado sin confirmar. */
const estadoTransaccion = (token) => llamar("GET", "/" + encodeURIComponent(token));

/** Reembolsa (anula) todo o parte de una transacción pagada. Devuelve { type: "REVERSED"|"NULLIFIED", ... }. */
const reembolsarTransaccion = (token, monto) =>
  llamar("POST", "/" + encodeURIComponent(token) + "/refunds", { amount: monto });

module.exports = { ambiente, crearTransaccion, confirmarTransaccion, estadoTransaccion, reembolsarTransaccion };
