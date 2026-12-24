import { useCallback, useEffect, useMemo, useState } from 'react'
import './Admin.css'
import * as api from '../../services/huenu-api.js'

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const pesos = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-CL')}`

const aFecha = (ts) => {
  if (!ts) return null
  if (typeof ts.toDate === 'function') return ts.toDate()
  if (ts.seconds) return new Date(ts.seconds * 1000)
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? null : d
}

const fechaCorta = (ts) =>
  aFecha(ts)?.toLocaleString('es-CL', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  }) || '—'

const fechaDia = (ts) =>
  aFecha(ts)?.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' }) || '—'

const aInputFecha = (ts) => {
  const d = aFecha(ts)
  if (!d) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const crearId = (texto) =>
  String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)

const iniciales = (nombre) =>
  String(nombre || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')

const ESTADOS = {
  pendiente: 'Esperando pago',
  pagado: 'Pagado · por preparar',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
}
const PAGOS = { webpay: 'Webpay', transferencia: 'Transferencia', mercadopago: 'MercadoPago' }
const ENTREGAS = { retiro: 'Retiro coordinado', bluexpress: 'Bluexpress (por pagar)', starken: 'Starken (por pagar)' }
const VENDIDOS = ['pagado', 'enviado', 'entregado']

// Qué estados se pueden elegir desde cada estado
const SIGUIENTES = {
  pendiente: ['pendiente', 'pagado', 'cancelado'],
  pagado: ['pagado', 'enviado', 'entregado', 'cancelado'],
  enviado: ['enviado', 'entregado'],
  entregado: ['entregado'],
  cancelado: ['cancelado'],
}

const mensajeError = (error) => {
  const code = error?.code || ''
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'Correo o contraseña incorrectos.'
  if (code.includes('too-many-requests')) return 'Demasiados intentos. Espera unos minutos y prueba de nuevo.'
  if (code.includes('invalid-email')) return 'El correo no es válido.'
  if (code.includes('permission-denied')) return 'No tienes permiso para hacer esto.'
  if (code.includes('network')) return 'Sin conexión. Revisa tu internet.'
  return error?.message || 'Algo salió mal. Intenta de nuevo.'
}

// ---------------------------------------------------------------------
// Entrada: revisa la sesión
// ---------------------------------------------------------------------
function Admin() {
  const [sesion, setSesion] = useState({ cargando: true, usuario: null, admin: false })

  useEffect(
    () =>
      api.alCambiarSesion(async (usuario) => {
        if (!usuario) {
          setSesion({ cargando: false, usuario: null, admin: false })
          return
        }
        let admin
        try {
          admin = await api.esAdmin()
        } catch {
          admin = false
        }
        setSesion({ cargando: false, usuario, admin })
      }),
    []
  )

  if (sesion.cargando) {
    return (
      <div className="admin-login-page">
        <p className="admin-login-loading">Cargando…</p>
      </div>
    )
  }

  if (!sesion.usuario) return <AdminLogin />

  if (!sesion.admin) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <img src="/logos/Búho Huenu Turquesa.png" alt="HuenuChile" />
          <h1>Sin permisos</h1>
          <p>
            La cuenta <strong>{sesion.usuario.email}</strong> no es administradora de la
            tienda.
          </p>
          <button type="button" className="admin-login-submit" onClick={() => api.cerrarSesion()}>
            Entrar con otra cuenta
          </button>
          <a className="admin-login-link" href="/">← Volver a la tienda</a>
        </div>
      </div>
    )
  }

  return <AdminPanel usuario={sesion.usuario} />
}

// ---------------------------------------------------------------------
// Inicio de sesión
// ---------------------------------------------------------------------
function AdminLogin() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' })

  const entrar = async (event) => {
    event.preventDefault()
    if (!email.trim() || !clave) {
      setMensaje({ tipo: 'error', texto: 'Escribe tu correo y tu contraseña.' })
      return
    }
    setEnviando(true)
    setMensaje({ tipo: '', texto: '' })
    try {
      await api.iniciarSesion(email.trim(), clave)
    } catch (error) {
      setMensaje({ tipo: 'error', texto: mensajeError(error) })
      setEnviando(false)
    }
  }

  const recuperar = async () => {
    if (!email.trim()) {
      setMensaje({ tipo: 'error', texto: 'Escribe tu correo arriba y vuelve a apretar "¿Olvidaste tu contraseña?".' })
      return
    }
    try {
      await api.recuperarContrasena(email.trim())
      setMensaje({ tipo: 'ok', texto: `Te enviamos un correo a ${email.trim()} para crear una contraseña nueva.` })
    } catch (error) {
      setMensaje({ tipo: 'error', texto: mensajeError(error) })
    }
  }

  return (
    <div className="admin-login-page">
      <form className="admin-login-card" onSubmit={entrar}>
        <img src="/logos/Búho Huenu Turquesa.png" alt="HuenuChile" />
        <span className="admin-eyebrow">PANEL DE GESTIÓN</span>
        <h1>Hola de nuevo</h1>
        <p>Entra con la cuenta de administración de HuenuChile.</p>

        <label>
          Correo
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Escribe tu correo"
          />
        </label>

        <label>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
        </label>

        {mensaje.texto && (
          <p className={mensaje.tipo === 'ok' ? 'admin-login-ok' : 'admin-login-error'} role="alert">
            {mensaje.texto}
          </p>
        )}

        <button type="submit" className="admin-login-submit" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>

        <button type="button" className="admin-login-link" onClick={recuperar}>
          ¿Olvidaste tu contraseña?
        </button>
        <a className="admin-login-link" href="/">← Volver a la tienda</a>
      </form>
    </div>
  )
}

// ---------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------
function AdminPanel({ usuario }) {
  const [activeSection, setActiveSection] = useState('Resumen')
  const [productos, setProductos] = useState([])
  const [pedidos, setPedidos] = useState([])
  const [categorias, setCategorias] = useState([])
  const [cupones, setCupones] = useState([])
  const [registradas, setRegistradas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [pedidoAbierto, setPedidoAbierto] = useState(null)

  const avisar = (texto) => {
    setAviso(texto)
    window.clearTimeout(avisar.t)
    avisar.t = window.setTimeout(() => setAviso(''), 3500)
  }

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      // Anula pedidos sin pagar que ya vencieron y devuelve su stock
      await api.adminLiberarVencidos().catch(() => 0)
      const [prods, peds, cats, cups] = await Promise.all([
        api.adminListarProductos(),
        api.adminListarPedidos(),
        api.obtenerCategorias(),
        api.adminListarCupones(),
      ])
      setProductos(prods)
      setPedidos(peds)
      setCategorias(cats)
      setCupones(cups.sort((a, b) => a.codigo.localeCompare(b.codigo)))
      // Cuentas de clientas (si falla, el resto del panel igual funciona)
      setRegistradas(await api.adminListarClientasRegistradas().catch(() => []))
    } catch (e) {
      console.error('Error cargando el panel:', e)
      setError(mensajeError(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial desde Firebase
    cargar()
  }, [cargar])

  const nombreCategoria = (id) => categorias.find((c) => c.id === id)?.nombre || id || 'Sin categoría'

  const porAtender = pedidos.filter((p) => p.estado === 'pagado').length
  const menuItems = [
    { name: 'Resumen', icon: '▦' },
    { name: 'Pedidos', icon: '♧', badge: porAtender },
    { name: 'Clientes', icon: '♙' },
    { name: 'Productos', icon: '⬡' },
    { name: 'Promociones', icon: '%' },
    { name: 'Configuración', icon: '⚙' },
  ]

  const titulos = {
    Resumen: 'Hola, HuenuChile',
    Pedidos: 'Gestión de pedidos',
    Clientes: 'Registro de clientes',
    Productos: 'Gestión de productos',
    Promociones: 'Cupones de descuento',
    Configuración: 'Configuración de la tienda',
  }

  const hoy = new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <img src="/logos/Búho Huenu Turquesa.png" alt="HuenuChile" />
          <span>huenuchile</span>
        </div>

        <p className="admin-sidebar-label">PANEL DE GESTIÓN</p>

        <nav className="admin-navigation">
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`admin-nav-item ${activeSection === item.name ? 'active' : ''}`}
              onClick={() => setActiveSection(item.name)}
            >
              <span className="admin-nav-icon">{item.icon}</span>
              <span>{item.name}</span>
              {item.badge > 0 && <span className="admin-nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-user">
            <span className="admin-avatar">HC</span>
            <div>
              <strong>HuenuChile</strong>
              <small>{usuario.email}</small>
            </div>
          </div>

          <button className="admin-back-store" onClick={() => (window.location.href = '/')}>
            ← Volver a la tienda
          </button>
          <button className="admin-back-store" onClick={() => api.cerrarSesion()}>
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <small className="admin-capitalize">{hoy}</small>
            <h1>{titulos[activeSection]}</h1>
          </div>

          <div className="admin-topbar-actions">
            <button type="button" className="admin-refresh" onClick={cargar} disabled={cargando}>
              {cargando ? 'Actualizando…' : '↻ Actualizar'}
            </button>
            <span className="admin-avatar">HC</span>
          </div>
        </header>

        <section className="admin-content">
          {error && (
            <div className="admin-error-box" role="alert">
              <strong>No se pudieron cargar los datos.</strong> {error}{' '}
              <button type="button" onClick={cargar}>Reintentar</button>
            </div>
          )}

          {cargando && !pedidos.length && !productos.length ? (
            <p className="admin-loading">Cargando datos de la tienda…</p>
          ) : (
            <>
              {activeSection === 'Resumen' && (
                <Resumen
                  pedidos={pedidos}
                  productos={productos}
                  nombreCategoria={nombreCategoria}
                  abrirPedido={setPedidoAbierto}
                  irA={setActiveSection}
                />
              )}
              {activeSection === 'Pedidos' && (
                <Pedidos
                  pedidos={pedidos}
                  abrirPedido={setPedidoAbierto}
                  recargar={cargar}
                  avisar={avisar}
                />
              )}
              {activeSection === 'Clientes' && <Clientes pedidos={pedidos} registradas={registradas} />}
              {activeSection === 'Productos' && (
                <Productos
                  productos={productos}
                  categorias={categorias}
                  nombreCategoria={nombreCategoria}
                  recargar={cargar}
                  avisar={avisar}
                />
              )}
              {activeSection === 'Promociones' && (
                <Promociones cupones={cupones} recargar={cargar} avisar={avisar} />
              )}
              {activeSection === 'Configuración' && <AjustesTienda avisar={avisar} />}
            </>
          )}

          {pedidoAbierto && (
            <DetallePedido
              pedido={pedidos.find((p) => p.id === pedidoAbierto.id) || pedidoAbierto}
              cerrar={() => setPedidoAbierto(null)}
              recargar={cargar}
              avisar={avisar}
            />
          )}
        </section>
      </main>

      {aviso && <div className="admin-toast" role="status">{aviso}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------
function Resumen({ pedidos, productos, nombreCategoria, abrirPedido, irA }) {
  const ahora = new Date()
  const delMes = pedidos.filter((p) => {
    const d = aFecha(p.creadoEn)
    return d && d.getMonth() === ahora.getMonth() && d.getFullYear() === ahora.getFullYear()
  })
  const ventasMes = delMes.filter((p) => VENDIDOS.includes(p.estado)).reduce((s, p) => s + (p.total || 0), 0)
  const porPreparar = pedidos.filter((p) => p.estado === 'pagado').length
  const esperandoPago = pedidos.filter((p) => p.estado === 'pendiente').length
  const visibles = productos.filter((p) => p.activo)
  const agotados = visibles.filter((p) => p.agotado)
  const stockBajo = visibles
    .filter((p) => p.controlaStock && p.stockTotal <= 1)
    .sort((a, b) => a.stockTotal - b.stockTotal)
  const clientas = new Set(pedidos.map((p) => p.cliente?.email).filter(Boolean)).size
  const masVendidos = [...visibles].sort((a, b) => (b.vendidos || 0) - (a.vendidos || 0)).slice(0, 3)

  return (
    <div className="admin-dashboard">
      <div className="admin-stats">
        <article className="admin-stat-card">
          <span>Ventas del mes</span>
          <strong>{pesos(ventasMes)}</strong>
          <small>{delMes.filter((p) => VENDIDOS.includes(p.estado)).length} pedidos pagados</small>
        </article>
        <article className="admin-stat-card">
          <span>Por preparar</span>
          <strong>{porPreparar}</strong>
          <small>{esperandoPago} esperando pago</small>
        </article>
        <article className="admin-stat-card">
          <span>Clientas</span>
          <strong>{clientas}</strong>
          <small>{pedidos.length} pedidos en total</small>
        </article>
        <article className="admin-stat-card">
          <span>Productos visibles</span>
          <strong>{visibles.length}</strong>
          <small>{agotados.length} agotados</small>
        </article>
      </div>

      <section className="admin-panel admin-stock-panel">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">INVENTARIO</span>
            <h2>Stock bajo o agotado</h2>
            <p>Productos visibles con 1 unidad o menos.</p>
          </div>
          <span className="admin-alert-count">{stockBajo.length} alertas</span>
        </div>

        <div className="admin-stock-list">
          {stockBajo.slice(0, 6).map((p) => (
            <div className="admin-stock-item" key={p.id}>
              <div>
                <strong>{p.nombre}</strong>
                <p>{nombreCategoria(p.categoriaId)}</p>
              </div>
              <strong>{p.stockTotal} {p.stockTotal === 1 ? 'unidad' : 'unidades'}</strong>
              <span>{p.stockTotal <= 0 ? 'Agotado' : 'Última unidad'}</span>
            </div>
          ))}
          {stockBajo.length === 0 && <p className="admin-empty">Todo con stock 🎉</p>}
        </div>

        {stockBajo.length > 6 && (
          <button className="admin-view-all" onClick={() => irA('Productos')}>
            Ver los {stockBajo.length} en Productos →
          </button>
        )}
      </section>

      <div className="admin-dashboard-grid">
        <section className="admin-panel admin-recent-orders">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">ACTIVIDAD RECIENTE</span>
              <h3>Últimos pedidos</h3>
            </div>
            <button className="admin-view-all" onClick={() => irA('Pedidos')}>Ver todos →</button>
          </div>

          <div className="admin-orders-table">
            <div className="admin-orders-header">
              <span>PEDIDO</span>
              <span>CLIENTA</span>
              <span>PRODUCTOS</span>
              <span>TOTAL</span>
              <span>ESTADO</span>
            </div>
            {pedidos.slice(0, 5).map((p) => (
              <div className="admin-orders-row" key={p.id}>
                <button type="button" className="admin-view-order" onClick={() => abrirPedido(p)}>
                  #{p.numero || p.id.slice(0, 6)}
                </button>
                <span>{p.cliente?.nombre || '—'}</span>
                <span>{resumenItems(p)}</span>
                <strong>{pesos(p.total)}</strong>
                <span><small className={`admin-order-status estado-${p.estado}`}>{ESTADOS[p.estado] || p.estado}</small></span>
              </div>
            ))}
            {pedidos.length === 0 && <p className="admin-empty">Todavía no hay pedidos.</p>}
          </div>
        </section>

        <section className="admin-panel admin-favorites-panel">
          <span className="admin-eyebrow">MÁS VENDIDOS</span>
          <h3>Productos favoritos</h3>
          {masVendidos.map((p) => (
            <div className="admin-favorite-item" key={p.id}>
              <div className="admin-favorite-image">
                {p.imagenes?.[0] ? <img src={p.imagenes[0]} alt={p.nombre} /> : '✿'}
              </div>
              <div>
                <strong>{p.nombre}</strong>
                <small>{p.vendidos || 0} vendidos</small>
              </div>
              <b>{pesos(p.precio)}</b>
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}

const resumenItems = (p) =>
  (p.items || [])
    .map((i) => `${i.nombre}${i.colorNombre ? ` (${i.colorNombre})` : ''} x${i.cantidad}`)
    .join(', ') || '—'

// ---------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------
function Pedidos({ pedidos, abrirPedido, recargar, avisar }) {
  const [filtro, setFiltro] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [guardando, setGuardando] = useState('')

  const cuenta = (estado) => pedidos.filter((p) => p.estado === estado).length

  const lista = pedidos.filter((p) => {
    if (filtro !== 'todos' && p.estado !== filtro) return false
    const texto = `${p.numero || ''} ${p.cliente?.nombre || ''} ${p.cliente?.email || ''} ${resumenItems(p)}`.toLowerCase()
    return texto.includes(busqueda.toLowerCase().trim())
  })

  const cambiarEstado = async (pedido, nuevo) => {
    if (nuevo === pedido.estado) return
    const numero = pedido.numero || pedido.id
    try {
      if (nuevo === 'cancelado') {
        if (!window.confirm(`¿Cancelar el pedido #${numero}? Los productos vuelven al stock.`)) return
        setGuardando(pedido.id)
        await api.adminCancelarPedido(pedido.id)
        avisar(`Pedido #${numero} cancelado y stock devuelto.`)
      } else {
        if (nuevo === 'pagado' && pedido.metodoPago === 'transferencia' &&
          !window.confirm(`¿Confirmas que llegó la transferencia de ${pesos(pedido.total)} del pedido #${numero}?`)) return
        setGuardando(pedido.id)
        await api.adminCambiarEstado(pedido.id, nuevo)
        avisar(`Pedido #${numero}: ${ESTADOS[nuevo]}.`)
      }
      await recargar()
    } catch (e) {
      alert(mensajeError(e))
    } finally {
      setGuardando('')
    }
  }

  return (
    <div className="admin-orders-page">
      <div className="admin-orders-heading">
        <div>
          <span className="admin-eyebrow">GESTIÓN DE PEDIDOS</span>
          <h2>Registro de pedidos</h2>
          <p>
            Webpay marca el pedido como <b>pagado</b> solo. Las transferencias las marcas tú
            cuando veas el dinero en la cuenta.
          </p>
        </div>
      </div>

      <div className="admin-order-stats">
        <article><strong>{cuenta('pendiente')}</strong><span>Esperando pago</span></article>
        <article><strong>{cuenta('pagado')}</strong><span>Por preparar</span></article>
        <article><strong>{cuenta('enviado')}</strong><span>Enviados</span></article>
        <article><strong>{cuenta('entregado')}</strong><span>Entregados</span></article>
      </div>

      <section className="admin-panel admin-orders-management">
        <div className="admin-filters">
          {['todos', 'pendiente', 'pagado', 'enviado', 'entregado', 'cancelado'].map((e) => (
            <button
              key={e}
              type="button"
              className={filtro === e ? 'active' : ''}
              onClick={() => setFiltro(e)}
            >
              {e === 'todos' ? `Todos (${pedidos.length})` : `${ESTADOS[e]} (${cuenta(e)})`}
            </button>
          ))}
          <input
            type="search"
            placeholder="⌕ Buscar por número, nombre, correo o producto"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <div className="admin-orders-table">
          <div className="admin-orders-header">
            <span>N.º Y FECHA</span>
            <span>CLIENTA</span>
            <span>PRODUCTOS</span>
            <span>TOTAL</span>
            <span>ESTADO</span>
          </div>

          {lista.map((p) => (
            <div className="admin-orders-row" key={p.id}>
              <div>
                <button type="button" className="admin-view-order" onClick={() => abrirPedido(p)}>
                  Ver #{p.numero || p.id.slice(0, 6)}
                </button>
                <small className="admin-muted">{fechaCorta(p.creadoEn)}</small>
              </div>
              <span>
                {p.cliente?.nombre || '—'}
                <small className="admin-muted">{ENTREGAS[p.metodoEntrega] || p.metodoEntrega}</small>
              </span>
              <span>{resumenItems(p)}</span>
              <strong>
                {pesos(p.total)}
                <small className="admin-muted">{PAGOS[p.metodoPago] || p.metodoPago}</small>
              </strong>
              <select
                value={p.estado}
                disabled={guardando === p.id || (SIGUIENTES[p.estado] || []).length <= 1}
                onChange={(e) => cambiarEstado(p, e.target.value)}
                className={`estado-${p.estado}`}
              >
                {(SIGUIENTES[p.estado] || [p.estado]).map((e) => (
                  <option key={e} value={e}>{ESTADOS[e] || e}</option>
                ))}
              </select>
            </div>
          ))}

          {lista.length === 0 && <p className="admin-empty">No hay pedidos con ese filtro.</p>}
        </div>
      </section>
    </div>
  )
}

function DetallePedido({ pedido, cerrar, recargar, avisar }) {
  const c = pedido.cliente || {}
  const d = c.direccion || {}
  const [reembolsando, setReembolsando] = useState(false)
  const reembolsado = pedido.montoReembolsado || 0
  const restante = (pedido.total || 0) - reembolsado
  const puedeReembolsar =
    pedido.metodoPago === 'webpay' &&
    pedido.referenciaPago &&
    ['pagado', 'enviado', 'entregado'].includes(pedido.estado) &&
    restante > 0

  const reembolsar = async (parcial) => {
    let monto = null
    if (parcial) {
      const texto = window.prompt(`¿Cuánto reembolsar? (máximo ${pesos(restante)})`, '')
      if (texto === null) return
      monto = Math.round(Number(String(texto).replace(/[^0-9]/g, '')))
      if (!(monto > 0 && monto <= restante)) return alert(`Escribe un monto entre $1 y ${pesos(restante)}.`)
    } else if (!window.confirm(`¿Reembolsar ${pesos(restante)} completos? El pedido se cancela y los productos vuelven al stock.`)) {
      return
    }
    setReembolsando(true)
    try {
      const r = await api.adminReembolsarWebpay(pedido.id, monto)
      avisar(`Reembolso de ${pesos(r.monto)} hecho en Webpay.`)
      await recargar()
    } catch (e) {
      alert(mensajeError(e))
    } finally {
      setReembolsando(false)
    }
  }
  return (
    <div className="admin-modal-overlay" onClick={cerrar}>
      <div className="admin-order-modal" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-heading">
          <div>
            <span className="admin-eyebrow">DETALLE DE COMPRA</span>
            <h2>Pedido #{pedido.numero || pedido.id}</h2>
          </div>
          <button type="button" onClick={cerrar} aria-label="Cerrar">✕</button>
        </div>

        <div className="admin-modal-section">
          <h3>Clienta</h3>
          <p><strong>Nombre:</strong> {c.nombre || '—'}</p>
          <p><strong>RUT:</strong> {c.rut || '—'}</p>
          <p><strong>Correo:</strong> {c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</p>
          <p><strong>Teléfono:</strong> {c.telefono ? <a href={`https://wa.me/${c.telefono.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{c.telefono}</a> : '—'}</p>
        </div>

        <div className="admin-modal-section">
          <h3>Entrega</h3>
          <p><strong>Método:</strong> {ENTREGAS[pedido.metodoEntrega] || pedido.metodoEntrega}</p>
          {pedido.metodoEntrega !== 'retiro' && (
            <p>
              <strong>Dirección:</strong>{' '}
              {[`${d.calle || ''} ${d.numero || ''}`.trim(), d.depto, d.comuna, d.region].filter(Boolean).join(', ') || '—'}
            </p>
          )}
        </div>

        <div className="admin-modal-section">
          <h3>Productos</h3>
          {(pedido.items || []).map((i, n) => (
            <div className="admin-modal-product" key={`${i.productoId}-${i.color || n}`}>
              <div>
                <strong>{i.nombre}</strong>
                {i.colorNombre && <p><strong>Color:</strong> {i.colorNombre}</p>}
                <p>{i.cantidad} × {pesos(i.precioUnitario)} = {pesos(i.subtotal)}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="admin-modal-section">
          <h3>Pago</h3>
          <p><strong>Subtotal:</strong> {pesos(pedido.subtotal)}</p>
          {pedido.descuento > 0 && (
            <p><strong>Descuento:</strong> -{pesos(pedido.descuento)} {pedido.cupon?.codigo && `(${pedido.cupon.codigo}, ${pedido.cupon.porcentaje}%)`}</p>
          )}
          <p><strong>Total:</strong> {pesos(pedido.total)}</p>
          <p><strong>Método:</strong> {PAGOS[pedido.metodoPago] || pedido.metodoPago}</p>
          {pedido.referenciaPago && (
            <p>
              <strong>Token Webpay:</strong> <code className="admin-token">{pedido.referenciaPago}</code>{' '}
              <button
                type="button"
                className="admin-link-button"
                onClick={() => navigator.clipboard?.writeText(pedido.referenciaPago).then(() => avisar('Token copiado.'))}
              >
                Copiar
              </button>
            </p>
          )}
          {pedido.pagoWebpay?.codigoAutorizacion && (
            <p><strong>Autorización:</strong> {pedido.pagoWebpay.codigoAutorizacion} {pedido.pagoWebpay.tarjeta}</p>
          )}
          {reembolsado > 0 && (
            <p><strong>Reembolsado:</strong> {pesos(reembolsado)} de {pesos(pedido.total)}</p>
          )}
          {(pedido.reembolsos || []).map((r, n) => (
            <p key={n} className="admin-muted">
              Reembolso {pesos(r.monto)} · {r.tipo === 'REVERSED' ? 'reversa' : 'anulación'} · {fechaCorta(r.fecha)}
            </p>
          ))}
          {puedeReembolsar && (
            <div className="admin-refund-actions">
              <button type="button" onClick={() => reembolsar(false)} disabled={reembolsando}>
                Reembolsar todo ({pesos(restante)})
              </button>
              <button type="button" onClick={() => reembolsar(true)} disabled={reembolsando}>
                Reembolsar una parte
              </button>
            </div>
          )}
          <p><strong>Estado:</strong> {ESTADOS[pedido.estado] || pedido.estado}</p>
          <p><strong>Creado:</strong> {fechaCorta(pedido.creadoEn)}</p>
          {pedido.estado === 'pendiente' && <p><strong>Vence:</strong> {fechaCorta(pedido.venceEn)}</p>}
        </div>

        <button type="button" className="admin-modal-close" onClick={cerrar}>Cerrar detalles</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Clientes (se arman con los pedidos)
// ---------------------------------------------------------------------
function Clientes({ pedidos, registradas = [] }) {
  const [busqueda, setBusqueda] = useState('')

  const clientas = useMemo(() => {
    const mapa = new Map()
    // Primero las que crearon cuenta (aunque todavía no compren)
    for (const u of registradas) {
      const email = (u.email || '').toLowerCase()
      if (!email) continue
      mapa.set(email, {
        email, nombre: u.nombre || email, telefono: u.telefono || '', comuna: u.comuna || '',
        rut: u.rut || '', region: u.region || '', cuenta: true, pedidos: 0, total: 0, ultima: null,
      })
    }
    for (const p of pedidos) {
      const email = (p.cliente?.email || '').toLowerCase()
      if (!email) continue
      const c = mapa.get(email) || {
        email, nombre: p.cliente.nombre, telefono: p.cliente.telefono,
        comuna: p.cliente.direccion?.comuna || '', pedidos: 0, total: 0, ultima: null,
      }
      if (p.estado !== 'cancelado') c.pedidos += 1
      if (VENDIDOS.includes(p.estado)) c.total += p.total || 0
      const f = aFecha(p.creadoEn)
      if (f && (!c.ultima || f > c.ultima)) {
        c.ultima = f
        if (!c.cuenta) c.nombre = p.cliente.nombre || c.nombre
        c.telefono = p.cliente.telefono || c.telefono
        c.comuna = p.cliente.direccion?.comuna || c.comuna
      }
      mapa.set(email, c)
    }
    return [...mapa.values()].sort((a, b) => (b.ultima || 0) - (a.ultima || 0))
  }, [pedidos, registradas])

  const lista = clientas.filter((c) =>
    `${c.nombre} ${c.email} ${c.comuna}`.toLowerCase().includes(busqueda.toLowerCase().trim())
  )
  const conCompras = clientas.filter((c) => c.total > 0)
  const frecuentes = clientas.filter((c) => c.pedidos >= 2).length
  const promedio = conCompras.length ? conCompras.reduce((s, c) => s + c.total, 0) / conCompras.length : 0

  const exportar = () => {
    const filas = [['Nombre', 'Correo', 'Teléfono', 'RUT', 'Comuna', 'Región', 'Con cuenta', 'Pedidos', 'Total comprado', 'Última compra']]
    lista.forEach((c) => filas.push([c.nombre, c.email, c.telefono, c.rut || '', c.comuna, c.region || '',
      c.cuenta ? 'Sí' : 'No', c.pedidos, c.total, c.ultima ? fechaDia(c.ultima) : '']))
    const csv = filas.map((f) => f.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'clientas-huenuchile.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="admin-clients-page">
      <div className="admin-clients-toolbar">
        <input
          type="text"
          placeholder="⌕  Buscar por nombre, correo o comuna"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <button className="admin-export-button" onClick={exportar} disabled={!lista.length}>
          ↓ Exportar Excel (CSV)
        </button>
      </div>

      <div className="admin-client-stats">
        <article><strong>{clientas.length}</strong><span>Clientas</span></article>
        <article><strong>{clientas.filter((c) => c.cuenta).length}</strong><span>Con cuenta</span></article>
        <article><strong>{frecuentes}</strong><span>Con 2 o más pedidos</span></article>
        <article><strong>{pesos(promedio)}</strong><span>Compra promedio</span></article>
      </div>

      <div className="admin-panel admin-clients-table">
        <div className="admin-clients-header">
          <span>CLIENTA</span>
          <span>COMUNA</span>
          <span>PEDIDOS</span>
          <span>TOTAL PAGADO</span>
          <span>ÚLTIMA COMPRA</span>
          <span>TIPO</span>
        </div>

        {lista.map((c) => (
          <div className="admin-clients-row" key={c.email}>
            <div className="admin-client-info">
              <span className="admin-client-avatar">{iniciales(c.nombre)}</span>
              <div>
                <strong>{c.nombre}</strong>
                <small>{c.email}</small>
              </div>
            </div>
            <span>{c.comuna || 'Retiro'}</span>
            <strong>{c.pedidos}</strong>
            <strong>{pesos(c.total)}</strong>
            <span>{c.ultima ? fechaDia(c.ultima) : 'Sin compras'}</span>
            <span>
              <small className="admin-client-status">{c.pedidos >= 2 ? 'Frecuente' : 'Nueva'}</small>
              {c.cuenta && <small className="admin-client-status"> · Con cuenta</small>}
            </span>
          </div>
        ))}

        {lista.length === 0 && <p className="admin-empty">Todavía no hay clientas con pedidos ni cuentas.</p>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------
const PRODUCTO_VACIO = {
  nombre: '', descripcion: '', detalle: '', tela: '', precio: '', categoriaId: '',
  imagenes: '', activo: true, nuevo: false,
}

function Productos({ productos, categorias, nombreCategoria, recargar, avisar }) {
  const [busqueda, setBusqueda] = useState('')
  const [editandoId, setEditandoId] = useState(null) // null = nada, 'nuevo' = creando
  const [form, setForm] = useState(PRODUCTO_VACIO)
  const [guardando, setGuardando] = useState(false)

  const editando = productos.find((p) => p.id === editandoId)

  const abrir = (p) => {
    setEditandoId(p ? p.id : 'nuevo')
    setForm(
      p
        ? {
          nombre: p.nombre || '', descripcion: p.descripcion || '', detalle: p.detalle || '',
          tela: p.tela || '', precio: String(p.precio ?? ''), categoriaId: p.categoriaId || '',
          imagenes: (p.imagenes || []).join('\n'), activo: p.activo !== false, nuevo: !!p.nuevo,
        }
        : PRODUCTO_VACIO
    )
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cerrar = () => {
    setEditandoId(null)
    setForm(PRODUCTO_VACIO)
  }

  const cambiar = (campo) => (e) =>
    setForm((f) => ({ ...f, [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const guardar = async (e) => {
    e.preventDefault()
    const precio = Math.round(Number(form.precio))
    if (!form.nombre.trim()) return alert('Escribe el nombre del producto.')
    if (!(precio > 0)) return alert('Escribe un precio válido.')
    if (!form.categoriaId) return alert('Elige una categoría.')

    const imagenes = form.imagenes.split(/\s+/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s))
    const datos = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim(),
      detalle: form.detalle.trim(),
      tela: form.tela.trim() || null,
      precio,
      categoriaId: form.categoriaId,
      imagenes,
      activo: form.activo,
      nuevo: form.nuevo,
    }

    setGuardando(true)
    try {
      let id = editandoId
      if (editandoId === 'nuevo') {
        id = crearId(datos.nombre)
        if (!id) throw new Error('El nombre necesita letras o números.')
        if (productos.some((p) => p.id === id)) id = `${id}-${Date.now().toString(36).slice(-4)}`
        // Arranca con el color "Original" y 1 unidad, como el resto del catálogo
        Object.assign(datos, {
          variantes: { original: { nombre: 'Original', hex: '', stock: 1 } },
          vendidos: 0, piezaUnica: false, tamano: '',
        })
      }
      await api.adminGuardarProducto(id, datos)
      avisar(editandoId === 'nuevo' ? 'Producto creado.' : 'Cambios guardados.')
      await recargar()
      setEditandoId(id) // queda abierto para ajustar colores y stock
    } catch (err) {
      alert(mensajeError(err))
    } finally {
      setGuardando(false)
    }
  }

  const nuevaCategoria = async () => {
    const nombre = (window.prompt('Nombre de la nueva categoría (ej. Pulseras):') || '').trim()
    if (!nombre) return
    const id = crearId(nombre)
    if (!id) return alert('El nombre necesita letras o números.')
    if (categorias.some((c) => c.id === id)) {
      setForm((f) => ({ ...f, categoriaId: id }))
      return alert(`La categoría "${nombre}" ya existe: quedó elegida.`)
    }
    try {
      await api.adminGuardarCategoria(id, { nombre, activa: true })
      avisar(`Categoría "${nombre}" creada. Ya aparece en la tienda.`)
      await recargar()
      setForm((f) => ({ ...f, categoriaId: id }))
    } catch (err) {
      alert(mensajeError(err))
    }
  }

  const eliminar = async (p) => {
    const ok = window.confirm(
      `¿Eliminar "${p.nombre}" para siempre?\n\n` +
      'Si solo quieres que no se vea en la tienda, usa "Ocultar" (se puede volver a mostrar).\n' +
      'Los pedidos antiguos con este producto no se pierden.'
    )
    if (!ok) return
    try {
      await api.adminBorrarProducto(p.id)
      avisar(`"${p.nombre}" fue eliminado.`)
      if (editandoId === p.id) cerrar()
      await recargar()
    } catch (err) {
      alert(mensajeError(err))
    }
  }

  const alternarVisible = async (p) => {
    try {
      await api.adminGuardarProducto(p.id, { activo: !p.activo })
      avisar(p.activo ? `"${p.nombre}" quedó oculto en la tienda.` : `"${p.nombre}" ya se ve en la tienda.`)
      await recargar()
    } catch (err) {
      alert(mensajeError(err))
    }
  }

  const lista = productos.filter((p) =>
    `${p.nombre} ${nombreCategoria(p.categoriaId)}`.toLowerCase().includes(busqueda.toLowerCase().trim())
  )
  const fotos = form.imagenes.split(/\s+/).filter((s) => /^https?:\/\//.test(s))

  return (
    <div className="admin-products-page">
      <div className="admin-products-heading">
        <span className="admin-eyebrow">CATÁLOGO</span>
        <h2>{editandoId ? (editandoId === 'nuevo' ? 'Nuevo producto' : `Editar: ${editando?.nombre || ''}`) : 'Productos'}</h2>
        <p>Lo que guardes aquí se ve al tiro en la tienda.</p>
      </div>

      {editandoId ? (
        <form className="admin-product-form" onSubmit={guardar}>
          <div className="admin-product-field">
            <label>Nombre del producto</label>
            <input type="text" value={form.nombre} onChange={cambiar('nombre')} placeholder="Ej. Scrunchie maxi en Sofía" />
          </div>

          <div className="admin-product-field">
            <label>Precio en pesos chilenos</label>
            <input type="number" min="1" value={form.precio} onChange={cambiar('precio')} placeholder="3000" />
          </div>

          <div className="admin-product-field">
            <label>Categoría</label>
            <select value={form.categoriaId} onChange={cambiar('categoriaId')}>
              <option value="">Seleccionar categoría</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
              {form.categoriaId && !categorias.some((c) => c.id === form.categoriaId) && (
                <option value={form.categoriaId}>{form.categoriaId} (categoría oculta)</option>
              )}
            </select>
            <button type="button" className="admin-secondary" onClick={nuevaCategoria}>+ Nueva categoría</button>
          </div>

          <div className="admin-product-field">
            <label>Tela (opcional)</label>
            <input type="text" value={form.tela} onChange={cambiar('tela')} placeholder="Ej. Lycra dupont" />
          </div>

          <div className="admin-product-field admin-field-wide">
            <label>Descripción (materiales, cuidados, mensaje de marca)</label>
            <textarea rows={4} value={form.descripcion} onChange={cambiar('descripcion')} />
          </div>

          <div className="admin-product-field admin-field-wide">
            <label>Detalle corto (se ve en la tarjeta del producto)</label>
            <input type="text" value={form.detalle} onChange={cambiar('detalle')} placeholder="Ej. Pinza de 6,5 cm" />
          </div>

          <div className="admin-product-field admin-field-wide">
            <label>Fotos (un link por línea)</label>
            <small className="admin-muted">
              Para fotos nuevas, envíalas al equipo: las subimos y te pasamos el link para pegarlo aquí.
            </small>
            <textarea
              rows={3}
              value={form.imagenes}
              onChange={cambiar('imagenes')}
              placeholder="https://huenu-fotos.web.app/mi-producto-1.jpeg"
            />
            {fotos.length > 0 && (
              <div className="admin-product-preview">
                {fotos.map((src) => <img key={src} src={src} alt="Foto del producto" />)}
              </div>
            )}
          </div>

          <div className="admin-product-field admin-checks">
            <label><input type="checkbox" checked={form.activo} onChange={cambiar('activo')} /> Visible en la tienda</label>
            <label><input type="checkbox" checked={form.nuevo} onChange={cambiar('nuevo')} /> Marcar como nuevo</label>
          </div>

          <div className="admin-form-actions admin-field-wide">
            <button type="submit" className="admin-add-product" disabled={guardando}>
              {guardando ? 'Guardando…' : editandoId === 'nuevo' ? 'Crear producto' : 'Guardar cambios'}
            </button>
            <button type="button" className="admin-secondary" onClick={cerrar}>
              {editandoId === 'nuevo' ? 'Cancelar' : 'Listo, volver a la lista'}
            </button>
          </div>

          {editando && (
            <Colores producto={editando} recargar={recargar} avisar={avisar} />
          )}
        </form>
      ) : (
        <>
          <div className="admin-clients-toolbar">
            <input
              type="text"
              placeholder="⌕  Buscar producto o categoría"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <button className="admin-new-client" onClick={() => abrir(null)}>+ Nuevo producto</button>
            <button className="admin-new-client" onClick={nuevaCategoria}>+ Nueva categoría</button>
          </div>

          <div className="admin-products-list">
            <h3>{lista.length} productos</h3>

            {lista.map((p) => (
              <div className={`admin-product-row ${p.activo ? '' : 'is-hidden'}`} key={p.id}>
                {p.imagenes?.[0] ? (
                  <img src={p.imagenes[0]} alt={p.nombre} className="admin-product-thumbnail" />
                ) : (
                  <div className="admin-product-no-image">Sin foto</div>
                )}
                <div>
                  <strong>{p.nombre}</strong>
                  <small className="admin-muted">{nombreCategoria(p.categoriaId)}{p.activo ? '' : ' · Oculto'}</small>
                </div>
                <div>
                  <strong>{pesos(p.precio)}</strong>
                  <small className={`admin-muted ${p.agotado ? 'admin-text-alert' : ''}`}>
                    {p.controlaStock
                      ? `${p.stockTotal} en stock · ${p.colores.length} ${p.colores.length === 1 ? 'color' : 'colores'}`
                      : 'Sin stock cargado'}
                  </small>
                </div>
                <button type="button" onClick={() => abrir(p)}>Editar</button>
                <button type="button" onClick={() => alternarVisible(p)}>
                  {p.activo ? 'Ocultar' : 'Mostrar'}
                </button>
                <button type="button" className="admin-danger" onClick={() => eliminar(p)}>Eliminar</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Colores({ producto, recargar, avisar }) {
  const [valores, setValores] = useState({})
  const [nuevo, setNuevo] = useState({ nombre: '', hex: '#10c9c2', stock: '1' })
  const [ocupado, setOcupado] = useState(false)

  const valor = (c, campo) => valores[c.id]?.[campo] ?? c[campo] ?? ''
  const cambiar = (id, campo, v) => setValores((s) => ({ ...s, [id]: { ...s[id], [campo]: v } }))

  const ejecutar = async (accion, texto) => {
    setOcupado(true)
    try {
      await accion()
      avisar(texto)
      setValores({})
      await recargar()
    } catch (err) {
      alert(mensajeError(err))
    } finally {
      setOcupado(false)
    }
  }

  const guardarColor = (c) =>
    ejecutar(
      () => api.adminCambiarStock(producto.id, c.id, {
        nombre: String(valor(c, 'nombre')).trim() || c.nombre,
        hex: valor(c, 'hex') || '',
        stock: Number(valor(c, 'stock')) || 0,
      }),
      'Color actualizado.'
    )

  const quitarColor = (c) => {
    if (producto.colores.length === 1 &&
      !window.confirm('Es el único color. Si lo quitas, el producto se vende sin control de stock. ¿Seguir?')) return
    if (!window.confirm(`¿Quitar el color "${c.nombre}"?`)) return
    ejecutar(() => api.adminQuitarColor(producto.id, c.id), 'Color quitado.')
  }

  const agregarColor = () => {
    const nombre = nuevo.nombre.trim()
    if (!nombre) return alert('Escribe el nombre del color.')
    let id = crearId(nombre) || `color-${Date.now().toString(36)}`
    if (producto.colores.some((c) => c.id === id)) return alert('Ese color ya existe.')
    ejecutar(async () => {
      await api.adminCambiarStock(producto.id, id, { nombre, hex: nuevo.hex, stock: Number(nuevo.stock) || 0 })
      setNuevo({ nombre: '', hex: '#10c9c2', stock: '1' })
    }, `Color "${nombre}" agregado.`)
  }

  return (
    <div className="admin-colors admin-field-wide">
      <h3>Colores y stock</h3>
      <p className="admin-muted">Cada color tiene su propio stock. Cuando llega a 0, la tienda lo muestra agotado.</p>

      {producto.colores.map((c) => (
        <div className="admin-color-row" key={c.id}>
          <input
            type="color"
            value={valor(c, 'hex') || '#ffffff'}
            onChange={(e) => cambiar(c.id, 'hex', e.target.value)}
            title="Color"
          />
          <input type="text" value={valor(c, 'nombre')} onChange={(e) => cambiar(c.id, 'nombre', e.target.value)} />
          <label>
            Stock
            <input
              type="number"
              min="0"
              value={valor(c, 'stock')}
              onChange={(e) => cambiar(c.id, 'stock', e.target.value)}
            />
          </label>
          <button type="button" onClick={() => guardarColor(c)} disabled={ocupado || !valores[c.id]}>Guardar</button>
          <button type="button" className="admin-danger" onClick={() => quitarColor(c)} disabled={ocupado}>Quitar</button>
        </div>
      ))}

      {producto.colores.length === 0 && (
        <p className="admin-muted">Sin colores: se vende sin control de stock. Agrega al menos uno.</p>
      )}

      <div className="admin-color-row admin-color-new">
        <input type="color" value={nuevo.hex} onChange={(e) => setNuevo({ ...nuevo, hex: e.target.value })} title="Color" />
        <input
          type="text"
          placeholder="Nuevo color, ej. Rosado"
          value={nuevo.nombre}
          onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
        />
        <label>
          Stock
          <input type="number" min="0" value={nuevo.stock} onChange={(e) => setNuevo({ ...nuevo, stock: e.target.value })} />
        </label>
        <button type="button" onClick={agregarColor} disabled={ocupado}>+ Agregar color</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Cupones (promociones): un cupón por compra, se acaban por fecha
// ---------------------------------------------------------------------
function Promociones({ cupones, recargar, avisar }) {
  const [codigo, setCodigo] = useState('')
  const [porcentaje, setPorcentaje] = useState('')
  const [vence, setVence] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const estado = (c) => {
    const f = aFecha(c.fechaExpiracion)
    if (f && f < new Date()) return { texto: 'Vencido', clase: 'promotion-inactive' }
    return c.activo ? { texto: 'Activo', clase: 'promotion-active' } : { texto: 'Pausado', clase: 'promotion-inactive' }
  }

  const ejecutar = async (accion, texto) => {
    setOcupado(true)
    try {
      await accion()
      avisar(texto)
      await recargar()
      return true
    } catch (err) {
      alert(mensajeError(err))
      return false
    } finally {
      setOcupado(false)
    }
  }

  const crear = async (e) => {
    e.preventDefault()
    const cod = codigo.trim().toUpperCase()
    if (!cod || !porcentaje || !vence) return alert('Completa el código, el porcentaje y la fecha de vencimiento.')
    if (cupones.some((c) => c.codigo === cod)) return alert('Ese código ya existe.')
    const fin = new Date(`${vence}T23:59:59`)
    if (fin < new Date()) return alert('La fecha de vencimiento ya pasó.')
    const ok = await ejecutar(
      () => api.adminGuardarCupon({ codigo: cod, porcentajeDescuento: Number(porcentaje), fechaExpiracion: fin, activo: true }),
      `Cupón ${cod} creado.`
    )
    if (ok) {
      setCodigo('')
      setPorcentaje('')
      setVence('')
    }
  }

  const alternar = (c) =>
    ejecutar(
      () => api.adminGuardarCupon({
        codigo: c.codigo,
        porcentajeDescuento: c.porcentajeDescuento,
        fechaExpiracion: aFecha(c.fechaExpiracion),
        activo: !c.activo,
      }),
      c.activo ? `Cupón ${c.codigo} pausado.` : `Cupón ${c.codigo} activado.`
    )

  const borrar = (c) => {
    if (!window.confirm(`¿Borrar el cupón ${c.codigo}? Ya no se podrá usar.`)) return
    ejecutar(() => api.adminBorrarCupon(c.codigo), `Cupón ${c.codigo} borrado.`)
  }

  return (
    <div className="admin-promotions-page">
      <form className="promotion-form" onSubmit={crear}>
        <h2>Crear cupón</h2>
        <p>Un cupón por compra (no se acumulan) y vale hasta la fecha que elijas.</p>

        <div className="promotion-form-grid">
          <div className="promotion-field">
            <label>Código</label>
            <input
              type="text"
              placeholder="Ej: HUENU20"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            />
          </div>

          <div className="promotion-field">
            <label>Descuento (%)</label>
            <input
              type="number"
              min="1"
              max="100"
              placeholder="Ej: 15"
              value={porcentaje}
              onChange={(e) => setPorcentaje(e.target.value)}
            />
          </div>

          <div className="promotion-field">
            <label>Vale hasta (incluido)</label>
            <input type="date" value={vence} min={aInputFecha(new Date())} onChange={(e) => setVence(e.target.value)} />
          </div>
        </div>

        <button className="promotion-create-button" type="submit" disabled={ocupado}>
          + Crear cupón
        </button>
      </form>

      <div className="promotion-list">
        <div className="promotion-list-heading">
          <div>
            <h2>Cupones</h2>
            <p>La clienta lo escribe en el carrito y el descuento se aplica al total.</p>
          </div>
          <span>{cupones.length} cupones</span>
        </div>

        {cupones.map((c) => {
          const e = estado(c)
          return (
            <div className="promotion-item" key={c.codigo}>
              <div className="promotion-item-info">
                <strong>{c.codigo}</strong>
                <span>Descuento: {c.porcentajeDescuento}%</span>
                <small>{c.fechaExpiracion ? `Vale hasta el ${fechaDia(c.fechaExpiracion)}` : 'Sin fecha de vencimiento'}</small>
              </div>

              <div className="promotion-item-actions">
                <span className={e.clase}>{e.texto}</span>
                <button onClick={() => alternar(c)} disabled={ocupado}>{c.activo ? 'Pausar' : 'Activar'}</button>
                <button onClick={() => borrar(c)} disabled={ocupado}>Borrar</button>
              </div>
            </div>
          )
        })}

        {cupones.length === 0 && <p className="promotion-empty">Todavía no hay cupones.</p>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Ajustes de la tienda — interruptor "Ya volvemos" (modo mantenimiento)
// ---------------------------------------------------------------------
const MENSAJE_MANTENIMIENTO_POR_DEFECTO =
  'Estamos tomándonos un descanso. ¡Volvemos muy pronto con más diseños hechos a mano!'

function AjustesTienda({ avisar }) {
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mantenimiento, setMantenimiento] = useState(false)
  const [mensaje, setMensaje] = useState(MENSAJE_MANTENIMIENTO_POR_DEFECTO)
  const [error, setError] = useState('')

  useEffect(() => {
    let vivo = true
    api.obtenerConfiguracion()
      .then((c) => {
        if (!vivo) return
        setMantenimiento(!!c.mantenimiento)
        if (c.mensajeMantenimiento) setMensaje(c.mensajeMantenimiento)
      })
      .catch(() => vivo && setError('No se pudo leer el estado actual de la tienda.'))
      .finally(() => vivo && setCargando(false))
    return () => { vivo = false }
  }, [])

  const guardar = async (nuevoEstado, nuevoMensaje) => {
    setGuardando(true)
    setError('')
    try {
      await api.adminGuardarConfiguracion({
        mantenimiento: nuevoEstado,
        mensajeMantenimiento: (nuevoMensaje ?? mensaje).trim() || MENSAJE_MANTENIMIENTO_POR_DEFECTO,
      })
      setMantenimiento(nuevoEstado)
      avisar(nuevoEstado ? 'La tienda quedó en «Ya volvemos».' : 'La tienda está abierta de nuevo.')
    } catch (e) {
      console.error('Error guardando ajustes:', e)
      setError(mensajeError(e))
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) return <p className="admin-loading">Cargando ajustes…</p>

  return (
    <div className="admin-ajustes" style={{ maxWidth: 620 }}>
      {error && <div className="admin-error-box" role="alert">{error}</div>}

      <div
        style={{
          background: '#fff', border: '1px solid #e3edec', borderRadius: 14,
          padding: '22px 24px', boxShadow: '0 1px 3px rgba(0,0,0,.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ margin: '0 0 4px', font: '700 19px/1.2 Georgia, serif', color: '#0b8f8a' }}>
              Modo «Ya volvemos»
            </h2>
            <p style={{ margin: 0, color: '#58777a', fontSize: 14.5, maxWidth: 420 }}>
              Al encenderlo, la tienda muestra un cartel de «Ya volvemos» a los visitantes.
              Este panel (<strong>/admin</strong>) sigue funcionando para que puedas apagarlo cuando quieras.
            </p>
          </div>

          {/* Interruptor */}
          <button
            type="button"
            role="switch"
            aria-checked={mantenimiento}
            disabled={guardando}
            onClick={() => guardar(!mantenimiento)}
            title={mantenimiento ? 'Apagar: abrir la tienda' : 'Encender: cerrar la tienda'}
            style={{
              flex: 'none', width: 60, height: 34, borderRadius: 999, border: 'none',
              cursor: guardando ? 'wait' : 'pointer', position: 'relative',
              background: mantenimiento ? '#d92c7c' : '#c7d4d4', transition: 'background .2s',
              opacity: guardando ? 0.6 : 1,
            }}
          >
            <span
              style={{
                position: 'absolute', top: 3, left: mantenimiento ? 29 : 3,
                width: 28, height: 28, borderRadius: '50%', background: '#fff',
                transition: 'left .2s', boxShadow: '0 1px 2px rgba(0,0,0,.25)',
              }}
            />
          </button>
        </div>

        <p style={{ margin: '14px 0 0', fontWeight: 700, color: mantenimiento ? '#d92c7c' : '#0b8f8a' }}>
          {mantenimiento ? '● La tienda está CERRADA (mostrando «Ya volvemos»)' : '● La tienda está ABIERTA'}
        </p>

        <hr style={{ border: 0, borderTop: '1px solid #eef3f3', margin: '20px 0' }} />

        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#24464a' }}>
          Mensaje que verán los visitantes
        </label>
        <textarea
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          rows={3}
          style={{
            width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cfe0df',
            font: '15px/1.4 inherit', color: '#24464a', resize: 'vertical',
          }}
        />
        <button
          type="button"
          onClick={() => guardar(mantenimiento, mensaje)}
          disabled={guardando}
          style={{
            marginTop: 12, padding: '9px 18px', borderRadius: 10, border: 'none',
            background: '#0b8f8a', color: '#fff', fontWeight: 600, cursor: 'pointer',
            opacity: guardando ? 0.6 : 1,
          }}
        >
          {guardando ? 'Guardando…' : 'Guardar mensaje'}
        </button>
      </div>
    </div>
  )
}

export default Admin
