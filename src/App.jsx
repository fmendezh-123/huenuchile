import { useState, useEffect } from 'react'
import './App.css'
import Cart from './components/Cart'
import Checkout from './components/Checkout'
import OrderConfirmed from './components/OrderConfirmed'
import Cuenta from './components/Cuenta'
import * as api from './services/huenu-api'

const INSTAGRAM = 'https://www.instagram.com/huenuchile/'
const MAX_SIN_STOCK = 10 // productos que aún no tienen stock cargado
const getProductImages = (product) => {
  const variantImages =
    product.fabrics?.flatMap((fabric) =>
      fabric.colors?.flatMap((color) =>
        color.images || []
      ) || []
    ) || []

  const allImages = variantImages.length > 0
    ? variantImages
    : [...(product.images || []), product.image]

  return [...new Set(allImages.filter(Boolean))]
}

function App() {
  const slides = [
    {
      label: 'NUEVA COLECCIÓN',
      title: 'Tu turno, pero',
      highlight: 'con estilo',
      description:
        'Gorros clínicos cómodos, respirables y llenos de color. Diseñados y confeccionados a mano.',
      button: 'Ver gorros clínicos',
      category: 'Gorros clínicos',
      image: '/carrusel/04-gorro-naranjo.jpeg',
    },
    {
      label: 'PIEZAS ÚNICAS',
      title: 'Pequeños detalles',
      highlight: 'que enamoran',
      description:
        'Accesorios hechos a mano, cada uno con su propio encanto.',
      button: 'Ver lazos',
      category: 'Lazos',
      image: '/carrusel/05-lazo-leopardo.jpeg',
    },
    {
      label: 'HECHO A MANO',
      title: 'Detalles únicos',
      highlight: 'para ti',
      description:
        'Creaciones artesanales hechas con dedicación y cariño.',
      button: 'Explorar tienda',
      category: 'Todos',
      image: '/carrusel/03-lazo-rojo.jpeg',
    },
    {
      label: 'CON MUCHO CARIÑO',
      title: 'Colores que',
      highlight: 'alegran tu día',
      description:
        'Descubre accesorios y diseños especiales hechos a mano en Chile.',
      button: 'Ver scrunchies',
      category: 'Scrunchies',
      image: '/carrusel/02-scrunchie-rosa.jpeg',
    },
    {
      label: 'HUENUCHILE',
      title: 'Un detalle',
      highlight: 'especial',
      description:
        'Encuentra ese accesorio que estabas buscando.',
      button: 'Ver colección',
      category: 'Todos',
      image: '/carrusel/01-lazo-hello-kitty.jpeg',
    },
  ]

  const [activeSlide, setActiveSlide] = useState(0)
  const [productCarouselIndexes, setProductCarouselIndexes] = useState({})
  const [selectedCategory, setSelectedCategory] = useState('Todos')
  const [searchText, setSearchText] = useState('')
  const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const abrirBuscador = () => {
    setSelectedCategory('Todos')
    document.getElementById('tienda')?.scrollIntoView({ behavior: 'smooth' })
    setTimeout(() => document.getElementById('buscar-productos')?.focus(), 400)
  }
  const [showCart, setShowCart] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [openFaq, setOpenFaq] = useState(0)
  const [checkoutData, setCheckoutData] = useState(null)
  const [storeProducts, setStoreProducts] = useState([])
  const [storeCategories, setStoreCategories] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [cartItems, setCartItems] = useState(() => api.carrito.obtener())
  const [confirmedOrder, setConfirmedOrder] = useState(null)
  const [usuario, setUsuario] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [showCuenta, setShowCuenta] = useState(false)
  // Modo "Ya volvemos": null = aún cargando, true/false = estado real.
  const [mantenimiento, setMantenimiento] = useState(null)
  const [mensajeMantenimiento, setMensajeMantenimiento] = useState('')

  useEffect(() => {
    api.obtenerConfiguracion()
      .then((c) => {
        setMantenimiento(!!c.mantenimiento)
        setMensajeMantenimiento(c.mensajeMantenimiento || '')
      })
      .catch(() => setMantenimiento(false))
  }, [])

  useEffect(() => {
    const cargarProductos = async () => {
      try {
        const [productosFirebase, categoriasFirebase] = await Promise.all([
          api.obtenerProductos(),
          api.obtenerCategorias()
        ])

        const productosAdaptados = productosFirebase.map((producto) => {
          const categoria = categoriasFirebase.find(
            (cat) => cat.id === producto.categoriaId
          )

          const imagenes = producto.imagenes || []

          return {
            ...producto,
            name: producto.nombre,
            price: producto.precio,
            description: producto.descripcion || '',
            category: categoria?.nombre || 'Otros',
            image: imagenes[0] || '',
            images: imagenes,
            fabrics: producto.controlaStock
              ? [{
                id: 'general',
                name: producto.tela || 'General',
                colors: (producto.colores || []).map((color) => ({
                  ...color,
                  name: color.nombre,
                  images: imagenes
                }))
              }]
              : []
          }
        })

        setStoreProducts(productosAdaptados)
        setStoreCategories(categoriasFirebase)
      } catch (error) {
        console.error('Error cargando productos de Firebase:', error)
        alert('No se pudieron cargar los productos. Revisa tu conexión.')
      } finally {
        setLoadingProducts(false)
      }
    }

    cargarProductos()
  }, [])

  // Sesión de la clienta (registro opcional): su ficha completa el checkout.
  useEffect(() => api.alCambiarSesion(async (u) => {
    setUsuario(u)
    setPerfil(u ? await api.obtenerMiPerfil().catch(() => null) : null)
  }), [])

  // El carrito vive en api.carrito (navegador): la pantalla siempre lo refleja.
  useEffect(() => api.carrito.alCambiar(setCartItems), [])

  // Al volver de Webpay con el pago aprobado, el carrito ya se vació en pago-resultado.html.
  useEffect(() => {
    const alVolver = () => setCartItems(api.carrito.obtener())
    window.addEventListener('focus', alVolver)
    return () => window.removeEventListener('focus', alVolver)
  }, [])

  // Si un producto se ocultó o cambió de precio, el carrito se pone al día.
  useEffect(() => {
    if (!storeProducts.length) return
    api.carrito.obtener().forEach((item) => {
      const existe = storeProducts.some((p) => p.id === item.productoId)
      if (!existe) api.carrito.quitar(item.productoId, item.color)
    })
  }, [storeProducts])

  const stockDisponible = (productoId, colorId) => {
    const producto = storeProducts.find((p) => p.id === productoId)
    if (!producto?.controlaStock) return MAX_SIN_STOCK
    const color = producto.colores?.find((c) => c.id === colorId)
    return Math.max(0, Number(color?.stock || 0))
  }

  const cartProducts = cartItems.map((item) => {
    const producto = storeProducts.find((p) => p.id === item.productoId)
    const color = producto?.colores?.find((c) => c.id === item.color)
    return {
      id: item.productoId,
      colorId: item.color ?? null,
      name: producto?.nombre || item.nombre,
      price: producto?.precio ?? item.precio,
      image: item.imagen || producto?.imagenes?.[0] || '',
      category: producto?.category || '',
      quantity: item.cantidad,
      maxQuantity: stockDisponible(item.productoId, item.color ?? null),
      selectedColor: color?.nombre || null,
      selectedFabric: producto?.tela || null,
    }
  })

  const cartCount = cartItems.reduce((total, item) => total + item.cantidad, 0)

  const shopCategories = [
    'Todos',
    ...storeCategories
      .map((categoria) => categoria.nombre)
      .filter((nombre) => storeProducts.some((p) => p.category === nombre)),
  ]

  const goToCategory = (category) => {
    setSelectedCategory(shopCategories.includes(category) ? category : 'Todos')
    document.getElementById('tienda')?.scrollIntoView({ behavior: 'smooth' })
  }

  const [selectedProduct, setSelectedProduct] = useState(null)
  const [selectedFabric, setSelectedFabric] = useState(null)
  const [selectedColor, setSelectedColor] = useState(null)
  const [selectedImage, setSelectedImage] = useState('')
  const [selectedQuantity, setSelectedQuantity] = useState(1)
  useEffect(() => {
    if (!selectedProduct) return
    const cerrarConEsc = (event) => event.key === 'Escape' && setSelectedProduct(null)
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', cerrarConEsc)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', cerrarConEsc)
    }
  }, [selectedProduct])

  const handleOpenProduct = (product) => {
    const firstFabric = product.fabrics?.[0] || null
    const firstColor =
      firstFabric?.colors?.find((color) => Number(color.stock) > 0) ||
      firstFabric?.colors?.[0] ||
      null

    const images =
      firstColor?.images?.length > 0
        ? firstColor.images
        : product.images?.length > 0
          ? product.images
          : [product.image].filter(Boolean)

    setSelectedProduct(product)
    setSelectedFabric(firstFabric)
    setSelectedColor(firstColor)
    setSelectedImage(images[0] || '')
    setSelectedQuantity(1)
  }
  const handleSelectFabric = (fabric) => {
    const firstColor = fabric.colors?.[0] || null

    const images =
      firstColor?.images?.length > 0
        ? firstColor.images
        : selectedProduct.images?.length > 0
          ? selectedProduct.images
          : [selectedProduct.image].filter(Boolean)

    setSelectedFabric(fabric)
    setSelectedColor(firstColor)
    setSelectedImage(images[0] || '')
    setSelectedQuantity(1)
  }

  const handleSelectColor = (color) => {
    setSelectedColor(color)
    setSelectedQuantity(1)

    const images =
      color.images?.length > 0
        ? color.images
        : selectedProduct.images?.length > 0
          ? selectedProduct.images
          : [selectedProduct.image].filter(Boolean)

    setSelectedImage(images[0] || '')
  }

  // Cuántas unidades más se pueden agregar del producto/color elegido
  const selectedMax = (() => {
    if (!selectedProduct) return 0
    const colorId = selectedProduct.controlaStock ? selectedColor?.id ?? null : null
    const enCarrito =
      cartItems.find(
        (i) => i.productoId === selectedProduct.id && (i.color ?? null) === colorId
      )?.cantidad || 0
    return Math.max(0, stockDisponible(selectedProduct.id, colorId) - enCarrito)
  })()

  const handleAddToCart = async (product) => {
    try {
      const productoFirebase = await api.obtenerProducto(product.id)

      if (!productoFirebase) {
        throw new Error('Este producto ya no está disponible.')
      }

      const colorId = productoFirebase.controlaStock ? selectedColor?.id ?? null : null
      const color = productoFirebase.colores?.find((c) => c.id === colorId)

      if (productoFirebase.controlaStock && !color) {
        throw new Error('Elige un color.')
      }

      const enCarrito =
        api.carrito
          .obtener()
          .find((i) => i.productoId === product.id && (i.color ?? null) === colorId)
          ?.cantidad || 0
      const maximo = productoFirebase.controlaStock ? Number(color.stock || 0) : MAX_SIN_STOCK

      if (enCarrito + selectedQuantity > maximo) {
        throw new Error(
          maximo - enCarrito > 0
            ? `Solo puedes agregar ${maximo - enCarrito} más de este producto.`
            : 'Ya tienes en el carrito todas las unidades disponibles.'
        )
      }

      api.carrito.agregar(productoFirebase, colorId, selectedQuantity)
      setSelectedProduct(null)
      setShowCart(true)
      window.scrollTo(0, 0)
    } catch (error) {
      console.error('Error agregando producto:', error)
      alert(error.message || 'No se pudo agregar el producto al carrito.')
    }
  }

  const nextSlide = () => {
    setActiveSlide((current) => (current + 1) % slides.length)
  }

  const previousSlide = () => {
    setActiveSlide((current) => (current - 1 + slides.length) % slides.length)
  }
  // Modo "Ya volvemos": se enciende/apaga desde el panel (/admin → Configuración).
  // Mientras se lee el estado no mostramos la tienda, para no "parpadear" si está cerrada.
  if (mantenimiento === null) {
    return <div style={{ minHeight: '100vh', background: '#f3f8f7' }} />
  }
  if (mantenimiento) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center',
        padding: '32px 24px', background: 'linear-gradient(160deg,#eaf6f5 0%,#fdeef5 100%)',
        color: '#24464a', fontFamily: '-apple-system,"Avenir Next",Helvetica,sans-serif',
      }}>
        <div style={{ fontWeight: 800, fontSize: 30, letterSpacing: '.5px', marginBottom: 22 }}>
          <span style={{ color: '#0b8f8a' }}>huenu</span><span style={{ color: '#d92c7c' }}>chile</span>
        </div>
        <h1 style={{ font: '700 34px/1.15 Georgia,serif', color: '#0b8f8a', margin: '0 0 14px' }}>
          Ya volvemos
        </h1>
        <p style={{ fontSize: 18, maxWidth: 440, margin: '0 0 28px', lineHeight: 1.5 }}>
          {mensajeMantenimiento ||
            'Estamos tomándonos un descanso. ¡Volvemos muy pronto con más diseños hechos a mano!'}
        </p>
        <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer"
          style={{
            display: 'inline-block', padding: '11px 22px', borderRadius: 999,
            background: '#d92c7c', color: '#fff', textDecoration: 'none', fontWeight: 600,
          }}>
          Síguenos en Instagram @huenuchile
        </a>
      </div>
    )
  }

  if (confirmedOrder) {
    return (
      <OrderConfirmed
        order={confirmedOrder}
        onBack={() => {
          setConfirmedOrder(null)
          window.scrollTo(0, 0)
        }}
      />
    )
  }

  if (showCheckout) {
    return (
      <Checkout
        perfil={perfil}
        products={cartProducts}
        subtotal={checkoutData?.subtotal || 0}
        discount={checkoutData?.discount || 0}
        total={checkoutData?.total || 0}
        promotionCode={checkoutData?.promotionCode || null}
        onBack={() => {
          setShowCheckout(false)
          setShowCart(true)
        }}
        onConfirm={async (order) => {
          // El servidor revisa stock, cupón y precios, reserva el stock y manda los correos.
          const pedido = await api.crearPedido({
            metodoPago: order.paymentMethod,
            metodoEntrega: order.delivery.method,
            aceptaDatos: order.aceptaDatos,
            cupon: order.promotionCode || '',
            cliente: {
              nombre: order.customer.name.trim(),
              rut: order.customer.rut.trim(),
              email: order.customer.email.trim(),
              telefono: order.customer.phone.trim(),
              direccion: {
                calle: order.delivery.address.trim(),
                numero: order.delivery.number.trim(),
                depto: order.delivery.depto.trim(),
                comuna: order.delivery.commune.trim(),
                region: order.delivery.region.trim(),
              }
            }
          })

          if (order.paymentMethod === 'webpay') {
            // Se va a Webpay y vuelve a /pago-resultado.html
            await api.pagarConWebpay(pedido.id)
            return
          }

          let datosTransferencia = {}
          try {
            datosTransferencia = (await api.obtenerConfiguracion()).datosTransferencia || {}
          } catch {
            // Si no se pudieran leer, igual llegan por correo.
          }

          setCheckoutData(null)
          setShowCheckout(false)
          setConfirmedOrder({
            ...pedido,
            email: order.customer.email.trim(),
            metodoEntrega: order.delivery.method,
            datosTransferencia,
          })
          window.scrollTo(0, 0)
        }}
      />
    )
  }

  if (showCart) {
    return (
      <Cart
        products={cartProducts}
        initialData={checkoutData}
        onBack={() => setShowCart(false)}
        onContinue={(data) => {
          setCheckoutData(data)
          setShowCart(false)
          setShowCheckout(true)
          window.scrollTo(0, 0)
        }}
      />
    )
  }
  return (
    <>
      {/* Barra superior */}
      <div className="announcement-bar">
        <span>ENVÍOS A TODO CHILE</span>
        <span>✧ PRODUCTOS HECHOS A MANO CON AMOR</span>
        <span>DISEÑOS ÚNICOS HECHOS A MANO</span>
      </div>

      {/* Encabezado y navegación */}
      <header className="main-header">
        <a href="#inicio" className="brand">
          <img
            src="/logos/Búho Huenu Turquesa.png"
            alt="Logo HuenuChile"
          />
          <span>huenu<span>chile</span></span>
        </a>

        <nav className="main-nav">
          <a href="#inicio">Inicio</a>
          <a href="#tienda">Tienda</a>
          <a href="#categorias">Categorías</a>
          <a href="#como-comprar">¿Cómo comprar?</a>
          <a href="#nosotros">Sobre HuenuChile</a>
        </nav>

        <div className="header-actions">
          <button type="button" aria-label="Buscar productos" onClick={abrirBuscador}>⌕</button>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer">◎ <span>Síguenos</span></a>
          <button type="button" className="account-button" onClick={() => setShowCuenta(true)} aria-label="Mi cuenta">
            ♙ <span>{usuario ? (perfil?.nombre || usuario.displayName || 'Mi cuenta').split(' ')[0] : 'Ingresar'}</span>
          </button>
          <button
            type="button"
            className="cart-icon"
            onClick={() => setShowCart(true)}
            aria-label="Abrir carrito"
          >
            ♧ <span>{cartCount}</span>
          </button>
        </div>
      </header>

      {/* Página principal */}
      <main>

        <section className="carousel-hero" id="inicio">
          <div className="carousel-content">
            <img
              className="carousel-owl"
              src="/logos/Búho Huenu Turquesa.png"
              alt="Búho HuenuChile"
            />

            <span className="eyebrow">
              ✧ {slides[activeSlide].label}
            </span>

            <h1>
              {slides[activeSlide].title}
              <br />
              <span>{slides[activeSlide].highlight}</span>
            </h1>

            <p>{slides[activeSlide].description}</p>

            <a
              href="#tienda"
              className="carousel-button"
              onClick={(event) => {
                event.preventDefault()
                goToCategory(slides[activeSlide].category)
              }}
            >
              {slides[activeSlide].button}
              <span>→</span>
            </a>

            <div className="carousel-controls">
              <button
                type="button"
                onClick={previousSlide}
                aria-label="Diapositiva anterior"
              >
                ‹
              </button>

              <div className="carousel-dots">
                {slides.map((slide, index) => (
                  <button
                    key={index}
                    type="button"
                    className={activeSlide === index ? 'active' : ''}
                    onClick={() => setActiveSlide(index)}
                    aria-label={`Ir a diapositiva ${index + 1}`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={nextSlide}
                aria-label="Diapositiva siguiente"
              >
                ›
              </button>
            </div>
          </div>

          <div className="carousel-image">
            <div
              className="carousel-image-placeholder"
              style={{
                '--carousel-bg': `url("${slides[activeSlide].image}")`
              }}
            >
              <img
                src={slides[activeSlide].image}
                alt={slides[activeSlide].label}
              />
            </div>

            <div className="handmade-stamp">
              ✧
              <span>Hecho a mano</span>
            </div>
          </div>

        </section>


        <section className="shop-section" id="tienda">
          <div className="shop-heading">
            <span className="eyebrow">HECHO A MANO PARA TI</span>
            <h2>Encuentra algo especial</h2>
            <p>
              Descubre accesorios y creaciones únicas hechas con cariño.
            </p>
          </div>


          <div className="category-filters">
            {shopCategories.map(
              (category) => (
                <button
                  key={category}
                  type="button"
                  className={selectedCategory === category ? 'active' : ''}
                  onClick={() => setSelectedCategory(category)}
                >
                  {category}
                </button>
              ),
            )}
          </div>

          <div className="shop-search">
            <input
              id="buscar-productos"
              type="search"
              placeholder="Buscar por nombre, tela o categoría…"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              aria-label="Buscar productos"
            />
          </div>

          {loadingProducts && (
            <p className="shop-status">Cargando productos…</p>
          )}

          {!loadingProducts && searchText.trim() &&
            !storeProducts.some((product) =>
              sinTildes(`${product.name} ${product.tela} ${product.category}`).includes(sinTildes(searchText.trim()))) && (
            <p className="shop-status">No encontramos productos para “{searchText.trim()}”.</p>
          )}

          <div className="product-grid">
            {storeProducts
              .filter(
                (product) =>
                  (selectedCategory === 'Todos' ||
                    product.category === selectedCategory) &&
                  sinTildes(`${product.name} ${product.tela} ${product.category}`)
                    .includes(sinTildes(searchText.trim())),
              )
              .map((product) => (
                <article className="product-card" key={product.id}>
                  {(() => {
                    const images = getProductImages(product)

                    return (
                      <div className="product-card-gallery">
                        {images.length > 0 ? (
                          <div className="product-card-carousel">
                            <img
                              src={images[productCarouselIndexes[product.id] || 0]}
                              alt={product.name}
                              className="product-image-placeholder"
                            />

                            <div className="product-card-carousel-controls">
                              <button
                                type="button"
                                aria-label="Fotografía anterior"
                                onClick={() =>
                                  setProductCarouselIndexes((current) => ({
                                    ...current,
                                    [product.id]:
                                      (current[product.id] || 0) === 0
                                        ? images.length - 1
                                        : (current[product.id] || 0) - 1
                                  }))
                                }
                              >
                                ‹
                              </button>

                              <span>
                                {(productCarouselIndexes[product.id] || 0) + 1} / {images.length}
                              </span>

                              <button
                                type="button"
                                aria-label="Fotografía siguiente"
                                onClick={() =>
                                  setProductCarouselIndexes((current) => ({
                                    ...current,
                                    [product.id]:
                                      ((current[product.id] || 0) + 1) % images.length
                                  }))
                                }
                              >
                                ›
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="product-image-placeholder">
                            <span>Fotografía próximamente</span>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  <div className="product-info">
                    <span className="product-category">
                      {product.category.toUpperCase()}
                    </span>

                    <h3>{product.name}</h3>

                    <p>
                      {product.agotado
                        ? 'Agotado por ahora'
                        : product.detalle || 'Producto hecho a mano.'}
                    </p>

                    <div className="product-bottom">
                      <strong>
                        ${Number(product.price).toLocaleString('es-CL')}
                      </strong>

                      <button
                        type="button"
                        onClick={() => handleOpenProduct(product)}
                      >
                        Ver producto
                      </button>
                    </div>
                  </div>
                </article>
              ))}
          </div>

          {selectedProduct && (
            <div
              className="product-detail-overlay"
              onClick={() => setSelectedProduct(null)}
            >
            <div
              className="product-detail"
              role="dialog"
              aria-modal="true"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
              >
                ← Volver a la tienda
              </button>

              <div className="product-detail-content">
                <div className="product-detail-gallery">
                  {selectedImage ? (
                    <img
                      src={selectedImage}
                      alt={selectedProduct.name}
                    />
                  ) : (
                    <div>Fotografía próximamente</div>
                  )}

                  <div className="product-detail-thumbnails">
                    {(
                      selectedColor?.images?.length > 0
                        ? selectedColor.images
                        : selectedProduct.images?.length > 0
                          ? selectedProduct.images
                          : [selectedProduct.image].filter(Boolean)
                    ).map((image, index) => (
                      <button
                        type="button"
                        key={index}
                        onClick={() => setSelectedImage(image)}
                      >
                        <img src={image} alt={`Fotografía ${index + 1}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="product-detail-info">
                  <span>{selectedProduct.category}</span>
                  <h2>{selectedProduct.name}</h2>

                  <h3>
                    ${Number(selectedProduct.price).toLocaleString('es-CL')}
                  </h3>
                  <div className="product-quantity-selector">
                    <h4>Cantidad</h4>

                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedQuantity((current) => Math.max(1, current - 1))
                        }
                        disabled={selectedQuantity <= 1}
                      >
                        −
                      </button>

                      <span>{selectedQuantity}</span>

                      <button
                        type="button"
                        onClick={() =>
                          setSelectedQuantity((current) =>
                            Math.min(selectedMax, current + 1)
                          )
                        }
                        disabled={selectedQuantity >= selectedMax}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {selectedProduct.tela && (
                    <p className="product-detail-meta">
                      <strong>Tela:</strong> {selectedProduct.tela}
                    </p>
                  )}

                  {selectedProduct.fabrics?.length > 1 && (
                    <>
                      <h4>Selecciona el tipo de tela</h4>

                      {selectedProduct.fabrics.map((fabric) => (
                        <button
                          type="button"
                          key={fabric.id}
                          onClick={() => handleSelectFabric(fabric)}
                          className={
                            selectedFabric?.id === fabric.id ? 'active' : ''
                          }
                        >
                          {fabric.name}
                        </button>
                      ))}
                    </>
                  )}

                  {selectedFabric?.colors?.length > 0 && (
                    <>
                      <h4>Selecciona el color</h4>

                      {selectedFabric.colors.map((color) => (
                        <button
                          type="button"
                          key={color.id}
                          onClick={() => handleSelectColor(color)}
                          className={
                            selectedColor?.id === color.id ? 'active' : ''
                          }
                        >
                          <>
                            {color.name}

                            {Number(color.stock || 0) <= 0 ? (
                              <span> · Agotado</span>
                            ) : Number(color.stock) === 1 ? (
                              <span> · ¡Última unidad!</span>
                            ) : Number(color.stock) <= 3 ? (
                              <span> · ¡Quedan pocas unidades!</span>
                            ) : (
                              <span> · Disponible</span>
                            )}
                          </>
                        </button>
                      ))}
                    </>
                  )}

                  <div className="product-description">
                    <h3>Descripción</h3>
                    <p>
                      {selectedProduct.description ||
                        'Producto hecho a mano con dedicación y cariño.'}
                    </p>
                    {selectedProduct.detalle && (
                      <p className="product-detail-meta">{selectedProduct.detalle}</p>
                    )}
                    <p className="product-detail-meta">
                      Preparación: 4 a 6 días hábiles.
                    </p>
                  </div>


                  <button
                    type="button"
                    className="add-to-cart-detail"
                    disabled={selectedMax <= 0}
                    onClick={() => handleAddToCart(selectedProduct)}
                  >
                    {selectedFabric?.colors?.length > 0 &&
                      Number(selectedColor?.stock || 0) <= 0
                      ? 'Agotado'
                      : selectedMax <= 0
                        ? 'Ya está todo en tu carrito'
                        : 'Agregar al carrito'}
                  </button>

                </div>
              </div>
            </div>
            </div>
          )}

        </section>


        <section className="categories-section" id="categorias">
          <div className="shop-heading">
            <span className="eyebrow">DESCUBRE</span>
            <h2>Explora nuestras categorías</h2>
            <p>Encuentra tus diseños favoritos hechos a mano.</p>
          </div>

          <div className="categories-grid">
            {shopCategories
              .filter((category) => category !== 'Todos')
              .map((category) => {
                const productos = storeProducts.filter((p) => p.category === category)
                const foto = productos.find((p) => p.image)?.image

                return (
                  <article className="category-card" key={category}>
                    <div className="category-image-placeholder">
                      {foto ? (
                        <img src={foto} alt={category} />
                      ) : (
                        <span>Fotografía próximamente</span>
                      )}
                    </div>

                    <div className="category-card-info">
                      <h3>{category}</h3>
                      <p>
                        {productos.length}{' '}
                        {productos.length === 1 ? 'diseño hecho a mano' : 'diseños hechos a mano'}
                      </p>

                      <button type="button" onClick={() => goToCategory(category)}>
                        Explorar categoría →
                      </button>
                    </div>
                  </article>
                )
              })}
          </div>
        </section>


        <section className="how-to-section" id="como-comprar">
          <div className="how-to-heading">
            <span className="eyebrow">TU COMPRA, PASO A PASO</span>

            <h2>
              Comprar en Huenu es <span>muy fácil</span>
            </h2>

            <p>
              Todo lo que necesitas para hacer tu pedido con tranquilidad.
            </p>
          </div>

          <div className="how-to-grid">
            <article className="how-to-card">
              <div className="how-to-number">01</div>
              <div className="how-to-icon">♧</div>
              <h3>Elige tus favoritos</h3>
              <p>
                Explora los productos y agrega tus favoritos al carrito.
              </p>
            </article>

            <article className="how-to-card">
              <div className="how-to-number">02</div>
              <div className="how-to-icon">♙</div>
              <h3>Completa tu pedido</h3>
              <p>
                Ingresa tus datos y elige cómo recibir tu compra.
              </p>
            </article>

            <article className="how-to-card">
              <div className="how-to-number">03</div>
              <div className="how-to-icon">✓</div>
              <h3>Selecciona tu pago</h3>
              <p>
                Elige el método de pago disponible para tu pedido.
              </p>
            </article>

            <article className="how-to-card">
              <div className="how-to-number">04</div>
              <div className="how-to-icon">◇</div>
              <h3>Recibe tu compra</h3>
              <p>
                Coordina el retiro o recibe tu pedido por Bluexpress o Starken.
              </p>
            </article>
          </div>

          <div className="how-to-action">
            <a href="#tienda" className="carousel-button">
              Explorar productos
              <span>→</span>
            </a>
          </div>
        </section>



        <section className="story-section" id="nosotros">

          <div className="story-quote">
            <div className="story-decoration story-decoration-top"></div>
            <div className="story-decoration story-decoration-bottom"></div>

            <span className="story-sparkle">✧</span>

            <blockquote>
              “Cada pieza nace entre telas, colores y muchas ganas de crear algo que te acompañe.”
            </blockquote>

            <span className="story-signature">
              — HUENUCHILE, HECHO EN CHILE
            </span>
          </div>

          <div className="story-content">

            <div className="story-text">
              <span className="eyebrow">DETRÁS DE CADA DETALLE</span>

              <h2>
                Creado a mano,
                <br />
                pensado <span>con cariño</span>
              </h2>

              <p>
                Somos un emprendimiento chileno que transforma ideas y
                materiales en piezas alegres, útiles y únicas. Trabajamos
                en pequeñas colecciones para cuidar cada terminación.
              </p>

              <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="story-link">
                CONOCE NUESTRA HISTORIA
                <span>→</span>
              </a>
            </div>

          </div>

        </section>


        <section className="purpose-section" id="proposito">

          <div className="purpose-intro">
            <img
              className="purpose-logo"
              src="/logos/Búho Huenu Turquesa.png"
              alt="Búho HuenuChile"
            />

            <span className="eyebrow">NUESTRO PROPÓSITO</span>

            <h2>
              Color, identidad
              <br />
              <span>y autenticidad</span>
            </h2>

            <p>
              Lo que hacemos nace de una idea simple: cada persona
              merece sentirse única y expresar quién es.
            </p>
          </div>

          <article className="purpose-card mission-card">
            <span className="purpose-number">01</span>
            <span className="purpose-icon">♡</span>

            <h3>Misión</h3>

            <p>
              En Huenuchile, nuestra misión es resaltar la belleza y la esencia
              de cada persona a través de accesorios hechos a mano, creativos,
              originales y llenos de color. Creamos productos con dedicación,
              cariño y atención a los detalles, buscando que cada persona pueda
              expresar su estilo, personalidad y autenticidad, sintiéndose única
              y especial en cada momento.
            </p>
          </article>

          <article className="purpose-card vision-card">
            <span className="purpose-number">02</span>
            <span className="purpose-icon">✧</span>

            <h3>Visión</h3>

            <p>
              Ser una marca chilena de accesorios hechos a mano reconocida por
              su creatividad, originalidad y estilo juvenil, llegando a personas
              de todo Chile que buscan expresar su personalidad a través de
              productos únicos y especiales. Aspiramos a crecer como
              emprendimiento, fortalecer nuestra comunidad y convertir a
              Huenuchile en una marca querida y reconocida por celebrar la
              belleza, la diversidad y la autenticidad de cada persona.
            </p>
          </article>

        </section>


        {/* PREGUNTAS FRECUENTES */}
        <section className="faq-section" id="preguntas">
          <div className="faq-intro">
            <span className="eyebrow">ESTAMOS PARA AYUDARTE</span>

            <h2>
              Preguntas
              <br />
              <span>frecuentes</span>
            </h2>

            <p>
              Si no encuentras lo que necesitas, contáctanos
              directamente a través de nuestros canales de atención.
            </p>
          </div>

          <div className="faq-list">
            {[
              {
                question: '¿Cómo hago una compra?',
                answer:
                  'Elige tus productos favoritos, agrégalos al carrito y completa tus datos para realizar el pedido directamente en nuestra página.',
              },
              {
                question: '¿Realizan envíos a todo Chile?',
                answer:
                  'Sí. Podrás recibir tu pedido mediante Bluexpress o Starken. El envío es por pagar: lo pagas al courier al recibirlo.',
              },
              {
                question: '¿Cómo puedo pagar?',
                answer:
                  'Con Webpay (tarjetas de débito, crédito y prepago) o por transferencia bancaria. Si eliges transferencia, te enviamos los datos por correo y tienes 24 horas para pagar.',
              },
              {
                question: '¿Puedo pedir un diseño personalizado?',
                answer:
                  'Sí, puedes consultarnos por diseños personalizados y coordinaremos los detalles según la disponibilidad.',
              },
              {
                question: '¿Cuánto demora la preparación?',
                answer:
                  'Cada pedido se prepara a mano en 4 a 6 días hábiles desde que se confirma el pago. Después se entrega a Bluexpress o Starken, o se coordina el retiro.',
              },
              {
                question: '¿Cómo cuido mis productos?',
                answer:
                  'Recomendamos cuidar tus accesorios, evitar golpes y mantenerlos alejados de productos químicos para conservarlos en buen estado.',
              },
            ].map((item, index) => (
              <article className="faq-item" key={index}>
                <button
                  type="button"
                  className="faq-question"
                  onClick={() =>
                    setOpenFaq(openFaq === index ? -1 : index)
                  }
                  aria-expanded={openFaq === index}
                >
                  <span>{item.question}</span>
                  <span className="faq-toggle">
                    {openFaq === index ? '×' : '+'}
                  </span>
                </button>

                {openFaq === index && (
                  <p className="faq-answer">{item.answer}</p>
                )}
              </article>
            ))}
          </div>
        </section>



      </main>

      {showCuenta && <Cuenta usuario={usuario} perfil={perfil} onClose={() => {
        setShowCuenta(false)
        if (api.usuarioActual()) api.obtenerMiPerfil().then(setPerfil).catch(() => {})
      }} />}

      {/* Pie de página */}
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
          <a href="#tienda">Tienda</a>
          <a href="#categorias">Categorías</a>
          <a href="#nosotros">Nosotras</a>
        </div>

        <div className="footer-column">
          <h3>Ayuda</h3>
          <a href="#como-comprar">Cómo comprar</a>
          <a href="#preguntas">Envíos y entregas</a>
          <a href="#preguntas">Preguntas frecuentes</a>
          <a href="/admin">Acceso tienda</a>
        </div>

        <div className="footer-column">
          <h3>¿Tienes una idea especial?</h3>
          <p>Escríbenos y creemos algo juntas.</p>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer">HABLEMOS →</a>
        </div>

        <div className="footer-bottom">
          © {new Date().getFullYear()} HuenuChile. Hecho con cariño en Chile.
        </div>
      </footer>
    </>
  )
}

export default App
