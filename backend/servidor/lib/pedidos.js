// Lógica de pedidos en el servidor (reemplaza a Cloud Functions, que no existe en el plan Spark).
const { admin, db } = require("./firebase");

const METODOS_PAGO = ["transferencia", "webpay", "mercadopago"];
const METODOS_ENTREGA = ["retiro", "bluexpress", "starken"];
const MINUTOS_PARA_PAGAR = { webpay: 15, mercadopago: 15, transferencia: 24 * 60 };
const ahoraServidor = () => admin.firestore.FieldValue.serverTimestamp();

// Número corto que ve la clienta: 1001, 1002, 1003… (el id largo de Firestore sigue siendo el interno).
const ULTIMO_NUMERO_INICIAL = 1000;
const refContador = () => db.doc("contadores/pedidos");

class ErrorCliente extends Error {}

const texto = (v, max = 200) => String(v ?? "").trim().slice(0, max);

/** Revisa y limpia los datos del formulario de compra. Lanza ErrorCliente si falta algo. */
function validarDatos({ cliente, metodoPago, metodoEntrega, aceptaDatos, items }) {
  if (aceptaDatos !== true) throw new ErrorCliente("Debes aceptar el uso de tus datos personales para comprar.");
  if (!METODOS_PAGO.includes(metodoPago)) throw new ErrorCliente("Método de pago no válido.");
  if (!METODOS_ENTREGA.includes(metodoEntrega)) throw new ErrorCliente("Elige retiro presencial, Blue Express o Starken.");
  if (!Array.isArray(items) || !items.length) throw new ErrorCliente("El carrito está vacío.");
  if (items.length > 50) throw new ErrorCliente("Demasiados productos en un pedido.");

  const c = cliente || {};
  const limpio = { nombre: texto(c.nombre), rut: texto(c.rut, 15), email: texto(c.email).toLowerCase(), telefono: texto(c.telefono, 20) };
  const falta = Object.entries(limpio).filter(([, v]) => !v).map(([k]) => k);
  if (metodoEntrega !== "retiro") {
    const d = c.direccion || {};
    limpio.direccion = { calle: texto(d.calle), numero: texto(d.numero, 20), depto: texto(d.depto, 30), comuna: texto(d.comuna, 60), region: texto(d.region, 60) };
    ["calle", "numero", "comuna"].forEach((k) => { if (!limpio.direccion[k]) falta.push("dirección: " + k); });
  } else limpio.direccion = null;
  if (falta.length) throw new ErrorCliente("Faltan datos: " + falta.join(", "));
  if (!/^\S+@\S+\.\S+$/.test(limpio.email)) throw new ErrorCliente("El correo no es válido.");
  if (!rutValido(limpio.rut)) throw new ErrorCliente("El RUT no es válido.");

  const lineas = items.map((it) => {
    const cantidad = Math.floor(Number(it.cantidad));
    if (!(cantidad > 0 && cantidad <= 99)) throw new ErrorCliente("Cantidad no válida.");
    const productoId = texto(it.productoId, 100);
    if (!productoId || productoId.includes("/")) throw new ErrorCliente("Producto no válido.");
    return { productoId, color: it.color ? texto(it.color, 50) : null, cantidad };
  });
  return { cliente: limpio, lineas };
}

/** RUT chileno con dígito verificador (acepta 11.111.111-1, 11111111-1 o 111111111). */
function rutValido(rut) {
  const r = String(rut).replace(/[.\-\s]/g, "").toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(r)) return false;
  let suma = 0, mult = 2;
  for (let i = r.length - 2; i >= 0; i--) { suma += Number(r[i]) * mult; mult = mult === 7 ? 2 : mult + 1; }
  const dv = 11 - (suma % 11);
  return r.at(-1) === (dv === 11 ? "0" : dv === 10 ? "K" : String(dv));
}

/** Lee un cupón y dice si sirve. Devuelve { codigo, porcentaje } o lanza ErrorCliente. */
function revisarCupon(snap) {
  if (!snap.exists) throw new ErrorCliente("El cupón no existe.");
  const c = snap.data();
  if (c.activo !== true) throw new ErrorCliente("El cupón no está activo.");
  if (c.fechaExpiracion && c.fechaExpiracion.toMillis() < Date.now()) throw new ErrorCliente("El cupón ya venció.");
  const porcentaje = Number(c.porcentajeDescuento);
  if (!(porcentaje > 0 && porcentaje <= 100)) throw new ErrorCliente("El cupón no es válido.");
  return { codigo: snap.id, porcentaje };
}

const refCupon = (codigo) => db.doc(`cupones/${texto(codigo, 40).toUpperCase().replace(/\//g, "")}`);

async function validarCupon(codigo) {
  if (!texto(codigo)) throw new ErrorCliente("Escribe un cupón.");
  return revisarCupon(await refCupon(codigo).get());
}

/**
 * Crea el pedido "pendiente" y reserva el stock en una sola transacción.
 * Precios y descuento se leen de la base de datos (el navegador no puede inventarlos).
 */
async function crearPedido(datos, usuarioId = null) {
  const { cliente, lineas } = validarDatos(datos);
  const { metodoPago, metodoEntrega } = datos;
  await liberarVencidos().catch((e) => console.error("liberarVencidos", e)); // devuelve stock dormido antes de reservar
  // Si la misma clienta volvió de Webpay sin pagar (botón Atrás, cerró la pestaña) y reintenta,
  // su intento anterior todavía reserva el stock: se libera para que pueda comprar de nuevo.
  await liberarIntentosWebpay(cliente.email).catch((e) => console.error("liberarIntentosWebpay", e));

  const refPedido = db.collection("pedidos").doc();
  const venceEn = new Date(Date.now() + MINUTOS_PARA_PAGAR[metodoPago] * 60000);

  return db.runTransaction(async (tx) => {
    const porProducto = new Map();
    for (const l of lineas) {
      if (!porProducto.has(l.productoId)) porProducto.set(l.productoId, []);
      porProducto.get(l.productoId).push(l);
    }
    // 1) Leer todo primero
    const leidos = new Map();
    for (const id of porProducto.keys()) {
      const d = await tx.get(db.doc(`productos/${id}`));
      if (!d.exists || !d.data().activo) throw new ErrorCliente(`El producto ${id} ya no está disponible.`);
      leidos.set(id, d.data());
    }
    const contador = await tx.get(refContador());
    const numero = ((contador.exists && contador.data().ultimo) || ULTIMO_NUMERO_INICIAL) + 1;
    const cupon = datos.cupon ? revisarCupon(await tx.get(refCupon(datos.cupon))) : null;

    // 2) Revisar stock y armar ítems con el precio real
    const items = [];
    let subtotal = 0;
    for (const [id, ls] of porProducto) {
      const p = leidos.get(id);
      const variantes = JSON.parse(JSON.stringify(p.variantes || {}));
      const controla = Object.keys(variantes).length > 0;
      let unidades = 0;
      for (const { color, cantidad } of ls) {
        if (controla) {
          const v = variantes[color];
          if (!v) throw new ErrorCliente(`Elige un color para "${p.nombre}".`);
          if ((v.stock || 0) < cantidad) throw new ErrorCliente(`Solo quedan ${v.stock || 0} de "${p.nombre}" en ${v.nombre || color}.`);
          v.stock -= cantidad;
        }
        subtotal += p.precio * cantidad;
        unidades += cantidad;
        items.push({ productoId: id, nombre: p.nombre, color: controla ? color : null,
          colorNombre: controla ? variantes[color].nombre || color : null,
          precioUnitario: p.precio, cantidad, subtotal: p.precio * cantidad });
      }
      // 3) Reservar
      tx.update(db.doc(`productos/${id}`), controla
        ? { variantes, vendidos: (p.vendidos || 0) + unidades }
        : { vendidos: (p.vendidos || 0) + unidades });
    }
    const descuento = cupon ? Math.round((subtotal * cupon.porcentaje) / 100) : 0;
    const total = subtotal - descuento;
    if (total <= 0) throw new ErrorCliente("El total del pedido no es válido.");

    const pedido = {
      numero, usuarioId, cliente, items, subtotal, descuento,
      cupon: cupon ? { codigo: cupon.codigo, porcentaje: cupon.porcentaje } : null,
      total, costoEnvio: 0, metodoPago, metodoEntrega,
      envioPorPagar: metodoEntrega !== "retiro",
      aceptaDatos: true, estado: "pendiente", referenciaPago: "", confirmadoPor: null,
      venceEn: admin.firestore.Timestamp.fromDate(venceEn),
      creadoEn: ahoraServidor(), actualizadoEn: ahoraServidor(),
    };
    tx.set(refContador(), { ultimo: numero });
    tx.set(refPedido, pedido);
    return { id: refPedido.id, ...pedido, venceEn };
  });
}

/** Cancela un pedido (por defecto solo si está pendiente) y devuelve su stock
 *  (pago anulado, rechazado, vencido o reembolsado completo). */
async function cancelarYDevolverStock(pedidoId, motivo, estadosPermitidos = ["pendiente"]) {
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`pedidos/${pedidoId}`);
    const pd = await tx.get(ref);
    if (!pd.exists || !estadosPermitidos.includes(pd.data().estado)) return false;
    const pedido = pd.data();
    const ids = [...new Set(pedido.items.map((i) => i.productoId))];
    const prods = [];
    for (const id of ids) prods.push(await tx.get(db.doc(`productos/${id}`)));
    for (const d of prods) {
      if (!d.exists) continue;
      const p = d.data();
      const variantes = JSON.parse(JSON.stringify(p.variantes || {}));
      let unidades = 0;
      for (const it of pedido.items.filter((i) => i.productoId === d.id)) {
        unidades += it.cantidad;
        if (it.color && variantes[it.color]) variantes[it.color].stock = (variantes[it.color].stock || 0) + it.cantidad;
      }
      tx.update(d.ref, { variantes, vendidos: Math.max(0, (p.vendidos || 0) - unidades) });
    }
    tx.update(ref, { estado: "cancelado", motivoCancelacion: motivo, actualizadoEn: ahoraServidor() });
    return true;
  });
}

/** Cancela todos los pendientes que ya pasaron su venceEn. Devuelve la lista de ids cancelados. */
async function liberarVencidos() {
  const s = await db.collection("pedidos").where("estado", "==", "pendiente").get();
  const ahora = Date.now();
  const cancelados = [];
  for (const d of s.docs) {
    const v = d.data().venceEn;
    if (v && v.toMillis() < ahora && (await cancelarYDevolverStock(d.id, "venció el plazo para pagar"))) cancelados.push(d.id);
  }
  return cancelados;
}

/** Cancela los pedidos Webpay pendientes de este correo (intentos abandonados). Webpay no cobra
 *  un pago que el servidor no confirma, y confirmar-pago no confirma pedidos cancelados. */
async function liberarIntentosWebpay(email) {
  if (!email) return [];
  const s = await db.collection("pedidos").where("estado", "==", "pendiente").get();
  const cancelados = [];
  for (const d of s.docs) {
    const p = d.data();
    if (p.metodoPago === "webpay" && p.cliente?.email === email &&
        (await cancelarYDevolverStock(d.id, "la clienta reintentó la compra"))) cancelados.push(d.id);
  }
  return cancelados;
}

module.exports = { ErrorCliente, crearPedido, validarCupon, cancelarYDevolverStock, liberarVencidos, liberarIntentosWebpay, rutValido, METODOS_ENTREGA };
