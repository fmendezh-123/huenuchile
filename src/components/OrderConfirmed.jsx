import './Checkout.css'

const formatPrice = (price) => `$${Math.round(Number(price) || 0).toLocaleString('es-CL')}`

function OrderConfirmed({ order, onBack }) {
  const numero = order.numero || order.id
  const t = order.datosTransferencia || {}
  const tieneDatos = Boolean(t.numeroCuenta)

  return (
    <main className="checkout-page">
      <header className="checkout-heading">
        <span className="checkout-eyebrow">¡GRACIAS POR TU COMPRA!</span>
        <h1>Pedido N° {numero}</h1>
        <p>
          Te enviamos el detalle a <strong>{order.email}</strong>. Revisa también
          la carpeta de spam.
        </p>
      </header>

      <div className="order-confirmed">
        <section className="checkout-card">
          <span className="checkout-number">01</span>
          <div>
            <h2>Paga por transferencia</h2>
            <p>
              Tienes <strong>24 horas</strong> para transferir. Si no, el pedido se
              anula y los productos vuelven a la tienda.
            </p>
          </div>

          {tieneDatos ? (
            <dl className="order-transfer">
              <dt>Banco</dt><dd>{t.banco}</dd>
              <dt>Tipo de cuenta</dt><dd>{t.tipoCuenta}</dd>
              <dt>N° de cuenta</dt><dd>{t.numeroCuenta}</dd>
              <dt>RUT</dt><dd>{t.rut}</dd>
              <dt>Titular</dt><dd>{t.titular}</dd>
              {t.email && (<><dt>Correo</dt><dd>{t.email}</dd></>)}
              <dt>Monto</dt><dd><strong>{formatPrice(order.total)}</strong></dd>
              <dt>Comentario</dt><dd>Pedido {numero}</dd>
            </dl>
          ) : (
            <p className="checkout-guest">
              Los datos para transferir te llegan en el correo de confirmación.
            </p>
          )}
        </section>

        <section className="checkout-card">
          <span className="checkout-number">02</span>
          <div>
            <h2>¿Qué sigue?</h2>
            <p>
              Cuando confirmemos tu pago, preparamos tu pedido a mano en
              <strong> 4 a 6 días hábiles</strong>.{' '}
              {order.metodoEntrega === 'retiro'
                ? 'Te escribiremos para coordinar el retiro.'
                : 'Luego lo enviamos por courier; el envío se paga al recibirlo.'}
            </p>
          </div>

          <div className="checkout-total-row">
            <span>Subtotal</span>
            <strong>{formatPrice(order.subtotal)}</strong>
          </div>
          {Number(order.descuento) > 0 && (
            <div className="checkout-total-row">
              <span>Descuento{order.cupon?.codigo ? ` (${order.cupon.codigo})` : ''}</span>
              <strong>-{formatPrice(order.descuento)}</strong>
            </div>
          )}
          <div className="checkout-final-total">
            <span>Total a pagar</span>
            <strong>{formatPrice(order.total)}</strong>
          </div>
        </section>
      </div>

      <div className="order-confirmed-actions">
        <button className="checkout-confirm" type="button" onClick={onBack}>
          Volver a la tienda
        </button>
      </div>

      <footer className="checkout-footer">
        <img src="/logos/Búho Huenu Turquesa.png" alt="HuenuChile" />
        <p>Hecho con cariño en Chile.</p>
      </footer>
    </main>
  )
}

export default OrderConfirmed
