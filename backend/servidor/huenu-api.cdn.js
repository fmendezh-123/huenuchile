// =====================================================================
//  huenu-api.js · API de Huenu Chile para el frontend (Firebase, plan Spark)
//  Base de datos y apoyo backend: Claudia Cancino · 29/11/2026 (pedidos por servidor desde 30/11)
//
//  Uso (página con <script type="module">):
//    import * as api from "./huenu-api.js";
//    const productos = await api.obtenerProductos({ categoriaId: "scrunchies" });
//
//  Este archivo usa el SDK de Firebase desde npm ("firebase/...").
//  Versión CDN: funciona en HTML sin npm (imports desde gstatic).
// =====================================================================
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, query, where,
  orderBy, limit, runTransaction, serverTimestamp, Timestamp, increment, deleteField, deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, sendPasswordResetEmail, updateProfile,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// Configuración pública de la app web "Huenu web" (no es secreta: la seguridad la dan las reglas).
export const firebaseConfig = {
  apiKey: "AIzaSyBLHoky2AiPBQPaOv950d-BgstiDePyL7M",
  authDomain: "huenu-chile.firebaseapp.com",
  projectId: "huenu-chile",
  storageBucket: "huenu-chile.firebasestorage.app",
  messagingSenderId: "673855684254",
  appId: "1:673855684254:web:633fd85668625b6c57858f",
};

const app = getApps()[0] || initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// Dirección del servidor en Vercel (ej: "https://huenu-servidor.vercel.app").
// Ahí se crean los pedidos (stock, cupón, correos) y se paga con Webpay. Llamar una vez al iniciar la app.
export let URL_SERVIDOR = "";
export const configurarServidor = (url) => { URL_SERVIDOR = String(url || "").replace(/\/+$/, ""); };
export const configurarWebpay = configurarServidor; // nombre antiguo, sigue funcionando

export const METODOS_PAGO = ["transferencia", "webpay", "mercadopago"];
export const METODOS_ENTREGA = [
  { id: "retiro", nombre: "Retiro presencial", pideDireccion: false },
  { id: "bluexpress", nombre: "Blue Express (envío por pagar)", pideDireccion: true },
  { id: "starken", nombre: "Starken (envío por pagar)", pideDireccion: true },
];
export const ESTADOS_PEDIDO = ["pendiente", "pagado", "enviado", "entregado", "cancelado"];

const conId = (d) => ({ id: d.id, ...d.data() });

// ---------------------------------------------------------------------
// 1. CATÁLOGO (público, no necesita sesión)
// ---------------------------------------------------------------------

/** Categorías activas, ordenadas por `orden`. */
export async function obtenerCategorias() {
  const s = await getDocs(collection(db, "categorias"));
  return s.docs.map(conId).filter((c) => c.activa).sort((a, b) => a.orden - b.orden);
}

/**
 * Productos visibles (`activo: true`).
 * @param {{categoriaId?: string, soloNuevos?: boolean, orden?: "precio-asc"|"precio-desc"|"nombre"|"vendidos"}} [opciones]
 */
export async function obtenerProductos({ categoriaId, soloNuevos = false, orden = "nombre" } = {}) {
  const filtros = [where("activo", "==", true)];
  if (categoriaId) filtros.push(where("categoriaId", "==", categoriaId));
  const s = await getDocs(query(collection(db, "productos"), ...filtros));
  let lista = s.docs.map(conId).map(conStock);
  if (soloNuevos) lista = lista.filter((p) => p.nuevo);
  const ordenes = {
    "precio-asc": (a, b) => a.precio - b.precio,
    "precio-desc": (a, b) => b.precio - a.precio,
    vendidos: (a, b) => (b.vendidos || 0) - (a.vendidos || 0),
    nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
  };
  return lista.sort(ordenes[orden] || ordenes.nombre);
}

/** Un producto por id (o null si no existe u está oculto). */
export async function obtenerProducto(id) {
  const d = await getDoc(doc(db, "productos", id));
  if (!d.exists() || !d.data().activo) return null;
  return conStock(conId(d));
}

/** Los más vendidos ("Destacados de la semana"). */
export async function obtenerMasVendidos(cantidad = 4) {
  return (await obtenerProductos({ orden: "vendidos" })).slice(0, cantidad);
}

/** Busca por nombre, tela o detalle (sin tildes ni mayúsculas). */
export async function buscarProductos(texto) {
  const t = normalizar(texto);
  if (!t) return [];
  return (await obtenerProductos()).filter((p) =>
    normalizar([p.nombre, p.tela, p.detalle, p.descripcion].filter(Boolean).join(" ")).includes(t));
}

/** Carrusel, producto destacado, contacto y datos de transferencia. */
export async function obtenerConfiguracion() {
  const d = await getDoc(doc(db, "configuracion", "tienda"));
  return d.exists() ? d.data() : {};
}

// Agrega al producto: `colores` (lista) y `stockTotal`. Si aún no tiene colores
// cargados, `controlaStock` es false y se puede vender sin límite.
function conStock(p) {
  const colores = Object.entries(p.variantes || {}).map(([id, v]) => ({ id, ...v }));
  const controlaStock = colores.length > 0;
  const stockTotal = controlaStock ? colores.reduce((s, c) => s + (c.stock || 0), 0) : null;
  return { ...p, colores, controlaStock, stockTotal, agotado: controlaStock && stockTotal <= 0 };
}

function normalizar(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

// ---------------------------------------------------------------------
// 2. CUENTAS (registro opcional: también se puede comprar sin cuenta)
// ---------------------------------------------------------------------

/** Crea la cuenta y su ficha en `usuarios` (rol "cliente").
 *  Datos: nombre (nombre y apellido), email, password, rut, telefono, comuna, region, codigoPostal (opcional). */
export async function registrar({ nombre, email, password, rut = "", telefono = "", comuna = "", region = "", codigoPostal = "" }) {
  nombre = String(nombre || "").trim();
  email = String(email || "").trim().toLowerCase();
  if (!nombre) throw new Error("Escribe tu nombre y apellido.");
  if (rut && !rutValido(rut)) throw new Error("El RUT no es válido.");
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: nombre });
  await setDoc(doc(db, "usuarios", cred.user.uid), {
    nombre, email, rol: "cliente", rut: String(rut).trim(), telefono: String(telefono).trim(),
    comuna: String(comuna).trim(), region: String(region).trim(), codigoPostal: String(codigoPostal).trim(),
    direcciones: [], favoritos: [], creadoEn: serverTimestamp(),
  });
  return cred.user;
}

/** Explica en español los errores de Firebase Auth más comunes. */
export function mensajeCuenta(error) {
  const c = error?.code || "";
  if (c.includes("email-already-in-use")) return "Ese correo ya tiene una cuenta. Inicia sesión.";
  if (c.includes("invalid-email")) return "El correo no es válido.";
  if (c.includes("weak-password")) return "La contraseña debe tener al menos 6 caracteres.";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found"))
    return "Correo o contraseña incorrectos.";
  if (c.includes("too-many-requests")) return "Demasiados intentos. Espera un rato y vuelve a probar.";
  return error?.message || "No se pudo completar. Intenta de nuevo.";
}

export const iniciarSesion = (email, password) =>
  signInWithEmailAndPassword(auth, email, password).then((c) => c.user);
export const cerrarSesion = () => signOut(auth);
export const recuperarContrasena = (email) => sendPasswordResetEmail(auth, email);
export const usuarioActual = () => auth.currentUser;

/** Avisa cada vez que alguien entra o sale. callback(usuario | null). Devuelve la función para dejar de escuchar. */
export const alCambiarSesion = (callback) => onAuthStateChanged(auth, callback);

/** Ficha de la clienta conectada (nombre, rut, direcciones, favoritos, rol). */
export async function obtenerMiPerfil() {
  const u = auth.currentUser;
  if (!u) return null;
  const d = await getDoc(doc(db, "usuarios", u.uid));
  return d.exists() ? conId(d) : null;
}

/** Guarda nombre, rut, teléfono, direcciones o favoritos. El rol no se puede cambiar. */
export async function actualizarMiPerfil(datos) {
  const u = exigirSesion();
  const { rol, email, creadoEn, ...permitidos } = datos;
  await updateDoc(doc(db, "usuarios", u.uid), permitidos);
}

/** Marca o desmarca un favorito (♡). Devuelve la lista nueva. */
export async function alternarFavorito(productoId) {
  const perfil = await obtenerMiPerfil();
  if (!perfil) throw new Error("Inicia sesión para guardar favoritos.");
  const favs = new Set(perfil.favoritos || []);
  favs.has(productoId) ? favs.delete(productoId) : favs.add(productoId);
  await actualizarMiPerfil({ favoritos: [...favs] });
  return [...favs];
}

/** true si la persona conectada es la admin (Doña Marlene). */
export async function esAdmin() {
  const p = await obtenerMiPerfil();
  return p?.rol === "admin";
}

function exigirSesion() {
  if (!auth.currentUser) throw new Error("Necesitas iniciar sesión.");
  return auth.currentUser;
}

// ---------------------------------------------------------------------
// 3. CARRITO (se guarda en el navegador, no en Firebase)
// ---------------------------------------------------------------------
const CLAVE_CARRITO = "huenu-carrito";
const oyentesCarrito = new Set();

export const carrito = {
  /** [{productoId, color, nombre, precio, imagen, cantidad}] */
  obtener() {
    try { return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || []; } catch { return []; }
  },
  /** producto = el objeto de obtenerProducto(); color = id del color o null. */
  agregar(producto, color = null, cantidad = 1) {
    const items = this.obtener();
    const it = items.find((i) => i.productoId === producto.id && i.color === color);
    if (it) it.cantidad += cantidad;
    else items.push({ productoId: producto.id, color, nombre: producto.nombre,
      precio: producto.precio, imagen: (producto.imagenes || [])[0] || "", cantidad });
    guardarCarrito(items);
  },
  cambiarCantidad(productoId, color, cantidad) {
    const items = this.obtener()
      .map((i) => (i.productoId === productoId && i.color === color ? { ...i, cantidad } : i))
      .filter((i) => i.cantidad > 0);
    guardarCarrito(items);
  },
  quitar(productoId, color = null) { this.cambiarCantidad(productoId, color, 0); },
  vaciar() { guardarCarrito([]); },
  cantidadTotal() { return this.obtener().reduce((s, i) => s + i.cantidad, 0); },
  total() { return this.obtener().reduce((s, i) => s + i.precio * i.cantidad, 0); },
  /** Avisa cuando cambia el carrito (para el contador del ícono). Devuelve la función para dejar de escuchar. */
  alCambiar(callback) { oyentesCarrito.add(callback); return () => oyentesCarrito.delete(callback); },
};

function guardarCarrito(items) {
  localStorage.setItem(CLAVE_CARRITO, JSON.stringify(items));
  oyentesCarrito.forEach((cb) => cb(items));
}

// ---------------------------------------------------------------------
// 4. PEDIDOS
// ---------------------------------------------------------------------

/** Llama al servidor de Vercel. Manda el token de la clienta si inició sesión. */
async function llamarServidor(ruta, datos) {
  if (!URL_SERVIDOR) throw new Error("Falta configurar el servidor (configurarServidor).");
  const headers = { "Content-Type": "application/json" };
  if (auth.currentUser) headers.Authorization = "Bearer " + (await auth.currentUser.getIdToken());
  const r = await fetch(URL_SERVIDOR + ruta, { method: "POST", headers, body: JSON.stringify(datos) });
  const resp = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(resp.error || "No se pudo conectar con el servidor. Intenta de nuevo.");
  return resp;
}

/**
 * Revisa un cupón. Devuelve { codigo, porcentaje } o lanza un Error con el motivo
 * ("El cupón no existe.", "El cupón ya venció.", ...). Solo informa: el descuento real
 * lo calcula el servidor al crear el pedido.
 */
export const validarCupon = (codigo) => llamarServidor("/api/validar-cupon", { codigo });

/** Lo que costaría el carrito con un cupón ya validado (solo para mostrar). */
export function calcularTotal(items, porcentaje = 0) {
  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const descuento = Math.round((subtotal * porcentaje) / 100);
  return { subtotal, descuento, total: subtotal - descuento };
}

/**
 * Crea el pedido "pendiente" y reserva el stock (en el servidor, en una sola transacción).
 * Precios y descuento se leen de la base de datos, no del navegador.
 * @param {{
 *   cliente: {nombre, rut, email, telefono, direccion?: {calle, numero, depto?, comuna, region}},
 *   metodoPago: "transferencia"|"webpay"|"mercadopago",
 *   metodoEntrega: "retiro"|"bluexpress"|"starken",   // retiro no pide dirección
 *   aceptaDatos: boolean,                             // casilla de datos personales: debe ser true
 *   cupon?: string,
 *   items?: Array }} datos   items: si no se pasa, usa el carrito.
 * @returns {Promise<{id, total, subtotal, descuento, cupon, venceEn: Date, items, metodoPago, metodoEntrega}>}
 */
export async function crearPedido({ cliente, metodoPago, metodoEntrega, aceptaDatos, cupon, items }) {
  const desdeCarrito = !items;
  items = items || carrito.obtener();
  if (!items.length) throw new Error("El carrito está vacío.");
  if (!METODOS_PAGO.includes(metodoPago)) throw new Error("Método de pago no válido.");
  if (aceptaDatos !== true) throw new Error("Debes aceptar el uso de tus datos personales para comprar.");
  validarCliente(cliente, metodoEntrega);
  const r = await llamarServidor("/api/crear-pedido", {
    cliente, metodoPago, metodoEntrega, aceptaDatos, cupon: cupon || null,
    items: items.map(({ productoId, color = null, cantidad }) => ({ productoId, color, cantidad })),
  });
  if (desdeCarrito) carrito.vaciar();
  return { ...r, venceEn: new Date(r.venceEn) };
}

/** Revisión rápida en el navegador (el servidor vuelve a revisar todo). Lanza Error con lo que falta. */
export function validarCliente(c, metodoEntrega) {
  const entrega = METODOS_ENTREGA.find((m) => m.id === metodoEntrega);
  if (!entrega) throw new Error("Elige retiro presencial, Blue Express o Starken.");
  const falta = ["nombre", "rut", "email", "telefono"].filter((k) => !String(c?.[k] || "").trim());
  if (entrega.pideDireccion) {
    const d = c?.direccion || {};
    ["calle", "numero", "comuna"].forEach((k) => { if (!String(d[k] || "").trim()) falta.push("dirección: " + k); });
  }
  if (falta.length) throw new Error("Faltan datos: " + falta.join(", "));
  if (!/^\S+@\S+\.\S+$/.test(c.email)) throw new Error("El correo no es válido.");
  if (!rutValido(c.rut)) throw new Error("El RUT no es válido.");
}

/** RUT chileno con dígito verificador (acepta 11.111.111-1, 11111111-1 o 111111111). */
export function rutValido(rut) {
  const r = String(rut || "").replace(/[.\-\s]/g, "").toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(r)) return false;
  let suma = 0, mult = 2;
  for (let i = r.length - 2; i >= 0; i--) { suma += Number(r[i]) * mult; mult = mult === 7 ? 2 : mult + 1; }
  const dv = 11 - (suma % 11);
  return r.at(-1) === (dv === 11 ? "0" : dv === 10 ? "K" : String(dv));
}

/**
 * Lleva a la clienta a pagar con Webpay. Llamar justo después de crearPedido({ metodoPago: "webpay" }).
 * La página se va a Webpay; al terminar, Webpay vuelve a /pago-resultado.html de la tienda.
 */
export async function pagarConWebpay(pedidoId) {
  const datos = await llamarServidor("/api/crear-pago", { pedidoId });
  // Webpay pide un formulario POST con el token
  const form = document.createElement("form");
  form.method = "POST";
  form.action = datos.url;
  const input = document.createElement("input");
  input.type = "hidden"; input.name = "token_ws"; input.value = datos.token;
  form.append(input);
  document.body.append(form);
  form.submit();
}

/** Pedidos de la clienta conectada, del más nuevo al más antiguo. */
export async function misPedidos() {
  const u = exigirSesion();
  const s = await getDocs(query(collection(db, "pedidos"), where("usuarioId", "==", u.uid)));
  return s.docs.map(conId).sort(porFechaDesc);
}

/** Un pedido (solo si es tuyo o eres admin). */
export async function obtenerPedido(id) {
  const d = await getDoc(doc(db, "pedidos", id));
  return d.exists() ? conId(d) : null;
}

/** Newsletter "Entérate antes que nadie". */
export async function suscribirNewsletter(email) {
  email = String(email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("El correo no es válido.");
  await setDoc(doc(db, "suscriptores", email), { email, activo: true, creadoEn: serverTimestamp() });
}

const porFechaDesc = (a, b) => (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0);

// ---------------------------------------------------------------------
// 5. PANEL DE ADMINISTRACIÓN (solo Doña Marlene, rol "admin")
// ---------------------------------------------------------------------

/** Todos los pedidos, opcionalmente filtrados por estado. */
export async function adminListarPedidos({ estado } = {}) {
  const q = estado
    ? query(collection(db, "pedidos"), where("estado", "==", estado))
    : collection(db, "pedidos");
  return (await getDocs(q)).docs.map(conId).sort(porFechaDesc);
}

/** Cambia el estado: "pagado", "enviado" o "entregado". Para cancelar usa adminCancelarPedido. */
export async function adminCambiarEstado(pedidoId, estado) {
  if (!["pagado", "enviado", "entregado"].includes(estado)) throw new Error("Estado no válido.");
  const datos = { estado, actualizadoEn: serverTimestamp() };
  if (estado === "pagado") datos.confirmadoPor = exigirSesion().uid;
  await updateDoc(doc(db, "pedidos", pedidoId), datos);
}

/** Cancela un pedido pendiente o pagado y devuelve el stock. */
export async function adminCancelarPedido(pedidoId) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "pedidos", pedidoId);
    const pd = await tx.get(ref);
    if (!pd.exists()) throw new Error("El pedido no existe.");
    const pedido = pd.data();
    if (!["pendiente", "pagado"].includes(pedido.estado)) throw new Error("Este pedido ya no se puede cancelar.");
    const ids = [...new Set(pedido.items.map((i) => i.productoId))];
    const prods = new Map();
    for (const id of ids) {
      const d = await tx.get(doc(db, "productos", id));
      if (d.exists()) prods.set(id, d.data());
    }
    for (const [id, p] of prods) {
      const variantes = structuredClone(p.variantes || {});
      let unidades = 0;
      for (const it of pedido.items.filter((i) => i.productoId === id)) {
        unidades += it.cantidad;
        if (it.color && variantes[it.color]) variantes[it.color].stock = (variantes[it.color].stock || 0) + it.cantidad;
      }
      tx.update(doc(db, "productos", id), {
        variantes, vendidos: Math.max(0, (p.vendidos || 0) - unidades),
      });
    }
    tx.update(ref, { estado: "cancelado", actualizadoEn: serverTimestamp() });
  });
}

/** Reembolsa en Webpay un pedido pagado (todo, o parte si se indica monto). Solo admin.
 *  Si se reembolsa el total, el pedido se cancela y el stock vuelve. */
export async function adminReembolsarWebpay(pedidoId, monto) {
  exigirSesion();
  return llamarServidor("/api/reembolsar-pago", { pedidoId, monto: monto ?? null });
}

/** Cancela los pedidos pendientes que ya vencieron (15 min Webpay/MercadoPago, 24 h transferencia).
 *  Llamar al abrir el panel. Devuelve cuántos canceló. */
export async function adminLiberarVencidos() {
  const pendientes = await adminListarPedidos({ estado: "pendiente" });
  const ahora = Date.now();
  let n = 0;
  for (const p of pendientes) {
    if (p.venceEn && p.venceEn.toMillis() < ahora) { await adminCancelarPedido(p.id); n++; }
  }
  return n;
}

/** Crea o edita un producto. `datos` = cualquier campo del modelo (nombre, precio, activo, nuevo...). */
export async function adminGuardarProducto(productoId, datos) {
  await setDoc(doc(db, "productos", productoId), datos, { merge: true });
}

/** Borra un producto para siempre (los pedidos antiguos guardan su nombre y precio, no se pierden). */
export async function adminBorrarProducto(productoId) {
  await deleteDoc(doc(db, "productos", productoId));
}

/** Clientas que crearon cuenta en la tienda (rol "cliente"). */
export async function adminListarClientasRegistradas() {
  const s = await getDocs(query(collection(db, "usuarios"), where("rol", "==", "cliente")));
  return s.docs.map(conId);
}

/** Todas las categorías, también las ocultas (para el panel). */
export async function adminListarCategorias() {
  return (await getDocs(collection(db, "categorias"))).docs.map(conId).sort((a, b) => a.orden - b.orden);
}

/** Crea o edita una categoría: { nombre, activa }. Una nueva queda al final del menú. */
export async function adminGuardarCategoria(categoriaId, { nombre, activa = true, orden }) {
  nombre = String(nombre || "").trim();
  if (!nombre) throw new Error("La categoría necesita un nombre.");
  if (orden === undefined) {
    const todas = await adminListarCategorias();
    orden = todas.reduce((m, c) => Math.max(m, Number(c.orden) || 0), 0) + 1;
  }
  await setDoc(doc(db, "categorias", categoriaId), { nombre, activa: !!activa, orden }, { merge: true });
}

/** Fija el stock de un color (lo crea si no existe). */
export async function adminCambiarStock(productoId, colorId, { nombre, hex = "", stock }) {
  await updateDoc(doc(db, "productos", productoId), {
    [`variantes.${colorId}`]: { nombre: nombre || colorId, hex, stock: Math.max(0, Math.floor(stock)) },
  });
}

/** Quita un color del producto (y su stock). */
export async function adminQuitarColor(productoId, colorId) {
  await updateDoc(doc(db, "productos", productoId), { [`variantes.${colorId}`]: deleteField() });
}

/** Todos los productos, también los ocultos. */
export async function adminListarProductos() {
  return (await getDocs(collection(db, "productos"))).docs.map(conId).map(conStock)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export async function adminGuardarConfiguracion(datos) {
  await setDoc(doc(db, "configuracion", "tienda"), datos, { merge: true });
}

/** Cupones (para el panel). codigo en MAYÚSCULAS; fechaExpiracion: Date o null (sin vencimiento). */
export async function adminListarCupones() {
  return (await getDocs(collection(db, "cupones"))).docs.map(conId);
}
export async function adminGuardarCupon({ codigo, porcentajeDescuento, fechaExpiracion = null, activo = true }) {
  codigo = String(codigo || "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(codigo)) throw new Error("El código solo puede tener letras, números, - y _.");
  const pct = Number(porcentajeDescuento);
  if (!(pct > 0 && pct <= 100)) throw new Error("El descuento debe ser entre 1 y 100.");
  await setDoc(doc(db, "cupones", codigo), { codigo, porcentajeDescuento: pct, activo: !!activo,
    fechaExpiracion: fechaExpiracion ? Timestamp.fromDate(new Date(fechaExpiracion)) : null });
}

export async function adminBorrarCupon(codigo) {
  await deleteDoc(doc(db, "cupones", String(codigo || "").trim().toUpperCase()));
}

export async function adminListarSuscriptores() {
  return (await getDocs(collection(db, "suscriptores"))).docs.map(conId);
}

// Por si el front lo necesita para filtros propios
export { query, where, orderBy, limit, increment };