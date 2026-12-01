// Carga el catálogo real de Doña Marlene (Drive del 02/11) desde catalogo-clienta.json.
//
// Solo mostrar el plan, sin cambiar nada:
//   node catalogo-clienta.js ../<llave-adminsdk>.json
// Cargar categorías y productos (borra las categorías y productos que no estén en el JSON):
//   node catalogo-clienta.js ../<llave-adminsdk>.json --aplicar
// Cuando las fotos ya tengan URL pública (solo cambia "imagenes", no toca stock ni precios):
//   node catalogo-clienta.js ../<llave-adminsdk>.json --aplicar --solo-fotos=https://dominio/carpeta
const path = require("path");
const admin = require("firebase-admin");
const catalogo = require("./catalogo-clienta.json");

const args = process.argv.slice(2);
const keyPath = args.find(a => !a.startsWith("--"));
const aplicar = args.includes("--aplicar");
const baseFotos = (args.find(a => a.startsWith("--solo-fotos=")) || "").split("=").slice(1).join("=").replace(/\/+$/, "");
if (!keyPath) { console.error("Falta la ruta de la llave .json"); process.exit(1); }

admin.initializeApp({ credential: admin.credential.cert(require(path.resolve(keyPath))) });
const db = admin.firestore();

async function soloFotos() {
  const existentes = new Set((await db.collection("productos").get()).docs.map(d => d.id));
  const faltan = Object.keys(catalogo.productos).filter(id => !existentes.has(id));
  if (faltan.length) throw new Error(`Primero carga el catálogo. Faltan: ${faltan.join(", ")}`);
  const b = db.batch();
  for (const [id, p] of Object.entries(catalogo.productos)) {
    const imagenes = p.fotos.map(f => `${baseFotos}/${f}`);
    console.log(id, imagenes.join(" "));
    b.update(db.doc(`productos/${id}`), { imagenes });
  }
  if (!aplicar) return console.log("\nSolo plan: agrega --aplicar para guardar.");
  await b.commit();
  console.log("\nFotos guardadas.");
}

async function cargar() {
  const catIds = Object.keys(catalogo.categorias);
  const prodIds = Object.keys(catalogo.productos);
  const viejasCat = (await db.collection("categorias").get()).docs.map(d => d.id).filter(id => !catIds.includes(id));
  const prods = (await db.collection("productos").get()).docs;
  const viejosProd = prods.map(d => d.id).filter(id => !prodIds.includes(id));
  const yaCargados = prods.map(d => d.id).filter(id => prodIds.includes(id));

  console.log("Categorías a borrar:", viejasCat.join(", ") || "-");
  console.log("Productos a borrar:", viejosProd.join(", ") || "-");
  console.log(`Categorías a guardar (${catIds.length}):`, catIds.join(", "));
  console.log(`Productos a guardar (${prodIds.length}):`);
  for (const [id, p] of Object.entries(catalogo.productos))
    console.log(`  ${id} · $${p.precio} · ${p.categoriaId}${p.activo ? "" : " · oculto"}`);
  if (yaCargados.length) {
    // Volver a cargar pisaría el stock y las fotos que ya tengan esos productos.
    throw new Error(`Estos productos ya existen, no los piso: ${yaCargados.join(", ")}`);
  }
  if (!aplicar) return console.log("\nSolo plan: agrega --aplicar para guardar.");

  const b = db.batch();
  viejasCat.forEach(id => b.delete(db.doc(`categorias/${id}`)));
  viejosProd.forEach(id => b.delete(db.doc(`productos/${id}`)));
  for (const [id, c] of Object.entries(catalogo.categorias)) b.set(db.doc(`categorias/${id}`), c);
  for (const [id, p] of Object.entries(catalogo.productos)) {
    const { fotos, ...datos } = p;
    b.set(db.doc(`productos/${id}`), {
      ...datos,
      descripcion: "",
      imagenes: [],      // se llena con --solo-fotos
      variantes: {},     // pendiente: colores y stock
      nuevo: false, piezaUnica: false, vendidos: 0,
    });
  }
  await b.commit();
  console.log("\nCatálogo cargado. Verificación:");
  for (const col of ["categorias", "productos"]) {
    const s = await db.collection(col).get();
    console.log(`  ${col}: ${s.size} documentos`);
  }
}

(baseFotos ? soloFotos() : cargar())
  .then(() => process.exit(0))
  .catch(e => { console.error("ERROR:", e.message); process.exit(1); });
