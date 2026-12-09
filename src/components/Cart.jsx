import { useState } from 'react'
import './Cart.css'
import * as api from '../services/huenu-api.js'


function Cart({ onBack, onContinue, products = [], initialData }) {
  const [coupon, setCoupon] = useState(initialData?.promotionCode || '')
  const [appliedPromotion, setAppliedPromotion] = useState(() =>
    initialData?.promotionCode && initialData?.promotionPercent
      ? { code: initialData.promotionCode, discountValue: initialData.promotionPercent }
      : null
  )
  const [message, setMessage] = useState('')
  const [validating, setValidating] = useState(false)

  const subtotal = products.reduce(
    (total, product) => total + product.price * product.quantity,
    0,
  )

  // Mismo cálculo que el servidor (porcentaje, redondeado)
  const discount = appliedPromotion
    ? Math.round(subtotal * (appliedPromotion.discountValue / 100))
    : 0

  const total = subtotal - discount

  // El carrito vive en api.carrito; App escucha los cambios y vuelve a pintar.
  const updateQuantity = (product, amount) => {
    const newQuantity = product.quantity + amount
    if (newQuantity < 1) return deleteFromCart(product) // "−" en 1 quita el producto
    if (amount > 0 && newQuantity > product.maxQuantity) {
      setMessage(
        product.maxQuantity === 1
          ? `De "${product.name}" queda solo 1 unidad.`
          : `De "${product.name}" quedan solo ${product.maxQuantity} unidades.`
      )
      return
    }
    setMessage('')
    api.carrito.cambiarCantidad(product.id, product.colorId ?? null, newQuantity)
  }

  const deleteFromCart = (product) => {
    api.carrito.quitar(product.id, product.colorId ?? null)
  }

  const applyCoupon = async () => {
    const code = coupon.trim().toUpperCase()

    if (!code) {
      setMessage('Ingresa un código de descuento.')
      return
    }

    try {
      setValidating(true)
      setMessage('Validando cupón...')

      const resultado = await api.validarCupon(code)

      setAppliedPromotion({ code: resultado.codigo, discountValue: resultado.porcentaje })
      setMessage(`¡Cupón aplicado! Tienes ${resultado.porcentaje}% de descuento.`)
    } catch (error) {
      setAppliedPromotion(null)
      setMessage(error.message || 'El cupón no es válido.')
    } finally {
      setValidating(false)
    }
  }

  const clearCoupon = () => {
    setAppliedPromotion(null)
    setCoupon('')
    setMessage('')
  }

  const hasStockProblem = products.some((p) => p.quantity > p.maxQuantity)

  const formatPrice = (price) =>
    `$${Math.round(price).toLocaleString('es-CL')}`

  return (
    <main className="cart-page">
      <button className="cart-back" onClick={onBack}>
        ← Seguir comprando
      </button>

      <div className="cart-heading">
        <span className="eyebrow">TU SELECCIÓN</span>
        <h1>Carrito de compra</h1>
        <p>
          {products.length} productos diferentes en tu carrito
        </p>
      </div>

      {products.length === 0 ? (
        <div className="cart-empty">
          <h2>Tu carrito está vacío</h2>
          <p>¡Descubre nuestros productos hechos a mano!</p>
          <button onClick={onBack}>Explorar productos</button>
        </div>
      ) : (
        <>
          <section className="cart-products">
            {products.map((product) => (
              <article className="cart-product" key={`${product.id}-${product.colorId || 'sin-color'}`}>
                <div className="cart-product-image">
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                    />
                  ) : (
                    <span>Sin imagen</span>
                  )}
                </div>

                <div className="cart-product-info">
                  <span className="cart-category">
                    {product.category}
                  </span>


                  <h3>{product.name}</h3>

                  {product.selectedFabric && (
                    <p className="cart-variant">
                      <strong>Tela:</strong> {product.selectedFabric}
                    </p>
                  )}

                  {product.selectedColor && (
                    <p className="cart-variant">
                      <strong>Color:</strong> {product.selectedColor}
                    </p>
                  )}

                  {product.quantity > product.maxQuantity ? (
                    <p className="coupon-error">
                      {product.maxQuantity > 0
                        ? `Solo quedan ${product.maxQuantity}. Baja la cantidad para continuar.`
                        : 'Se agotó. Quítalo del carrito para continuar.'}
                    </p>
                  ) : (
                    <p>Preparación a mano: 4 a 6 días hábiles.</p>
                  )}


                  <button
                    className="cart-remove"
                    onClick={() => deleteFromCart(product)}
                  >
                    🗑 Eliminar
                  </button>
                </div>

                <div className="cart-quantity">
                  <button
                    onClick={() => updateQuantity(product, -1)}
                    aria-label={product.quantity === 1 ? 'Quitar del carrito' : 'Disminuir cantidad'}
                    title={product.quantity === 1 ? 'Quitar del carrito' : 'Disminuir cantidad'}
                  >
                    −
                  </button>

                  <span>{product.quantity}</span>

                  <button
                    onClick={() => updateQuantity(product, 1)}
                    disabled={product.quantity >= product.maxQuantity}
                    aria-label="Aumentar cantidad"
                  >
                    +
                  </button>
                </div>

                <strong className="cart-product-price">
                  {formatPrice(product.price * product.quantity)}
                </strong>
              </article>
            ))}
          </section>

          <section className="cart-summary">
            <span className="eyebrow">RESUMEN</span>
            <h2>Tu pedido</h2>

            <div className="cart-summary-row">
              <span>Subtotal</span>
              <strong>{formatPrice(subtotal)}</strong>
            </div>

            <div className="cart-summary-row">
              <span>Envío</span>
              <span>Por pagar al courier</span>
            </div>

            <div className="cart-coupon">
              <strong>¿Tienes un código de descuento?</strong>

              <input
                type="text"
                placeholder="Ingresa tu cupón"
                value={coupon}
                onChange={(event) => setCoupon(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && applyCoupon()}
                disabled={Boolean(appliedPromotion)}
              />

              {appliedPromotion ? (
                <button onClick={clearCoupon}>Quitar</button>
              ) : (
                <button onClick={applyCoupon} disabled={validating}>Aplicar</button>
              )}
            </div>

            {message && (
              <p className={appliedPromotion ? 'coupon-success' : 'coupon-error'}>
                {message}
              </p>
            )}

            {appliedPromotion && (
              <div className="cart-summary-row">
                <span>Descuento ({appliedPromotion.code} · {appliedPromotion.discountValue}%)</span>

                <strong>-{formatPrice(discount)}</strong>
              </div>
            )}

            <div className="cart-total">
              <span>Total de productos</span>
              <strong>{formatPrice(total)}</strong>
            </div>

            <p className="cart-shipping-note">
              El envío (Bluexpress o Starken) se paga por separado
              al courier. El total mostrado no incluye el despacho.
            </p>

            <button
              className="cart-continue"
              disabled={hasStockProblem}
              onClick={() => {
                onContinue({
                  subtotal,
                  discount,
                  total,
                  promotionCode: appliedPromotion?.code || null,
                  promotionPercent: appliedPromotion?.discountValue || 0,
                })
              }}
            >
              Continuar con la compra
            </button>
          </section>
        </>
      )}

      <section className="cart-benefits">
        <div>
          <span>♧</span>
          <div>
            <strong>Envíos a domicilio</strong>
            <p>Bluexpress o Starken, por pagar</p>
          </div>
        </div>

        <div>
          <span>♡</span>
          <div>
            <strong>Compra como invitada</strong>
            <p>Sin necesidad de crear una cuenta</p>
          </div>
        </div>

        <div>
          <span>✉</span>
          <div>
            <strong>¿Necesitas ayuda?</strong>
            <p>Contáctanos por los canales de la tienda</p>
          </div>
        </div>
      </section>

      <footer className="main-footer">
        <div className="footer-brand">
          <img
            src="/logos/Búho Huenu Turquesa.png"
            alt="HuenuChile"
          />
          <p>Accesorios y cosas lindas hechas a mano en Chile.</p>
        </div>

        <div className="footer-column">
          <h3>Explora</h3>
          <a href="#tienda" onClick={onBack}>Tienda</a>
          <a href="#categorias" onClick={onBack}>Categorías</a>
          <a href="#nosotros" onClick={onBack}>Nosotras</a>
        </div>

        <div className="footer-column">
          <h3>Ayuda</h3>
          <a href="#como-comprar" onClick={onBack}>Cómo comprar</a>
          <a href="#preguntas" onClick={onBack}>Envíos y entregas</a>
          <a href="#preguntas" onClick={onBack}>Preguntas frecuentes</a>
        </div>

        <div className="footer-column">
          <h3>¿Tienes una idea especial?</h3>
          <p>Escríbenos y creemos algo juntas.</p>
          <a href="https://www.instagram.com/huenuchile/" target="_blank" rel="noreferrer">HABLEMOS →</a>
        </div>

        <div className="footer-bottom">
          © {new Date().getFullYear()} HuenuChile. Hecho con cariño en Chile.
        </div>
      </footer>
    </main>
  )
}

export default Cart