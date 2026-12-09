// Carga las descripciones que mandó la clienta (09/12) al campo `descripcion` de cada producto.
// Uso:  node cargar-descripciones.cjs            → solo muestra lo que haría
//       node cargar-descripciones.cjs --aplicar  → escribe en Firestore (solo el campo descripcion)
const path = require("path");
const backend = path.resolve(__dirname, "..");
const admin = require(path.join(backend, "scripts/node_modules/firebase-admin"));
const llave = require(path.join(backend, "huenu-chile-firebase-adminsdk-fbsvc-ed270550c2.json"));
const textos = require("./descripciones-clienta.json");
admin.initializeApp({ credential: admin.credential.cert(llave) });
const db = admin.firestore();
const aplicar = process.argv.includes("--aplicar");

(async () => {
  let n = 0;
  for (const [id, descripcion] of Object.entries(textos)) {
    const ref = db.doc(`productos/${id}`);
    const snap = await ref.get();
    if (!snap.exists) { console.log("NO EXISTE:", id); continue; }
    console.log(`${aplicar ? "✓" : "·"} ${snap.data().nombre} → ${descripcion.slice(0, 60)}…`);
    if (aplicar) await ref.update({ descripcion });
    n++;
  }
  console.log(aplicar ? `\nListo: ${n} descripciones cargadas.` : `\n${n} productos. Para escribir: node cargar-descripciones.cjs --aplicar`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
