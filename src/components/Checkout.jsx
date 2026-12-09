
import { useState } from 'react'
import './Checkout.css'
import * as api from '../services/huenu-api.js'

function Checkout({ perfil = null, products = [], subtotal = 0, discount = 0, total = 0, promotionCode = null, onBack, onConfirm }) {
  // Si la clienta tiene cuenta, sus datos vienen listos (los puede cambiar).
  const [customer, setCustomer] = useState({
    name: perfil?.nombre || '',
    rut: perfil?.rut || '',
    email: perfil?.email || '',
    phone: perfil?.telefono || '',
  })

  const [delivery, setDelivery] = useState({
    method: 'bluexpress',
    address: '',
    number: '',
    depto: '',
    commune: perfil?.comuna || '',
    region: perfil?.region || 'Región Metropolitana',
  })

  const [paymentMethod, setPaymentMethod] = useState('webpay')

  const [aceptaDatos, setAceptaDatos] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const formatPrice = (price) =>
    `$${Math.round(price).toLocaleString('es-CL')}`

  const updateCustomer = (event) => {
    const { name, value } = event.target
    setCustomer((current) => ({ ...current, [name]: value }))
    setError('')
  }

  const updateDelivery = (event) => {
    const { name, value } = event.target
    setDelivery((current) => ({ ...current, [name]: value }))
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (sending) return

    if (!customer.name.trim() || !customer.email.trim() || !customer.phone.trim()) {
      setError('Completa todos tus datos personales.')
      return
    }

    if (!api.rutValido(customer.rut)) {
      setError('El RUT no es válido. Escríbelo con guion, por ejemplo 12.345.678-5.')
      return
    }

    if (
      delivery.method !== 'retiro' &&
      (!delivery.address.trim() || !delivery.number.trim() || !delivery.commune.trim())
    ) {
      setError('Completa tu calle, número y comuna de entrega.')
      return
    }

    if (!aceptaDatos) {
      setError('Debes aceptar el uso de tus datos para gestionar la compra.')
      return
    }

    // El servidor vuelve a revisar stock, precios y cupón al crear el pedido.
    setSending(true)
    setError('')
    try {
      await onConfirm?.({
        customer,
        delivery,
        products,
        subtotal,
        discount,
        total,
        promotionCode,
        paymentMethod,
        aceptaDatos,
      })
    } catch (err) {
      console.error('Error al crear pedido:', err)
      setError(err.message || 'No se pudo registrar tu pedido. Intenta de nuevo.')
      setSending(false)
    }
  }

  return (
    <main className="checkout-page">
      <button className="checkout-back" type="button" onClick={onBack}>
        ← Volver al carrito
      </button>

      <header className="checkout-heading">
        <span className="checkout-eyebrow">CASI LO TIENES</span>
        <h1>Finalizar compra</h1>
        <p>Completa tus datos para preparar tu pedido HuenuChile.</p>
      </header>

      <form className="checkout-layout" onSubmit={handleSubmit}>
        <div className="checkout-form">
          <section className="checkout-card">
            <span className="checkout-number">01</span>
            <div>
              <h2>Datos del comprador</h2>
              <p>¿Quién está realizando esta compra?</p>
            </div>

            <div className="checkout-fields">
              <label>
                Nombre completo
                <input
                  type="text"
                  name="name"
                  placeholder="Tu nombre y apellido"
                  value={customer.name}
                  onChange={updateCustomer}
                  required
                />
              </label>
              <label>
                RUT
                <input
                  type="text"
                  name="rut"
                  placeholder="12.345.678-9"
                  value={customer.rut}
                  onChange={updateCustomer}
                  required
                />
              </label>

              <label>
                Correo electrónico
                <input
                  type="email"
                  name="email"
                  placeholder="correo@ejemplo.com"
                  value={customer.email}
                  onChange={updateCustomer}
                  required
                />
              </label>

              <label>
                Teléfono
                <input
                  type="tel"
                  name="phone"
                  placeholder="+56 9 1234 5678"
                  value={customer.phone}
                  onChange={updateCustomer}
                  required
                />
              </label>
            </div>

            <p className="checkout-guest">
              Compra como invitada: no necesitas crear una cuenta.
            </p>
          </section>

          <section className="checkout-card">
            <span className="checkout-number">02</span>
            <div>
              <h2>Forma de entrega</h2>
              <p>Selecciona cómo quieres recibir tu pedido.</p>
            </div>

            <div className="checkout-shipping-options">
              <label className={delivery.method === 'bluexpress' ? 'selected' : ''}>
                <input
                  type="radio"
                  name="method"
                  value="bluexpress"
                  checked={delivery.method === 'bluexpress'}
                  onChange={updateDelivery}
                />
                <span>
                  <strong>Bluexpress</strong>
                  <small>Envío por pagar al courier</small>
                </span>
              </label>

              <label className={delivery.method === 'starken' ? 'selected' : ''}>
                <input
                  type="radio"
                  name="method"
                  value="starken"
                  checked={delivery.method === 'starken'}
                  onChange={updateDelivery}
                />
                <span>
                  <strong>Starken</strong>
                  <small>Envío por pagar al courier</small>
                </span>
              </label>

              <label className={delivery.method === 'retiro' ? 'selected' : ''}>
                <input
                  type="radio"
                  name="method"
                  value="retiro"
                  checked={delivery.method === 'retiro'}
                  onChange={updateDelivery}
                />
                <span>
                  <strong>Retiro coordinado</strong>
                  <small>Se coordina directamente con la tienda</small>
                </span>
              </label>
            </div>

            {delivery.method !== 'retiro' ? (
              <div className="checkout-fields">
                <label>
                  Calle
                  <input
                    type="text"
                    name="address"
                    placeholder="Nombre de la calle"
                    value={delivery.address}
                    onChange={updateDelivery}
                    required
                  />
                </label>

                <label>
                  Número
                  <input
                    type="text"
                    name="number"
                    placeholder="Número de domicilio"
                    value={delivery.number}
                    onChange={updateDelivery}
                    required
                  />
                </label>

                <label>
                  Departamento (opcional)
                  <input
                    type="text"
                    name="depto"
                    placeholder="Casa o departamento"
                    value={delivery.depto}
                    onChange={updateDelivery}
                  />
                </label>

                <label>
                  Comuna
                  <input
                    type="text"
                    name="commune"
                    placeholder="Tu comuna"
                    value={delivery.commune}
                    onChange={updateDelivery}
                    required
                  />
                </label>

                <label>
                  Región
                  <input
                    type="text"
                    name="region"
                    value={delivery.region}
                    onChange={updateDelivery}
                    required
                  />
                </label>
              </div>
            ) : (
              <p className="checkout-guest">
                El retiro se coordinará con la encargada de HuenuChile.
              </p>
            )}
          </section>
        </div>

        <section className="checkout-card">
          <span className="checkout-number">03</span>
          <div>
            <h2>Forma de pago</h2>
            <p>Selecciona cómo deseas pagar tu pedido.</p>
          </div>

          <div className="checkout-shipping-options">
            <label className={paymentMethod === 'webpay' ? 'selected' : ''}>
              <input
                type="radio"
                name="paymentMethod"
                value="webpay"
                checked={paymentMethod === 'webpay'}
                onChange={(event) => setPaymentMethod(event.target.value)}
              />
              <span>
                <strong>Webpay</strong>
                <small>Débito, crédito o prepago. Pagas al tiro y queda confirmado.</small>
              </span>
            </label>

            <label className={paymentMethod === 'transferencia' ? 'selected' : ''}>
              <input
                type="radio"
                name="paymentMethod"
                value="transferencia"
                checked={paymentMethod === 'transferencia'}
                onChange={(event) => setPaymentMethod(event.target.value)}
              />
              <span>
                <strong>Transferencia bancaria</strong>
                <small>Te mostramos los datos y tienes 24 horas para pagar.</small>
              </span>
            </label>
          </div>

          <div className="checkout-consent">
            <label>
              <input
                type="checkbox"
                checked={aceptaDatos}
                onChange={(event) => {
                  setAceptaDatos(event.target.checked)
                  setError('')
                }}
              />
              Acepto el uso de mis datos personales para gestionar mi compra.
            </label>
          </div>

        </section>

        <aside className="checkout-order">
          <span className="checkout-eyebrow">RESUMEN</span>
          <h2>Tu pedido</h2>


          {products.map((product) => (
            <div
              className="checkout-product"
              key={`${product.id}-${product.colorId || 'sin-color'}`}
            >
              <div className="checkout-product-image">
                {product.image ? (
                  <img src={product.image} alt={product.name} />
                ) : (
                  <span>Sin imagen</span>
                )}
              </div>

              <div className="checkout-product-info">
                <strong>{product.name}</strong>

                {product.selectedFabric && (
                  <small>Tela: {product.selectedFabric}</small>
                )}

                {product.selectedColor && (
                  <small>Color: {product.selectedColor}</small>
                )}

                <small>Cantidad: {product.quantity}</small>
              </div>

              <strong>
                {formatPrice(product.price * product.quantity)}
              </strong>
            </div>
          ))}


          <div className="checkout-total-row">
            <span>Subtotal</span>
            <strong>{formatPrice(subtotal)}</strong>
          </div>

          {discount > 0 && (
            <div className="checkout-total-row">
              <span>Descuento</span>
              <strong>-{formatPrice(discount)}</strong>
            </div>
          )}

          <div className="checkout-total-row">
            <span>Envío</span>
            <span>
              {delivery.method === 'retiro' ? 'Por coordinar' : 'Por pagar'}
            </span>
          </div>

          <div className="checkout-final-total">
            <span>Total de productos</span>
            <strong>{formatPrice(total)}</strong>
          </div>

          <p className="checkout-note">
            El despacho no está incluido en el total. Se paga por separado
            al courier, según el método de entrega seleccionado.
          </p>

          {error && <p className="checkout-error" role="alert">{error}</p>}

          <button className="checkout-confirm" type="submit" disabled={sending || products.length === 0}>
            {sending
              ? 'Procesando…'
              : paymentMethod === 'webpay'
                ? 'Ir a pagar con Webpay'
                : 'Confirmar pedido'}
          </button>
        </aside>
      </form>

      <footer className="checkout-footer">
        <img src="/logos/Búho Huenu Turquesa.png" alt="HuenuChile" />
        <p>Hecho con cariño en Chile.</p>
      </footer>
    </main>
  )
}

export default Checkout
