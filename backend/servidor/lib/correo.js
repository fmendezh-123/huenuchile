// Correos automáticos con el ID del pedido (Gmail + contraseña de aplicación).
// Variables en Vercel: GMAIL_USUARIO, GMAIL_CLAVE_APP (16 letras, sin espacios) y CORREO_DUENA.
// Si faltan, no se envía nada y el pedido sigue funcionando igual (solo queda el aviso en el log).
const nodemailer = require("nodemailer");
const { db } = require("./firebase");

const USUARIO = process.env.GMAIL_USUARIO || "";
const CLAVE = (process.env.GMAIL_CLAVE_APP || "").replace(/\s+/g, "");
const DUENA = process.env.CORREO_DUENA || "";
const URL_TIENDA = (process.env.URL_TIENDA || "").replace(/\/+$/, "");

const transporte = USUARIO && CLAVE
  ? nodemailer.createTransport({ service: "gmail", auth: { user: USUARIO, pass: CLAVE } })
  : null;

const pesos = (n) => "$" + Number(n || 0).toLocaleString("es-CL");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ENTREGA = { retiro: "Retiro presencial", bluexpress: "Blue Express (envío por pagar)", starken: "Starken (envío por pagar)" };
const PAGO = { transferencia: "Transferencia bancaria", webpay: "Webpay", mercadopago: "MercadoPago" };

function tablaItems(p) {
  const filas = p.items.map((i) =>
    `<tr><td>${esc(i.nombre)}${i.colorNombre ? " · " + esc(i.colorNombre) : ""}</td><td align="center">${i.cantidad}</td><td align="right">${pesos(i.subtotal)}</td></tr>`).join("");
  const desc = p.descuento ? `<tr><td colspan="2">Descuento (${esc(p.cupon?.codigo)})</td><td align="right">-${pesos(p.descuento)}</td></tr>` : "";
  return `<table cellpadding="6" style="border-collapse:collapse;width:100%;max-width:520px;font-size:14px">
    <tr style="background:#f3e9e4"><th align="left">Producto</th><th>Cant.</th><th align="right">Subtotal</th></tr>${filas}${desc}
    <tr><td colspan="2"><b>Total</b></td><td align="right"><b>${pesos(p.total)}</b></td></tr></table>`;
}

async function datosTransferencia() {
  const d = await db.doc("configuracion/tienda").get();
  return (d.exists && d.data().datosTransferencia) || {};
}

async function enviar(para, asunto, html) {
  if (!transporte) { console.warn("Correo NO enviado (faltan GMAIL_USUARIO / GMAIL_CLAVE_APP):", asunto); return false; }
  if (!para) return false;
  await transporte.sendMail({ from: `"Huenu Chile" <${USUARIO}>`, to: para, subject: asunto, html });
  return true;
}

/** momento: "creado" (al hacer el pedido) o "pagado" (al confirmarse el pago). Nunca lanza error. */
async function avisarPedido(p, momento) {
  try {
    const id = p.numero || p.id; // número corto (los pedidos antiguos no lo tienen)
    let extra = "";
    if (momento === "creado" && p.metodoPago === "transferencia") {
      const t = await datosTransferencia();
      extra = `<h3>Datos para transferir</h3>
        <p>Banco: ${esc(t.banco)}<br>Tipo de cuenta: ${esc(t.tipoCuenta)}<br>N° de cuenta: ${esc(t.numeroCuenta)}<br>
        RUT: ${esc(t.rut)}<br>Titular: ${esc(t.titular)}<br>Monto: <b>${pesos(p.total)}</b><br>
        En el comentario de la transferencia escribe tu número de pedido: <b>${esc(id)}</b></p>
        <p><b>Tienes 24 horas para transferir.</b> Si no, el pedido se anula y los productos vuelven a la tienda.</p>`;
    }
    const titulo = momento === "pagado" ? "¡Recibimos tu pago!" : "¡Gracias por tu pedido!";
    const seguimiento = URL_TIENDA ? `<p>Puedes revisar tu pedido en <a href="${URL_TIENDA}">${URL_TIENDA}</a>.</p>` : "";
    const htmlClienta = `<div style="font-family:Arial,sans-serif;color:#333">
      <h2>${titulo}</h2><p>Hola ${esc(p.cliente.nombre)}, tu número de pedido es <b>${esc(id)}</b>.</p>
      ${tablaItems(p)}<p>Pago: ${PAGO[p.metodoPago]}<br>Entrega: ${ENTREGA[p.metodoEntrega] || ""}</p>${extra}${seguimiento}
      <p>Cariños,<br>Huenu Chile</p></div>`;
    await enviar(p.cliente.email, `Huenu Chile · Pedido ${id} ${momento === "pagado" ? "pagado" : "recibido"}`, htmlClienta);

    const dir = p.cliente.direccion;
    const htmlDuena = `<div style="font-family:Arial,sans-serif;color:#333">
      <h2>${momento === "pagado" ? "Pedido pagado" : "Nuevo pedido"}: ${esc(id)}</h2>
      <p>Clienta: ${esc(p.cliente.nombre)} · ${esc(p.cliente.rut)}<br>Correo: ${esc(p.cliente.email)} · Teléfono: ${esc(p.cliente.telefono)}<br>
      Pago: ${PAGO[p.metodoPago]} · Estado: <b>${momento === "pagado" ? "pagado" : "pendiente"}</b><br>
      Entrega: ${ENTREGA[p.metodoEntrega] || ""}${dir ? `<br>Dirección: ${esc(dir.calle)} ${esc(dir.numero)} ${esc(dir.depto)}, ${esc(dir.comuna)}, ${esc(dir.region)}` : ""}</p>
      ${tablaItems(p)}</div>`;
    await enviar(DUENA, `Huenu · ${momento === "pagado" ? "Pagado" : "Nuevo pedido"} ${id} · ${pesos(p.total)}`, htmlDuena);
    return true;
  } catch (e) {
    console.error("Error enviando correo", e);
    return false;
  }
}

module.exports = { avisarPedido, correoConfigurado: !!transporte };
