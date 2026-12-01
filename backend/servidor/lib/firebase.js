// Conexión de administrador a Firestore. La llave va en la variable de entorno
// FIREBASE_SERVICE_ACCOUNT (el contenido completo del archivo .json), nunca en el código.
const admin = require("firebase-admin");

if (!admin.apps.length) {
  const llave = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!llave) throw new Error("Falta la variable FIREBASE_SERVICE_ACCOUNT en Vercel");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(llave)) });
}

module.exports = { admin, db: admin.firestore() };
