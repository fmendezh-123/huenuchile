# Backend Huenu Chile

Backend de la tienda online Huenu Chile: base de datos, reglas de seguridad, API para el frontend, servidor de pedidos y pagos (Webpay Plus).

| Parte | Tecnología | Carpeta |
|---|---|---|
| Base de datos | Cloud Firestore (Firebase, plan Spark) | — |
| Autenticación | Firebase Authentication (correo y contraseña) | — |
| Reglas de seguridad | Firestore Security Rules | `firestore.rules` |
| API para el frontend | JavaScript (SDK Firebase 10.12.2) | `api/` |
| Servidor (pedidos, cupones, correos, vencidos, Webpay) | Funciones serverless en Vercel (Node 18+, firebase-admin) | `servidor/` |
| Tarea programada (pedidos vencidos) | GitHub Actions, cada 10 min | `../.github/workflows/liberar-vencidos.yml` |
| Scripts de administración | Node (firebase-admin) | `scripts/` |
| Página temporal del dominio | Firebase Hosting | `hosting-temporal/` |

> **Por qué Vercel y no Cloud Functions:** el plan Spark (gratis) de Firebase no permite Cloud Functions. Las funciones de servidor se publican en Vercel (plan Hobby, gratis) y se conectan a Firestore con la cuenta de servicio.

---

## 1. Modelo de datos (Firestore)

| Colección | Documento | Campos principales |
|---|---|---|
| `categorias` | id (ej. `scrunchies`) | `nombre, orden, activa` |
| `productos` | id (ej. `scrunchie-normal-lycra`) | `nombre, categoriaId, precio, tela, tamano, detalle, descripcion, imagenes[], activo, nuevo, piezaUnica, vendidos, variantes{ colorId: {nombre, hex, stock} }` |
| `pedidos` | id automático | `cliente{nombre, rut, email, telefono, direccion}, items[], subtotal, descuento, cupon, total, metodoPago, metodoEntrega, estado, venceEn, referenciaPago, pagoWebpay, usuarioId, creadoEn` |
| `cupones` | código (ej. `HUENU10`) | `codigo, porcentajeDescuento, fechaExpiracion, activo` |
| `usuarios` | uid de Firebase Auth | `nombre, email, rol ("cliente" o "admin"), rut, telefono, direcciones[], favoritos[]` |
| `configuracion` | `tienda` | `carrusel[], productoDestacadoId, contacto{}, datosTransferencia{banco, tipoCuenta, numeroCuenta, rut, titular}` |
| `suscriptores` | correo | `email, activo, creadoEn` |

**Estados de un pedido:** `pendiente → pagado → enviado → entregado`, o `cancelado`.
**Plazo para pagar:** 15 minutos (Webpay / MercadoPago) y 24 horas (transferencia). Si vence, el pedido se cancela y el stock vuelve al color.
**Entrega:** `retiro` (retiro presencial, sin dirección), `bluexpress` o `starken` (envío por pagar, exige dirección).

## 2. Reglas de seguridad (`firestore.rules`)

- Catálogo, categorías y configuración: lectura pública; escritura solo admin (`usuarios/{uid}.rol == "admin"`).
- Pedidos: **solo el servidor los crea**; la clienta ve los suyos; la admin ve todos y cambia el estado.
- Cupones: solo admin (la tienda los valida a través del servidor).
- Usuarios: cada una edita su ficha, pero no puede cambiarse el rol.
- Suscriptores: cualquiera se suscribe; solo admin ve la lista.

Publicar: `cd backend && npx firebase-tools@13 deploy --only firestore:rules --project huenu-chile`

## 3. Servidor (`servidor/`, Vercel)

| Endpoint | Método | Qué hace |
|---|---|---|
| `/api/crear-pedido` | POST | Valida datos (RUT, casilla de datos personales, dirección según entrega), aplica cupón, reserva stock por color en una transacción y crea el pedido `pendiente`. Si es transferencia, envía los correos. |
| `/api/validar-cupon` | POST | `{codigo}` → `{codigo, porcentaje}` o error (no existe, inactivo, vencido). |
| `/api/crear-pago` | POST | `{pedidoId}` → crea la transacción Webpay Plus y devuelve `{url, token}`. |
| `/api/confirmar-pago` | GET/POST | Retorno de Webpay: confirma (commit), marca `pagado` y envía correos; si se rechaza o anula, cancela y devuelve el stock. Redirige a `URL_TIENDA/pago-resultado.html`. |
| `/api/liberar-vencidos` | GET | Cancela pedidos vencidos y devuelve stock. Protegido con `CRON_SECRET`. |
| `/api/salud` | GET | Estado del servidor (sin mostrar secretos). |

**Variables de entorno en Vercel:**

| Variable | Valor |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Contenido del JSON de la cuenta de servicio (nunca en el repositorio) |
| `URL_TIENDA` | Dirección pública de la tienda, sin `/` final |
| `CRON_SECRET` | Clave para `/api/liberar-vencidos` (la misma va en los Secrets de GitHub) |
| `GMAIL_USUARIO`, `GMAIL_CLAVE_APP`, `CORREO_DUENA` | Correos automáticos (Gmail con contraseña de aplicación) |
| `ORIGENES_PERMITIDOS` | Dominios que pueden llamar al servidor, separados por coma |
| `TBK_AMBIENTE`, `TBK_CODIGO_COMERCIO`, `TBK_API_KEY` | Solo para cobrar en producción. Sin ellas usa el ambiente de integración de Transbank |

Publicar: en Vercel, *Add New → Project → huenuchile*, **Root Directory** `backend/servidor`, Framework `Other`, agregar las variables y *Deploy*.

**Secrets de GitHub Actions** (*Settings → Secrets and variables → Actions*): `SERVIDOR_URL` y `CRON_SECRET`.

## 4. API para el frontend (`api/huenu-api.js`)

```js
// npm install firebase@10.12.2
import * as api from "../backend/api/huenu-api.js";
api.configurarServidor("https://<servidor>.vercel.app");

const productos = await api.obtenerProductos({ categoriaId: "scrunchies" });
api.carrito.agregar(productos[0], productos[0].colores[0]?.id ?? null, 1);
const cupon = await api.validarCupon("HUENU10");
const pedido = await api.crearPedido({
  metodoPago: "transferencia", metodoEntrega: "retiro", aceptaDatos: true, cupon: cupon.codigo,
  cliente: { nombre: "Ana Pérez", rut: "12.345.678-5", email: "ana@correo.cl", telefono: "+56912345678", direccion: null },
});
```

| Grupo | Funciones |
|---|---|
| Catálogo | `obtenerCategorias, obtenerProductos, obtenerProducto, obtenerMasVendidos, buscarProductos, obtenerConfiguracion` |
| Carrito | `carrito.{obtener, agregar, cambiarCantidad, quitar, vaciar, cantidadTotal, total, alCambiar}`, `calcularTotal` |
| Compra | `configurarServidor, METODOS_ENTREGA, validarCupon, rutValido, validarCliente, crearPedido, pagarConWebpay, suscribirNewsletter` |
| Cuentas | `registrar, iniciarSesion, cerrarSesion, recuperarContrasena, alCambiarSesion, obtenerMiPerfil, actualizarMiPerfil, alternarFavorito, misPedidos, esAdmin` |
| Panel admin | `adminListarPedidos, adminCambiarEstado, adminCancelarPedido, adminLiberarVencidos, adminListarProductos, adminGuardarProducto, adminCambiarStock, adminGuardarConfiguracion, adminListarCupones, adminGuardarCupon, adminListarSuscriptores` |

`huenu-api.cdn.js` es la misma API para HTML sin npm. `ejemplo.html` muestra el flujo completo (catálogo, carrito, cupón, entrega, casilla de datos, transferencia y Webpay). `pago-resultado.html` va en la raíz del sitio publicado.

## 5. Scripts (`scripts/`)

La llave de la cuenta de servicio (`*adminsdk*.json`) se deja en `backend/` en el computador local; `.gitignore` impide subirla.

| Script | Uso |
|---|---|
| `catalogo-clienta.js` | Carga categorías y productos de la clienta desde `catalogo-clienta.json` |
| `preparar-datos-prueba.mjs` | Colores con stock de prueba (uno en 0) y cupones `HUENU10` / `VENCIDO20`. `--quitar` los borra |
| `cambiar-clave-admin.js` | Cambia la contraseña de la cuenta administradora |
| `../api/probar-api.js` | Prueba de punta a punta contra Firebase real (catálogo, seguridad, cupones, pedidos, Webpay, vencidos) y limpia lo que crea |

## 6. Pagos con Webpay Plus

Integración REST v1.2. Ambiente de integración por defecto (sin cobros reales). Tarjeta de prueba VISA `4051 8856 0044 6623`, CVV `123`, cualquier fecha; RUT `11.111.111-1`, clave `123`. Para producción, la clienta obtiene su código de comercio con Transbank y se configuran `TBK_AMBIENTE=produccion`, `TBK_CODIGO_COMERCIO` y `TBK_API_KEY` en Vercel.

## 7. Dominio

Firebase Hosting (`firebase.json`, carpeta `hosting-temporal/` hasta que se publique el build del frontend). Dominio `huenuchile.cl`: *Hosting → Agregar dominio personalizado* y registros DNS (A y TXT) en NIC.cl. El certificado SSL lo emite Firebase al propagarse el DNS.
