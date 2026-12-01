// Carga datos de PRUEBA para desbloquear el carrito y las pruebas de QA (tarea BE-M1 / BE-M2):
//   · colores con stock en 3 productos (uno con un color en stock 0, para probar "Agotado")
//   · cupones HUENU10 (10%, vigente) y VENCIDO20 (20%, ya vencido)
// Solo toca productos que aún NO tienen colores. Cuando lleguen los colores reales de Doña
// Marlene, se cargan desde el Panel Admin (o se borra lo de prueba con --quitar).
//
// Uso (desde backend/scripts, después de npm install):
//        node preparar-datos-prueba.mjs            → carga
//        node preparar-datos-prueba.mjs --quitar   → borra solo lo que cargó este script
import admin from "firebase-admin";
import { readFileSync, readdirSync } from "fs";

// La llave *adminsdk*.json va en la carpeta backend/ (está en .gitignore: nunca se sube).
const carpeta = new URL("../", import.meta.url);
const archivoLlave = readdirSync(carpeta).find((f) => f.includes("adminsdk") && f.endsWith(".json"));
if (!archivoLlave) { console.error("No encuentro la llave *adminsdk*.json en la carpeta backend/."); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync(new URL(archivoLlave, carpeta)))) });
const db = admin.firestore();

const VARIANTES = {
  "scrunchie-normal-lycra": { rosa: { nombre: "Rosa", hex: "#E91E63", stock: 5 }, negro: { nombre: "Negro", hex: "#222222", stock: 0 } },
  "scrunchie-normal-sofia-tachas": { blanco: { nombre: "Blanco", hex: "#FFFFFF", stock: 4 }, lila: { nombre: "Lila", hex: "#B39DDB", stock: 2 } },
};
const unAnio = new Date(Date.now() + 365 * 864e5), ayer = new Date(Date.now() - 864e5);
const CUPONES = {
  HUENU10: { codigo: "HUENU10", porcentajeDescuento: 10, activo: true, fechaExpiracion: admin.firestore.Timestamp.fromDate(unAnio) },
  VENCIDO20: { codigo: "VENCIDO20", porcentajeDescuento: 20, activo: true, fechaExpiracion: admin.firestore.Timestamp.fromDate(ayer) },
};

const quitar = process.argv.includes("--quitar");
// Un gorro clínico también, para que haya colores en otra categoría
const gorro = (await db.collection("productos").where("categoriaId", "==", "gorros-clinicos").limit(1).get()).docs[0];
if (gorro) VARIANTES[gorro.id] = { celeste: { nombre: "Celeste", hex: "#81D4FA", stock: 3 }, verde: { nombre: "Verde quirúrgico", hex: "#4DB6AC", stock: 3 } };

for (const [id, variantes] of Object.entries(VARIANTES)) {
  const ref = db.doc(`productos/${id}`);
  const d = await ref.get();
  if (!d.exists) { console.log("  (no existe)", id); continue; }
  const p = d.data();
  if (quitar) {
    if (p.variantesDePrueba) { await ref.update({ variantes: {}, variantesDePrueba: admin.firestore.FieldValue.delete() }); console.log("  quitado", id); }
    continue;
  }
  if (Object.keys(p.variantes || {}).length && !p.variantesDePrueba) { console.log("  (ya tiene colores reales, no lo toco)", id); continue; }
  await ref.update({ variantes, variantesDePrueba: true });
  console.log("  colores de prueba →", p.nombre, Object.entries(variantes).map(([k, v]) => `${v.nombre}:${v.stock}`).join(", "));
}
for (const [codigo, c] of Object.entries(CUPONES)) {
  const ref = db.doc(`cupones/${codigo}`);
  if (quitar) { await ref.delete(); console.log("  cupón borrado", codigo); }
  else { await ref.set({ ...c, dePrueba: true }); console.log(`  cupón ${codigo} → ${c.porcentajeDescuento}%${codigo.startsWith("VENCIDO") ? " (vencido)" : ""}`); }
}
console.log(quitar ? "\nListo: datos de prueba quitados." : "\nListo: datos de prueba cargados.");
process.exit(0);
