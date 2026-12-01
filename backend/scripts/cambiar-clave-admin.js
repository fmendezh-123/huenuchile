// Pone una contraseña nueva a la cuenta admin@huenu.cl (Doña Marlene).
// Uso (desde backend/scripts):  node cambiar-clave-admin.js "ClaveNueva123"
// La llave *adminsdk*.json va en la carpeta backend/ (está en .gitignore: nunca se sube).
const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");
const carpeta = path.join(__dirname, "..");
const archivo = fs.readdirSync(carpeta).find((f) => f.includes("adminsdk") && f.endsWith(".json"));
if (!archivo) { console.error("No encuentro la llave *adminsdk*.json en la carpeta backend/."); process.exit(1); }
const llave = require(path.join(carpeta, archivo));
admin.initializeApp({ credential: admin.credential.cert(llave) });

const clave = process.argv[2];
if (!clave || clave.length < 8) { console.error("Escribe una clave de al menos 8 caracteres entre comillas."); process.exit(1); }
admin.auth().getUserByEmail("admin@huenu.cl")
  .then((u) => admin.auth().updateUser(u.uid, { password: clave }))
  .then(() => { console.log("Listo: admin@huenu.cl ya tiene la clave nueva."); process.exit(0); })
  .catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
