import { useState } from 'react'
import './Cuenta.css'
import * as api from '../services/huenu-api.js'

const REGIONES = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso',
  'Región Metropolitana', "O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía',
  'Los Ríos', 'Los Lagos', 'Aysén', 'Magallanes',
]

const VACIO = {
  nombre: '', rut: '', email: '', telefono: '', comuna: '', region: 'Región Metropolitana',
  codigoPostal: '', password: '', password2: '',
}

// Ventana "Mi cuenta": ingresar, crear cuenta (registro opcional) y ver los datos guardados.
function Cuenta({ usuario, perfil, onClose }) {
  const [modo, setModo] = useState('ingresar') // ingresar | registro | recuperar
  const [form, setForm] = useState(VACIO)
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const cambiar = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))
    setMensaje('')
  }

  const ejecutar = async (accion) => {
    setOcupado(true)
    setMensaje('')
    try {
      await accion()
    } catch (err) {
      setMensaje(api.mensajeCuenta(err))
    } finally {
      setOcupado(false)
    }
  }

  const ingresar = (e) => {
    e.preventDefault()
    ejecutar(async () => {
      await api.iniciarSesion(form.email.trim(), form.password)
      onClose()
    })
  }

  const registrarse = (e) => {
    e.preventDefault()
    if (!api.rutValido(form.rut)) return setMensaje('El RUT no es válido. Ej: 12.345.678-5')
    if (form.password.length < 6) return setMensaje('La contraseña debe tener al menos 6 caracteres.')
    if (form.password !== form.password2) return setMensaje('Las contraseñas no coinciden.')
    ejecutar(async () => {
      await api.registrar({ ...form, password2: undefined })
      onClose()
    })
  }

  const recuperar = (e) => {
    e.preventDefault()
    ejecutar(async () => {
      await api.recuperarContrasena(form.email.trim())
      setMensaje('Te enviamos un correo para crear una contraseña nueva.')
    })
  }

  const salir = () => ejecutar(async () => {
    await api.cerrarSesion()
    onClose()
  })

  return (
    <div className="cuenta-fondo" onClick={onClose}>
      <div className="cuenta-ventana" role="dialog" aria-modal="true" aria-label="Mi cuenta" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="cuenta-cerrar" onClick={onClose} aria-label="Cerrar">×</button>

        {usuario ? (
          <>
            <span className="cuenta-eyebrow">MI CUENTA</span>
            <h2>Hola, {perfil?.nombre || usuario.displayName || 'clienta'} 💕</h2>
            <dl className="cuenta-datos">
              <dt>Correo</dt><dd>{usuario.email}</dd>
              {perfil?.rut && <><dt>RUT</dt><dd>{perfil.rut}</dd></>}
              {perfil?.telefono && <><dt>Teléfono</dt><dd>{perfil.telefono}</dd></>}
              {perfil?.comuna && <><dt>Comuna</dt><dd>{perfil.comuna}{perfil.region ? `, ${perfil.region}` : ''}</dd></>}
            </dl>
            <p className="cuenta-nota">Tus datos se completan solos al momento de comprar.</p>
            <button type="button" className="cuenta-boton secundario" onClick={salir} disabled={ocupado}>
              Cerrar sesión
            </button>
          </>
        ) : modo === 'registro' ? (
          <form onSubmit={registrarse}>
            <span className="cuenta-eyebrow">CREAR CUENTA</span>
            <h2>Regístrate</h2>
            <p className="cuenta-nota">Es opcional: también puedes comprar como invitada.</p>
            <div className="cuenta-grid">
              <label className="ancho">Nombre y apellido
                <input name="nombre" value={form.nombre} onChange={cambiar} required autoComplete="name" />
              </label>
              <label>RUT
                <input name="rut" value={form.rut} onChange={cambiar} required placeholder="12.345.678-5" />
              </label>
              <label>Teléfono
                <input name="telefono" type="tel" value={form.telefono} onChange={cambiar} required placeholder="+56 9 1234 5678" autoComplete="tel" />
              </label>
              <label className="ancho">Correo
                <input name="email" type="email" value={form.email} onChange={cambiar} required autoComplete="email" />
              </label>
              <label>Comuna
                <input name="comuna" value={form.comuna} onChange={cambiar} required />
              </label>
              <label>Región
                <select name="region" value={form.region} onChange={cambiar} required>
                  {REGIONES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </label>
              <label>Código postal <small>(opcional)</small>
                <input name="codigoPostal" value={form.codigoPostal} onChange={cambiar} inputMode="numeric" />
              </label>
              <span />
              <label>Contraseña
                <input name="password" type="password" value={form.password} onChange={cambiar} required minLength={6} autoComplete="new-password" />
              </label>
              <label>Repite la contraseña
                <input name="password2" type="password" value={form.password2} onChange={cambiar} required minLength={6} autoComplete="new-password" />
              </label>
            </div>
            {mensaje && <p className="cuenta-mensaje">{mensaje}</p>}
            <button type="submit" className="cuenta-boton" disabled={ocupado}>{ocupado ? 'Creando…' : 'Crear cuenta'}</button>
            <p className="cuenta-cambio">¿Ya tienes cuenta? <button type="button" onClick={() => setModo('ingresar')}>Inicia sesión</button></p>
          </form>
        ) : modo === 'recuperar' ? (
          <form onSubmit={recuperar}>
            <span className="cuenta-eyebrow">CONTRASEÑA</span>
            <h2>¿Olvidaste tu contraseña?</h2>
            <label>Correo de tu cuenta
              <input name="email" type="email" value={form.email} onChange={cambiar} required autoComplete="email" />
            </label>
            {mensaje && <p className="cuenta-mensaje">{mensaje}</p>}
            <button type="submit" className="cuenta-boton" disabled={ocupado}>Enviar correo</button>
            <p className="cuenta-cambio"><button type="button" onClick={() => setModo('ingresar')}>Volver</button></p>
          </form>
        ) : (
          <form onSubmit={ingresar}>
            <span className="cuenta-eyebrow">MI CUENTA</span>
            <h2>Inicia sesión</h2>
            <label>Correo
              <input name="email" type="email" value={form.email} onChange={cambiar} required autoComplete="email" />
            </label>
            <label>Contraseña
              <input name="password" type="password" value={form.password} onChange={cambiar} required autoComplete="current-password" />
            </label>
            {mensaje && <p className="cuenta-mensaje">{mensaje}</p>}
            <button type="submit" className="cuenta-boton" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
            <p className="cuenta-cambio">
              <button type="button" onClick={() => setModo('recuperar')}>Olvidé mi contraseña</button>
            </p>
            <p className="cuenta-cambio">¿No tienes cuenta? <button type="button" onClick={() => setModo('registro')}>Regístrate</button></p>
          </form>
        )}
      </div>
    </div>
  )
}

export default Cuenta
