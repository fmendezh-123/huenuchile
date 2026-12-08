import { useState } from 'react'
import './Cart.css'
import * as api from '../services/huenu-api.js'


function Cart({ onBack, onContinue, initialData, onCartChange }) {
  const [products, setProducts] = useState(() =>
    Array.isArray(initialData?.products)
      ? initialData.products
      : []
  )
  const [coupon, setCoupon] = useState(
    initialData?.promotionCode || ''
  )
  const [discountApplied, setDiscountApplied] = useState(
    initialData?.discount > 0
  )
  const [message, setMessage] = useState('')
  const savedPromotions = JSON.parse(
    localStorage.getItem('huenu_promotions') || '[]'
  )
  const [appliedPromotion, setAppliedPromotion] = useState(() =>
    savedPromotions.find(
      item => item.code.toUpperCase() === initialData?.promotionCode?.toUpperCase()
    ) || null
  )

  const subtotal = products.reduce(
    (total, product) => total + product.price * product.quantity,
    0,
  )

  const discount = appliedPromotion
    ? appliedPromotion.discountType === 'percentage'
      ? subtotal * (appliedPromotion.discountValue / 100)
      : Math.min(appliedPromotion.discountValue, subtotal)
    : 0

  const total = subtotal - discount



  const updateQuantity = (productToUpdate, amount) => {
    setProducts((current) => {
      const currentProduct = current.find(
        (product) =>
          product.id === productToUpdate.id &&
          product.selectedFabric === productToUpdate.selectedFabric &&
          product.selectedColor === productToUpdate.selectedColor
      )

      if (!currentProduct) return current

      const newQuantity = currentProduct.quantity + amount

      if (newQuantity < 1) return current

      const updatedProducts = current
        .map((product) =>
          product.id === productToUpdate.id &&
            product.selectedFabric === productToUpdate.selectedFabric &&
            product.selectedColor === productToUpdate.selectedColor
            ? { ...product, quantity: newQuantity }
            : product
        )
        .filter((product) => product.quantity > 0)

      setMessage('')
      onCartChange(updatedProducts)

      return updatedProducts
    })
  }



  const removeProduct = (productToRemove) => {
    setProducts((current) => {
      const updatedProducts = current.filter(
        (product) =>
          !(
            product.id === productToRemove.id &&
            product.selectedFabric === productToRemove.selectedFabric &&
            product.selectedColor === productToRemove.selectedColor
          )
      )

      onCartChange(updatedProducts)

      return updatedProducts
    })
  }


  const applyCoupon = async () => {
  const code = coupon.trim().toUpperCase()

  if (!code) {
    setMessage('Ingresa un código de descuento.')
    return
  }

  try {
    setMessage('Validando cupón...')

    const resultado = await api.validarCupon(code)

    const promotion = {
      code: resultado.codigo,
      discountType: 'percentage',
      discountValue: resultado.porcentaje,
      active: true
    }

    setAppliedPromotion(promotion)
    setDiscountApplied(true)

    setMessage(
      `¡Cupón aplicado! Tienes ${resultado.porcentaje}% de descuento.`
    )

  } catch (error) {
    setAppliedPromotion(null)
    setDiscountApplied(false)

    setMessage(error.message || 'El cupón no es válido.')
  }
}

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
              <article className="cart-product" key={`${product.id}-${product.selectedFabric || 'sin-tela'}-${product.selectedColor || 'sin-color'}`}>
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

                  <p>Preparación y despacho sujetos a confirmación.</p>


                  <button
                    className="cart-remove"
                    onClick={() => removeProduct(product)}
                  >
                    Eliminar
                  </button>
                </div>

                <div className="cart-quantity">
                  <button
                    onClick={() => updateQuantity(product, -1)}
                    aria-label="Disminuir cantidad"
                  >
                    −
                  </button>

                  <span>{product.quantity}</span>

                  <button
                    onClick={() => updateQuantity(product, 1)}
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
              <span>Bluexpress por pagar</span>
            </div>

            <div className="cart-coupon">
              <strong>¿Tienes un código de descuento?</strong>

              <input
                type="text"
                placeholder="Ingresa tu cupón"
                value={coupon}
                onChange={(event) => setCoupon(event.target.value)}
              />

              <button onClick={applyCoupon}>Aplicar</button>
            </div>

            {message && (
              <p className={discountApplied ? 'coupon-success' : 'coupon-error'}>
                {message}
              </p>
            )}

            {appliedPromotion && (
              <div className="cart-summary-row">
                <span>
                  Descuento (
                  {appliedPromotion.discountType === 'percentage'
                    ? `${appliedPromotion.discountValue}%`
                    : `$${appliedPromotion.discountValue.toLocaleString('es-CL')}`}
                  )
                </span>

                <strong>-{formatPrice(discount)}</strong>
              </div>
            )}

            <div className="cart-total">
              <span>Total de productos</span>
              <strong>{formatPrice(total)}</strong>
            </div>

            <p className="cart-shipping-note">
              El costo del envío por Bluexpress se paga por separado
              al courier. El total mostrado no incluye el despacho.
            </p>

            <button
              className="cart-continue"
              onClick={() => {
                onContinue({
                  products,
                  subtotal,
                  discount,
                  total,
                  promotionCode: appliedPromotion?.code || null,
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
            <p>Bluexpress por pagar</p>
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
          <a href="#" onClick={onBack}>Tienda</a>
          <a href="#" onClick={onBack}>Categorías</a>
          <a href="#" onClick={onBack}>Nosotras</a>
        </div>

        <div className="footer-column">
          <h3>Ayuda</h3>
          <a href="#" onClick={onBack}>Cómo comprar</a>
          <a href="#">Envíos y entregas</a>
          <a href="#">Cuidados</a>
          <a href="#">Preguntas frecuentes</a>
        </div>

        <div className="footer-column">
          <h3>¿Tienes una idea especial?</h3>
          <p>Escríbenos y creemos algo juntas.</p>
          <a href="#">HABLEMOS →</a>
        </div>

        <div className="footer-bottom">
          © 2025 HuenuChile. Hecho con cariño en Chile.
        </div>
      </footer>
    </main>
  )
}

export default Cart