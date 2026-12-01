// Prueba la API y el servidor contra Firebase REAL y deja todo como estaba.
// Uso:  node probar-api.js                                   → catálogo + seguridad (reglas)
//       node probar-api.js https://TU-SERVIDOR.vercel.app CLAVE_CRON
//                                                            → además: cupones, pedidos, stock, vencidos
// Requisitos: reglas publicadas (firebase deploy) y datos de prueba cargados (preparar-datos-prueba.mjs).
import admin from "firebase-admin";
import { readFileSync, readdirSync } from "fs";
import * as api from "./huenu-api.js";
import { doc, updateDoc, setDoc, getDoc, collection, addDoc } from "firebase/firestore";

const carpeta = new URL("../", import.meta.url);
const archivoLlave = readdirSync(carpeta).find((f) => f.includes("adminsdk") && f.endsWith(".json"));
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync(new URL(archivoLlave, carpeta)))) });
const adb = admin.firestore();

const [URL_SERVIDOR, CLAVE_CRON] = process.argv.slice(2);
let ok = 0, fallas = 0;
const prueba = async (nombre, fn) => {
  try { const r = await fn(); console.log("  ✔", nombre, r ?? ""); ok++; }
  catch (e) { console.log("  ✘", nombre, "→", e.message); fallas++; }
};
const debeFallar = async (nombre, fn) => {
  try { await fn(); console.log("  ✘", nombre, "→ debía fallar y no falló"); fallas++; }
  catch (e) { console.log("  ✔", nombre, "(rechazado:", e.code || e.message, ")"); ok++; }
};

const PROD = "scrunchie-normal-lycra";
const refProd = adb.doc(`productos/${PROD}`);
const original = (await refProd.get()).data();
const pedidosCreados = [];
const cliente = { nombre: "Prueba API", rut: "11.111.111-1", email: "prueba@huenu.test", telefono: "+56900000000",
  direccion: { calle: "Calle de prueba", numero: "123", comuna: "Santiago", region: "Metropolitana" } };

try {
  console.log("\n1. Catálogo (sin sesión)");
  await prueba("obtenerCategorias", async () => (await api.obtenerCategorias()).map((c) => c.nombre).join(", "));
  await prueba("obtenerProductos", async () => (await api.obtenerProductos()).length + " productos visibles");
  await prueba("obtenerProductos por categoría", async () => (await api.obtenerProductos({ categoriaId: "scrunchies" })).length + " scrunchies");
  await prueba("obtenerProducto con colores", async () => {
    const p = await api.obtenerProducto(PROD);
    return `${p.nombre} $${p.precio} · colores: ${p.colores.map((c) => `${c.nombre}=${c.stock}`).join(", ") || "(sin colores: corre preparar-datos-prueba.mjs)"}`;
  });
  await prueba("buscarProductos('lycra')", async () => (await api.buscarProductos("lycra")).length + " resultados");
  await prueba("obtenerConfiguracion", async () => Object.keys(await api.obtenerConfiguracion()).join(", "));

  console.log("\n2. Seguridad sin sesión (reglas 30/11): todo esto debe ser rechazado");
  await debeFallar("cambiar el precio de un producto", () => updateDoc(doc(api.db, "productos", PROD), { precio: 1 }));
  await debeFallar("cambiar el stock de un color", () => updateDoc(doc(api.db, "productos", PROD), { variantes: {} }));
  await debeFallar("crear un pedido directo (sin servidor)", () => addDoc(collection(api.db, "pedidos"), { estado: "pendiente", total: 1 }));
  await debeFallar("leer cupones", () => getDoc(doc(api.db, "cupones", "HUENU10")));
  await debeFallar("crear un cupón", () => setDoc(doc(api.db, "cupones", "GRATIS"), { porcentajeDescuento: 100, activo: true }));
  await debeFallar("leer pedidos ajenos", () => api.adminListarPedidos());
  await debeFallar("leer suscriptores", () => api.adminListarSuscriptores());
  await debeFallar("hacerse admin", () => setDoc(doc(api.db, "usuarios", "alguien"), { rol: "admin" }));

  if (!URL_SERVIDOR) {
    console.log("\n(Sin dirección del servidor: me salto las pruebas de pedidos. Uso: node probar-api.js https://... CLAVE_CRON)");
  } else {
    api.configurarServidor(URL_SERVIDOR);
    console.log(`\n3. Servidor ${URL_SERVIDOR}`);
    await prueba("salud", async () => JSON.stringify(await (await fetch(URL_SERVIDOR + "/api/salud")).json()));
    await prueba("validarCupon('HUENU10') = 10%", async () => { const c = await api.validarCupon("huenu10"); if (c.porcentaje !== 10) throw new Error(JSON.stringify(c)); return c.porcentaje + "%"; });
    await debeFallar("validarCupon inventado", () => api.validarCupon("NOEXISTE123"));
    await debeFallar("validarCupon vencido", () => api.validarCupon("VENCIDO20"));

    const color = Object.entries(original.variantes || {}).find(([, v]) => v.stock >= 2)?.[0];
    const agotado = Object.entries(original.variantes || {}).find(([, v]) => !v.stock)?.[0];
    if (!color) throw new Error(`${PROD} no tiene colores con stock: corre primero preparar-datos-prueba.mjs`);
    const stockAntes = original.variantes[color].stock;
    const base = { cliente, metodoPago: "transferencia", metodoEntrega: "bluexpress", aceptaDatos: true };

    await debeFallar("pedido sin la casilla de datos", () => api.crearPedido({ ...base, aceptaDatos: false, items: [{ productoId: PROD, color, cantidad: 1 }] }));
    await debeFallar("pedido courier sin dirección", () => api.crearPedido({ ...base, cliente: { ...cliente, direccion: {} }, items: [{ productoId: PROD, color, cantidad: 1 }] }));
    if (agotado) await debeFallar("pedido de un color agotado", () => api.crearPedido({ ...base, items: [{ productoId: PROD, color: agotado, cantidad: 1 }] }));

    await prueba("pedido transferencia + HUENU10 descuenta stock", async () => {
      const r = await api.crearPedido({ ...base, cupon: "HUENU10", items: [{ productoId: PROD, color, cantidad: 2 }] });
      pedidosCreados.push(r.id);
      const esperado = original.precio * 2 - Math.round(original.precio * 2 * 0.1);
      if (r.total !== esperado) throw new Error(`total ${r.total}, esperaba ${esperado}`);
      const s = (await refProd.get()).data().variantes[color].stock;
      if (s !== stockAntes - 2) throw new Error(`stock ${s}, esperaba ${stockAntes - 2}`);
      return `pedido ${r.id}: $${r.total} (desc. $${r.descuento}); stock ${color} ${stockAntes} → ${s}`;
    });
    await prueba("pedido webpay + retiro (sin dirección)", async () => {
      const r = await api.crearPedido({ ...base, metodoPago: "webpay", metodoEntrega: "retiro", cliente: { ...cliente, direccion: undefined }, items: [{ productoId: PROD, color, cantidad: 1 }] });
      pedidosCreados.push(r.id);
      return `pedido ${r.id}, vence ${r.venceEn.toLocaleTimeString("es-CL")}`;
    });
    await prueba("crear-pago Webpay entrega url y token", async () => {
      const r = await fetch(URL_SERVIDOR + "/api/crear-pago", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pedidoId: pedidosCreados[1] }) });
      const d = await r.json();
      if (!d.token) throw new Error(d.error || r.status);
      return d.url;
    });
    if (CLAVE_CRON) {
      await prueba("vencidos: se cancela solo y devuelve el stock", async () => {
        await adb.doc(`pedidos/${pedidosCreados[1]}`).update({ venceEn: admin.firestore.Timestamp.fromMillis(Date.now() - 1000) });
        const r = await (await fetch(URL_SERVIDOR + "/api/liberar-vencidos", { headers: { Authorization: "Bearer " + CLAVE_CRON } })).json();
        const estado = (await adb.doc(`pedidos/${pedidosCreados[1]}`).get()).data().estado;
        const s = (await refProd.get()).data().variantes[color].stock;
        if (estado !== "cancelado" || s !== stockAntes - 2) throw new Error(`estado ${estado}, stock ${s} (${JSON.stringify(r)})`);
        return `cancelados: ${r.cancelados}; stock vuelve a ${s}`;
      });
    } else console.log("  (sin CLAVE_CRON: me salto la prueba de vencidos)");
  }
} finally {
  console.log("\n4. Limpieza");
  for (const id of pedidosCreados) await adb.doc(`pedidos/${id}`).delete();
  await refProd.set(original);
  console.log(`  pedidos de prueba borrados: ${pedidosCreados.length}; producto restaurado como estaba`);
  console.log(`\nResultado: ${ok} correctas, ${fallas} fallidas\n`);
  process.exit(fallas ? 1 : 0);
}
