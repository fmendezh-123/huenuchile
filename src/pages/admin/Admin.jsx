import { useState, useEffect } from 'react'
import * as api from '../../services/huenu-api.js'
import './Admin.css'

function Admin() {
  const [firebaseProducts, setFirebaseProducts] = useState([])
  const [firebaseOrders, setFirebaseOrders] = useState([])
  const [adminLoading, setAdminLoading] = useState(true)
  const [adminError, setAdminError] = useState('')

  useEffect(() => {
    const cargarAdministracion = async () => {
      try {
        setAdminLoading(true)
        setAdminError('')

        const usuario = api.usuarioActual()
        const perfil = await api.obtenerMiPerfil()

        console.log('USUARIO FIREBASE:', usuario
          ? {
            uid: usuario.uid,
            email: usuario.email
          }
          : null
        )

        console.log('PERFIL FIREBASE:', perfil
          ? {
            id: perfil.id,
            rol: perfil.rol
          }
          : null
        )

        const autorizado = await api.esAdmin()

        if (!autorizado) {
          throw new Error('No tienes permisos de administrador.')
        }

        await api.adminLiberarVencidos()

        const [productos, pedidos, categorias] = await Promise.all([
          api.adminListarProductos(),
          api.adminListarPedidos(),
          api.obtenerCategorias()
        ])

        console.log('PRODUCTOS FIREBASE:', productos)
        console.log('CANTIDAD PRODUCTOS:', productos.length)

        console.log('CATEGORÍAS FIREBASE:', categorias)
        console.log('CANTIDAD CATEGORÍAS:', categorias.length)

        console.log('PEDIDOS FIREBASE:', pedidos)
        console.log('CANTIDAD PEDIDOS:', pedidos.length)

        setFirebaseProducts(productos)
        setFirebaseOrders(pedidos)
        setFirebaseCategories(categorias)

        setProducts(
          productos.map((producto) => ({
            ...producto,
            name: producto.nombre || '',
            description: producto.descripcion || producto.detalle || '',
            price: Number(producto.precio || 0),
            category:
              categorias.find(
                (categoria) => categoria.id === producto.categoriaId
              )?.nombre || 'Sin categoría',
            image: producto.imagenes?.[0] || '',
            images: producto.imagenes || [],
            fabrics: []
          }))
        )

      } catch (error) {
        console.error('Error cargando administración:', error)
        setAdminError(error.message)
      } finally {
        setAdminLoading(false)
      }
    }

    cargarAdministracion()
  }, [])
  const [activeSection, setActiveSection] = useState('Resumen')
  const orders = firebaseOrders.map((order) => ({
    ...order,
    client:
      order.cliente?.nombre ||
      order.customer?.name ||
      'Cliente sin nombre',
    product:
      (order.items || order.productos || order.products || [])
        .map((item) =>
          `${item.nombre || item.name || 'Producto'} (x${item.cantidad || item.quantity || 0})`
        )
        .join(', ') || 'Sin productos',
    total: Number(order.total || 0),
    status: ({
      pendiente: 'Pendiente',
      pagado: 'Pagado',
      enviado: 'Enviado',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
    })[String(order.estado || order.status || 'pendiente').toLowerCase()] ||
      order.estado ||
      order.status ||
      'Pendiente',
  }))
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [clients, setClients] = useState([
    {
      id: 1,
      initials: 'CR',
      name: 'Camila Rojas',
      instagram: '@cami.rojas',
      location: 'Providencia',
      orders: 4,
      total: 42960,
      lastPurchase: '12 Sep 2025',
      status: 'Frecuente'
    },
    {
      id: 2,
      initials: 'DP',
      name: 'Daniela Pérez',
      instagram: '@dani.perez',
      location: 'Ñuñoa',
      orders: 2,
      total: 19980,
      lastPurchase: '10 Sep 2025',
      status: 'Activa'
    },
    {
      id: 3,
      initials: 'am',
      name: 'Antonia Muñoz',
      instagram: '@antonia.m',
      location: 'Viña del Mar',
      orders: 3,
      total: 35970,
      lastPurchase: '08 Sep 2025',
      status: 'Activa'
    },
    {
      id: 4,
      initials: 'FS',
      name: 'Fernanda Soto',
      instagram: '@fer.soto',
      location: 'La Florida',
      orders: 1,
      total: 9990,
      lastPurchase: '02 Sep 2025',
      status: 'Nueva'
    },
    {
      id: 5,
      initials: 'VG',
      name: 'Valentina García',
      instagram: '@vale.garcia',
      location: 'Concepción',
      orders: 5,
      total: 58950,
      lastPurchase: '29 Ago 2025',
      status: 'Frecuente'
    }
  ])
  const [clientSearch, setClientSearch] = useState('')
  const [products, setProducts] = useState([])
  const [productName, setProductName] = useState('')
  const [productDescription, setProductDescription] = useState('')
  const [editingProductId, setEditingProductId] = useState(null)
  const [productPrice, setProductPrice] = useState('')
  const [productCategory, setProductCategory] = useState('')
  const [firebaseCategories, setFirebaseCategories] = useState([])
  const [productImages, setProductImages] = useState([])
  const [productFabrics, setProductFabrics] = useState([])
  const [fabricName, setFabricName] = useState('')
  const [fabricColors, setFabricColors] = useState([])
  const [colorName, setColorName] = useState('')
  const [colorImages, setColorImages] = useState([])
  const [colorStock, setColorStock] = useState('')
  const [selectedFabricId, setSelectedFabricId] = useState(null)
  // Estados para administrar promociones
  const [promotions, setPromotions] = useState(() => {
    const savedPromotions = localStorage.getItem('huenu_promotions')

    if (savedPromotions) {
      return JSON.parse(savedPromotions)
    }

    return [
      {
        id: 1,
        name: 'Descuento de bienvenida',
        code: 'HUENU10',
        discountType: 'percentage',
        discountValue: 10,
        startDate: '2026-11-09',
        endDate: '2026-12-31',
        active: true
      }
    ]
  })

  const [promotionName, setPromotionName] = useState('')
  const [promotionCode, setPromotionCode] = useState('')
  const [promotionType, setPromotionType] = useState('percentage')
  const [promotionValue, setPromotionValue] = useState('')
  const [promotionStartDate, setPromotionStartDate] = useState('')
  const [promotionEndDate, setPromotionEndDate] = useState('')
  useEffect(() => {
    localStorage.setItem('huenu_promotions', JSON.stringify(promotions))
  }, [promotions])
  const handleProductImageChange = (event) => {
    const files = Array.from(event.target.files || [])

    const imagePromises = files.map((file) => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()

        reader.onload = () => resolve(reader.result)
        reader.onerror = reject

        reader.readAsDataURL(file)
      })
    })

    Promise.all(imagePromises)
      .then((images) => {
        setProductImages(images)
      })
      .catch(() => {
        alert('No se pudieron cargar algunas fotografías.')
      })
  }
  const handleColorImageChange = (event) => {
    const files = Array.from(event.target.files || [])

    const imagePromises = files.map((file) => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()

        reader.onload = () => resolve(reader.result)
        reader.onerror = reject

        reader.readAsDataURL(file)
      })
    })

    Promise.all(imagePromises)
      .then((images) => {
        setColorImages(images)
      })
      .catch(() => {
        alert('No se pudieron cargar las fotografías del color.')
      })
  }

  const handleAddFabric = () => {
    if (!fabricName.trim()) {
      alert('Ingresa el nombre de la tela.')
      return
    }

    const newFabric = {
      id: Date.now(),
      name: fabricName.trim(),
      colors: []
    }

    setProductFabrics((current) => [
      ...current,
      newFabric
    ])

    setSelectedFabricId(newFabric.id)
    setFabricName('')
  }

  const handleAddColor = () => {
    if (!selectedFabricId) {
      alert('Primero debes agregar y seleccionar un tipo de tela.')
      return
    }

    if (!colorName.trim()) {
      alert('Ingresa el nombre del color.')
      return
    }

    const newColor = {
      id: Date.now(),
      name: colorName.trim(),
      images: colorImages,
      stock: Number(colorStock)
    }

    setProductFabrics((current) =>
      current.map((fabric) =>
        fabric.id === selectedFabricId
          ? {
            ...fabric,
            colors: [...fabric.colors, newColor]
          }
          : fabric
      )
    )

    setColorName('')
    setColorImages([])
    setColorStock('')
  }
  const handleEditProduct = (product) => {
    setEditingProductId(product.id)

    setProductName(product.name)
    setProductDescription(product.description || '')
    setProductPrice(String(product.price))
    setProductCategory(product.categoriaId || '')

    setProductImages(product.images || [])

    const fabrics = (product.fabrics || []).map((fabric) => ({
      ...fabric,
      colors: (fabric.colors || []).map((color) => ({
        ...color,
        images: color.images || [],
        stock: Number(color.stock || 0)
      }))
    }))

    setProductFabrics(fabrics)
    setSelectedFabricId(fabrics[0]?.id || null)

    setFabricName('')
    setColorName('')
    setColorImages([])
    setColorStock('')
  }
  const handleAddProduct = () => {
    if (!productName.trim() || !productPrice || !productCategory) {
      alert('Completa todos los campos para agregar el producto.')
      return
    }

    if (Number(productPrice) <= 0) {
      alert('Ingresa un precio válido.')
      return
    }

    const newProduct = {
      id: editingProductId || Date.now(),
      name: productName.trim(),
      description: productDescription.trim(),
      category: productCategory,
      price: Number(productPrice),
      image:
        productImages[0] ||
        productFabrics[0]?.colors[0]?.images[0] ||
        '',
      images: productImages,
      fabrics: productFabrics
    }

    if (editingProductId) {
      setProducts((current) =>
        current.map((product) =>
          product.id === editingProductId ? newProduct : product
        )
      )
    } else {
      setProducts((current) => [...current, newProduct])
    }

    setProductName('')
    setEditingProductId(null)
    setProductDescription('')
    setProductPrice('')
    setProductCategory('')
    setProductImages([])
    setProductFabrics([])
    setFabricName('')
    setColorName('')
    setColorImages([])
    setSelectedFabricId(null)
  }
  const handleAddPromotion = () => {
    if (
      !promotionName.trim() ||
      !promotionCode.trim() ||
      !promotionValue ||
      !promotionStartDate ||
      !promotionEndDate
    ) {
      alert('Completa todos los campos de la promoción.')
      return
    }

    const code = promotionCode.trim().toUpperCase()
    const value = Number(promotionValue)

    if (value <= 0) {
      alert('Ingresa un valor de descuento válido.')
      return
    }

    if (promotionType === 'percentage' && value > 100) {
      alert('El descuento porcentual no puede superar el 100%.')
      return
    }

    if (promotionStartDate > promotionEndDate) {
      alert('La fecha de inicio no puede ser posterior al vencimiento.')
      return
    }

    if (promotions.some(promotion => promotion.code.toUpperCase() === code)) {
      alert('Este código de promoción ya existe.')
      return
    }

    const newPromotion = {
      id: Date.now(),
      name: promotionName.trim(),
      code,
      discountType: promotionType,
      discountValue: value,
      startDate: promotionStartDate,
      endDate: promotionEndDate,
      active: true
    }

    setPromotions([...promotions, newPromotion])

    setPromotionName('')
    setPromotionCode('')
    setPromotionType('percentage')
    setPromotionValue('')
    setPromotionStartDate('')
    setPromotionEndDate('')

    alert('¡Promoción creada correctamente!')
  }
  const menuItems = [
    { name: 'Resumen', icon: '▦' },
    { name: 'Pedidos', icon: '♧', badge: orders.length },
    { name: 'Clientes', icon: '♙' },
    { name: 'Productos', icon: '⬡' },
    { name: 'Promociones', icon: '%' },
  ]

  return (
    <div className="admin-layout">

      <aside className="admin-sidebar">

        <div className="admin-brand">
          <img
            src="/logos/Búho Huenu Turquesa.png"
            alt="HuenuChile"
          />
          <span>huenuchile</span>
        </div>

        <p className="admin-sidebar-label">PANEL DE GESTIÓN</p>

        <nav className="admin-navigation">
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`admin-nav-item ${activeSection === item.name ? 'active' : ''
                }`}
              onClick={() => setActiveSection(item.name)}
            >
              <span className="admin-nav-icon">{item.icon}</span>
              <span>{item.name}</span>

              {item.badge && (
                <span className="admin-nav-badge">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-user">
            <span className="admin-avatar">HC</span>
            <div>
              <strong>HuenuChile</strong>
              <small>Administradora</small>
            </div>
          </div>

          <button
            className="admin-back-store"
            onClick={() => window.location.href = '/'}
          >
            ← Volver a la tienda
          </button>
        </div>

      </aside>

      <main className="admin-main">

        <header className="admin-topbar">
          <div>
            <small>Viernes, 12 de septiembre</small>
            <h1>
              {activeSection === 'Resumen'
                ? 'Hola, HuenuChile'
                : activeSection === 'Pedidos'
                  ? 'Gestión de pedidos'
                  : activeSection === 'Clientes'
                    ? 'Registro de clientes'
                    : activeSection === 'Productos'
                      ? 'Gestión de productos'
                      : 'Gestión de promociones'}
            </h1>
          </div>

          <div className="admin-topbar-actions">
            <button aria-label="Buscar">⌕</button>
            <span className="admin-avatar">HC</span>
          </div>
        </header>

        <section className="admin-content">

          {activeSection === 'Resumen' && (
            <div className="admin-dashboard">

              {/* Estadísticas principales */}
              <div className="admin-stats">

                <article className="admin-stat-card">
                  <span>Ventas del mes</span>
                  <strong>$428.650</strong>
                  <small>+18% vs. mes anterior</small>
                </article>

                <article className="admin-stat-card">
                  <span>Pedidos activos</span>
                  <strong>12</strong>
                  <small>8 pendientes de preparar</small>
                </article>

                <article className="admin-stat-card">
                  <span>Nuevos clientes</span>
                  <strong>24</strong>
                  <small>+6 esta semana</small>
                </article>

                <article className="admin-stat-card">
                  <span>Productos disponibles</span>
                  <strong>38</strong>
                  <small>4 con stock bajo</small>
                </article>

              </div>

              {/* Alertas de inventario */}
              <section className="admin-panel admin-stock-panel">

                <div className="admin-panel-heading">
                  <div>
                    <span className="admin-eyebrow">INVENTARIO</span>
                    <h2>Alertas de stock bajo</h2>
                    <p>Productos que necesitan reposición.</p>
                  </div>

                  <span className="admin-alert-count">3 alertas</span>
                </div>

                <div className="admin-stock-list">

                  <div className="admin-stock-item">
                    <div>
                      <strong>Gorro Jardín Menta</strong>
                      <p>Gorros clínicos</p>
                    </div>
                    <strong>2 unidades</strong>
                    <span>Stock bajo</span>
                  </div>

                  <div className="admin-stock-item">
                    <div>
                      <strong>Pack Pastel</strong>
                      <p>Scrunchies</p>
                    </div>
                    <strong>3 unidades</strong>
                    <span>Stock bajo</span>
                  </div>

                  <div className="admin-stock-item">
                    <div>
                      <strong>Aros de resina</strong>
                      <p>Accesorios</p>
                    </div>
                    <strong>1 unidad</strong>
                    <span>Reponer pronto</span>
                  </div>

                </div>

                <small className="admin-demo-note">
                  Datos ficticios para la demostración del prototipo.
                </small>

              </section>

              {/* Rendimiento y productos favoritos */}
              <div className="admin-dashboard-grid">

                <section className="admin-panel admin-sales-panel">

                  <span className="admin-eyebrow">RENDIMIENTO</span>
                  <h3>Ventas semanales</h3>

                  <div className="admin-chart">

                    {[
                      { day: 'L', height: 45 },
                      { day: 'M', height: 65 },
                      { day: 'M', height: 53 },
                      { day: 'J', height: 83 },
                      { day: 'V', height: 70 },
                      { day: 'S', height: 100 },
                      { day: 'D', height: 80 },
                    ].map((item, index) => (
                      <div className="admin-chart-column" key={index}>
                        <div
                          className={`admin-chart-bar ${index === 5 ? 'highlight' : ''
                            }`}
                          style={{ height: `${item.height}%` }}
                        />
                        <small>{item.day}</small>
                      </div>
                    ))}

                  </div>

                </section>

                <section className="admin-panel admin-favorites-panel">

                  <span className="admin-eyebrow">MÁS VENDIDOS</span>
                  <h3>Productos favoritos</h3>

                  <div className="admin-favorite-item">
                    <div className="admin-favorite-image">✿</div>
                    <div>
                      <strong>Gorro Jardín Menta</strong>
                      <small>18 ventas</small>
                    </div>
                    <b>$9.990</b>
                  </div>

                  <div className="admin-favorite-item">
                    <div className="admin-favorite-image">♡</div>
                    <div>
                      <strong>Pack Pastel</strong>
                      <small>14 ventas</small>
                    </div>
                    <b>$6.990</b>
                  </div>

                  <div className="admin-favorite-item">
                    <div className="admin-favorite-image">✧</div>
                    <div>
                      <strong>Bandeja Botánica</strong>
                      <small>11 ventas</small>
                    </div>
                    <b>$12.990</b>
                  </div>

                </section>

              </div>

              {/* Últimos pedidos */}
              <section className="admin-panel admin-recent-orders">

                <div className="admin-panel-heading">
                  <div>
                    <span className="admin-eyebrow">ACTIVIDAD RECIENTE</span>
                    <h3>Últimos pedidos</h3>
                  </div>

                  <button
                    className="admin-view-all"
                    onClick={() => setActiveSection('Pedidos')}
                  >
                    Ver todos →
                  </button>
                </div>

                <div className="admin-orders-table">

                  <div className="admin-orders-header">
                    <span>PEDIDO</span>
                    <span>CLIENTE</span>
                    <span>PRODUCTO</span>
                    <span>TOTAL</span>
                    <span>ESTADO</span>
                  </div>

                  {orders.slice(-4).reverse().map((order) => (
                    <div className="admin-orders-row" key={order.id}>
                      <span>#{order.id}</span>
                      <span>{order.client}</span>
                      <span>{order.product}</span>
                      <strong>
                        ${order.total.toLocaleString('es-CL')}
                      </strong>
                      <span>
                        <small className={`admin-order-status ${order.status === 'Pendiente' ? 'pending' : ''
                          }`}>
                          {order.status}
                        </small>
                      </span>
                    </div>
                  ))}

                </div>

              </section>

            </div>
          )}

          {activeSection === 'Pedidos' && (
            <div className="admin-orders-page">

              <div className="admin-orders-heading">
                <div>
                  <span className="admin-eyebrow">GESTIÓN DE PEDIDOS</span>
                  <h2>Registro de pedidos</h2>
                  <p>Administra y consulta los pedidos de HuenuChile.</p>
                </div>

                <button className="admin-new-order">
                  + Nuevo pedido
                </button>
              </div>

              <div className="admin-order-stats">

                <article>
                  <strong>{orders.length}</strong>
                  <span>Pedidos registrados</span>
                </article>

                <article>
                  <strong>{orders.filter(order => order.status === 'Pendiente').length}</strong>
                  <span>Pendientes</span>
                </article>

                <article>
                  <strong>{orders.filter(order => order.status === 'En preparación').length}</strong>
                  <span>En preparación</span>
                </article>

                <article>
                  <strong>{orders.filter(order => order.status === 'Entregado').length}</strong>
                  <span>Entregados</span>
                </article>

              </div>

              <section className="admin-panel admin-orders-management">

                <div className="admin-panel-heading">
                  <div>
                    <span className="admin-eyebrow">ACTIVIDAD RECIENTE</span>
                    <h3>Pedidos recientes</h3>
                  </div>

                  <span>Datos de demostración</span>
                </div>

                <div className="admin-orders-table">

                  <div className="admin-orders-header">
                    <span>N.º PEDIDO</span>
                    <span>CLIENTE</span>
                    <span>PRODUCTO</span>
                    <span>TOTAL</span>
                    <span>ESTADO</span>
                  </div>

                  {orders.map((order) => (
                    <div className="admin-orders-row" key={order.id}>

                      <button
                        type="button"
                        className="admin-view-order"
                        onClick={() => setSelectedOrder(order)}
                      >
                        Ver #{order.id}
                      </button>
                      <span>{order.client}</span>
                      <span>{order.product}</span>
                      <strong>
                        ${order.total.toLocaleString('es-CL')}
                      </strong>


                      <select
                        value={{
                          Pendiente: 'pendiente',
                          Pagado: 'pagado',
                          Enviado: 'enviado',
                          Entregado: 'entregado',
                          Cancelado: 'cancelado'
                        }[order.status] || 'pendiente'}
                        onChange={async (e) => {
                          const newStatus = e.target.value

                          try {
                            if (newStatus === 'cancelado') {
                              if (['Enviado', 'Entregado', 'Cancelado'].includes(order.status)) {
                                alert('No puedes cancelar este pedido.')
                                return
                              }

                              const confirmar = window.confirm(
                                `¿Cancelar el pedido #${order.id}? Se devolverá el stock reservado.`
                              )

                              if (!confirmar) return

                              await api.adminCancelarPedido(order.id)
                              alert('Pedido cancelado y stock devuelto correctamente.')
                            } else {
                              await api.adminCambiarEstado(order.id, newStatus)
                              alert('Estado del pedido actualizado.')
                            }

                            const pedidosActualizados = await api.adminListarPedidos()
                            setFirebaseOrders(pedidosActualizados)

                          } catch (error) {
                            console.error('Error actualizando pedido:', error)
                            alert(error.message || 'No se pudo actualizar el pedido.')
                          }
                        }}
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="pagado">Pagado</option>
                        <option value="enviado">Enviado</option>
                        <option value="entregado">Entregado</option>
                        <option value="cancelado">Cancelado</option>
                      </select>


                    </div>
                  ))}

                </div>

              </section>

            </div>
          )}


          {activeSection === 'Clientes' && (
            <div className="admin-clients-page">

              <div className="admin-clients-toolbar">
                <input
                  type="text"
                  placeholder="⌕  Buscar por nombre, Instagram o ciudad"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                />

                <button className="admin-export-button">
                  ↓ Exportar
                </button>

                <button className="admin-new-client">
                  + Nuevo cliente
                </button>
              </div>

              <div className="admin-client-stats">
                <article>
                  <strong>156</strong>
                  <span>Clientes registrados</span>
                </article>

                <article>
                  <strong>38</strong>
                  <span>Clientes frecuentes</span>
                </article>

                <article>
                  <strong>$18.420</strong>
                  <span>Compra promedio</span>
                </article>
              </div>

              <div className="admin-panel admin-clients-table">
                <div className="admin-clients-header">
                  <span>CLIENTE</span>
                  <span>UBICACIÓN</span>
                  <span>PEDIDOS</span>
                  <span>TOTAL COMPRADO</span>
                  <span>ÚLTIMA COMPRA</span>
                  <span>ESTADO</span>
                </div>

                {clients
                  .filter(client =>
                    `${client.name} ${client.instagram} ${client.location}`
                      .toLowerCase()
                      .includes(clientSearch.toLowerCase())
                  )
                  .map(client => (
                    <div className="admin-clients-row" key={client.id}>
                      <div className="admin-client-info">
                        <span className="admin-client-avatar">
                          {client.initials}
                        </span>

                        <div>
                          <strong>{client.name}</strong>
                          <small>{client.instagram}</small>
                        </div>
                      </div>

                      <span>{client.location}</span>
                      <strong>{client.orders}</strong>

                      <strong>
                        ${client.total.toLocaleString('es-CL')}
                      </strong>

                      <span>{client.lastPurchase}</span>

                      <span>
                        <small className="admin-client-status">
                          {client.status}
                        </small>
                      </span>
                    </div>
                  ))}
              </div>

            </div>
          )}


          {activeSection === 'Productos' && (
            <div className="admin-products-page">

              <div className="admin-products-heading">
                <span className="admin-eyebrow">CATÁLOGO</span>
                <h2>Gestión de productos</h2>
                <p>Administra los productos de HuenuChile.</p>
              </div>

              <div className="admin-product-form">

                <div className="admin-product-field">
                  <label>Nombre del producto</label>
                  <input
                    type="text"
                    placeholder="Ej. Gorro floral"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                  />
                </div>

                <div className="admin-product-field">
                  <label>Descripción del producto</label>
                  <textarea
                    placeholder="Describe las características, materiales y detalles del producto..."
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    rows={4}
                  />
                </div>


                <div className="admin-product-field">
                  <label>Precio en pesos chilenos</label>
                  <input
                    type="number"
                    placeholder="9990"
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                  />
                </div>

                <div className="admin-product-field">
                  <label>Categoría</label>

                  <select
                    value={productCategory}
                    onChange={(e) => setProductCategory(e.target.value)}
                  >
                    <option value="">Seleccionar categoría</option>

                    {firebaseCategories.map((categoria) => (
                      <option key={categoria.id} value={categoria.id}>
                        {categoria.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                {productImages.length > 0 && (
                  <div className="admin-product-preview">
                    {productImages.map((image, index) => (
                      <img
                        key={index}
                        src={image}
                        alt={`Fotografía ${index + 1} del producto`}
                      />
                    ))}
                  </div>
                )}
                <div className="admin-product-field">
                  <label>Tipos de tela</label>

                  <input
                    type="text"
                    placeholder="Ej. Algodón, Popelina, Gabardina"
                    value={fabricName}
                    onChange={(e) => setFabricName(e.target.value)}
                  />

                  <button
                    type="button"
                    onClick={handleAddFabric}
                  >
                    + Agregar tipo de tela
                  </button>
                </div>

                {productFabrics.length > 0 && (
                  <div className="admin-product-field">
                    <label>Telas registradas</label>

                    <div>
                      {productFabrics.map((fabric) => (
                        <button
                          key={fabric.id}
                          type="button"
                          onClick={() => setSelectedFabricId(fabric.id)}
                          style={{
                            margin: '5px',
                            padding: '10px',
                            border: selectedFabricId === fabric.id
                              ? '2px solid #10c9c2'
                              : '1px solid #ccc',
                            borderRadius: '8px',
                            background: selectedFabricId === fabric.id
                              ? '#e6fffd'
                              : '#fff',
                            cursor: 'pointer'
                          }}
                        >
                          {fabric.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {selectedFabricId && (
                  <div className="admin-product-field">
                    <label>
                      Colores para: {
                        productFabrics.find(
                          (fabric) => fabric.id === selectedFabricId
                        )?.name
                      }
                    </label>

                    <input
                      type="text"
                      placeholder="Ej. Rosado, Blanco, Celeste"
                      value={colorName}
                      onChange={(e) => setColorName(e.target.value)}
                    />

                    <label>Fotografías de este color</label>

                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleColorImageChange}
                    />
                    <label>Stock disponible de este color</label>

                    <input
                      type="number"
                      min="0"
                      placeholder="Ej. 12 unidades"
                      value={colorStock}
                      onChange={(e) => setColorStock(e.target.value)}
                    />

                    {colorImages.length > 0 && (
                      <div className="admin-product-preview">
                        {colorImages.map((image, index) => (
                          <img
                            key={index}
                            src={image}
                            alt={`Fotografía del color ${index + 1}`}
                          />
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleAddColor}
                    >
                      + Agregar color
                    </button>

                    <div>
                      {productFabrics
                        .find((fabric) => fabric.id === selectedFabricId)
                        ?.colors.map((color) => (
                          <div
                            key={color.id}
                            style={{
                              margin: '12px 0',
                              padding: '10px',
                              border: '1px solid #ddd',
                              borderRadius: '8px'
                            }}
                          >
                            <strong>{color.name}</strong>
                            <span> ({color.images.length} fotografías)</span>

                            <p>
                              Stock disponible:
                              <strong> {color.stock} unidades</strong>
                            </p>

                            <label>Modificar stock:</label>

                            <input
                              type="number"
                              min="0"
                              value={color.stock}
                              onChange={(e) => {
                                const newStock = Math.max(0, Number(e.target.value))

                                setProductFabrics((current) =>
                                  current.map((fabric) =>
                                    fabric.id === selectedFabricId
                                      ? {
                                        ...fabric,
                                        colors: fabric.colors.map((item) =>
                                          item.id === color.id
                                            ? { ...item, stock: newStock }
                                            : item
                                        )
                                      }
                                      : fabric
                                  )
                                )
                              }}
                            />
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <button
                  className="admin-add-product"
                  onClick={handleAddProduct}
                >
                  {editingProductId
                    ? 'Guardar cambios'
                    : '+ Agregar producto'}
                </button>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProductId(null)
                      setProductName('')
                      setProductDescription('')
                      setProductPrice('')
                      setProductCategory('')
                      setProductImages([])
                      setProductFabrics([])
                      setFabricName('')
                      setColorName('')
                      setColorImages([])
                      setColorStock('')
                      setSelectedFabricId(null)
                    }}
                  >
                    Cancelar edición
                  </button>
                )}

              </div>

              <div className="admin-products-list">
                <h3>Productos registrados</h3>

                {products.map((product) => (
                  <div className="admin-product-row" key={product.id}>
                    {product.image ? (
                      <img
                        src={product.image}
                        alt={product.name}
                        className="admin-product-thumbnail"
                      />
                    ) : (
                      <div className="admin-product-no-image">
                        Sin imagen
                      </div>
                    )}
                    <strong>{product.name}</strong>
                    <span>{product.category}</span>
                    <strong>
                      ${product.price.toLocaleString('es-CL')}
                    </strong>
                    <button
                      type="button"
                      onClick={() => handleEditProduct(product)}
                    >
                      Editar
                    </button>
                    <button
                      onClick={() =>
                        setProducts(products.filter(item => item.id !== product.id))
                      }
                    >
                      Eliminar
                    </button>
                  </div>
                ))}
              </div>

              <p className="admin-products-notice">
                DEMOSTRACIÓN: LOS CAMBIOS NO SE GUARDAN PERMANENTEMENTE.
              </p>

            </div>
          )}
          {activeSection === 'Promociones' && (
            <div className="admin-promotions-page">

              <div className="promotion-form">
                <h2>Crear nueva promoción</h2>
                <p>Configura un código de descuento para tus clientes.</p>

                <div className="promotion-form-grid">

                  <div className="promotion-field">
                    <label>Nombre de la promoción</label>
                    <input
                      type="text"
                      placeholder="Ej: Descuento de bienvenida"
                      value={promotionName}
                      onChange={(e) => setPromotionName(e.target.value)}
                    />
                  </div>

                  <div className="promotion-field">
                    <label>Código de descuento</label>
                    <input
                      type="text"
                      placeholder="Ej: HUENU20"
                      value={promotionCode}
                      onChange={(e) => setPromotionCode(e.target.value)}
                    />
                  </div>

                  <div className="promotion-field">
                    <label>Tipo de descuento</label>
                    <select
                      value={promotionType}
                      onChange={(e) => setPromotionType(e.target.value)}
                    >
                      <option value="percentage">Porcentaje (%)</option>
                      <option value="fixed">Monto fijo ($)</option>
                    </select>
                  </div>

                  <div className="promotion-field">
                    <label>
                      {promotionType === 'percentage'
                        ? 'Porcentaje de descuento'
                        : 'Monto de descuento'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder={
                        promotionType === 'percentage' ? 'Ej: 15' : 'Ej: 2000'
                      }
                      value={promotionValue}
                      onChange={(e) => setPromotionValue(e.target.value)}
                    />
                  </div>

                  <div className="promotion-field">
                    <label>Fecha de inicio</label>
                    <input
                      type="date"
                      value={promotionStartDate}
                      onChange={(e) => setPromotionStartDate(e.target.value)}
                    />
                  </div>

                  <div className="promotion-field">
                    <label>Fecha de vencimiento</label>
                    <input
                      type="date"
                      value={promotionEndDate}
                      onChange={(e) => setPromotionEndDate(e.target.value)}
                    />
                  </div>

                </div>

                <button
                  className="promotion-create-button"
                  onClick={handleAddPromotion}
                >
                  + Crear promoción
                </button>
              </div>
              <div className="promotion-list">

                <div className="promotion-list-heading">
                  <div>
                    <h2>Promociones registradas</h2>
                    <p>Administra los códigos de descuento de tu tienda.</p>
                  </div>

                  <span>{promotions.length} promociones</span>
                </div>

                {promotions.map((promotion) => (
                  <div className="promotion-item" key={promotion.id}>

                    <div className="promotion-item-info">
                      <strong>{promotion.name}</strong>

                      <span className="promotion-code">
                        Código: {promotion.code}
                      </span>

                      <span>
                        Descuento: {
                          promotion.discountType === 'percentage'
                            ? `${promotion.discountValue}%`
                            : `$${promotion.discountValue.toLocaleString('es-CL')}`
                        }
                      </span>

                      <small>
                        Desde {promotion.startDate} hasta {promotion.endDate}
                      </small>
                    </div>

                    <div className="promotion-item-actions">

                      <span className={promotion.active ? 'promotion-active' : 'promotion-inactive'}>
                        {promotion.active ? 'Activa' : 'Inactiva'}
                      </span>

                      <button
                        onClick={() =>
                          setPromotions(promotions.map(item =>
                            item.id === promotion.id
                              ? { ...item, active: !item.active }
                              : item
                          ))
                        }
                      >
                        {promotion.active ? 'Desactivar' : 'Activar'}
                      </button>

                      <button
                        onClick={() => {
                          if (window.confirm('¿Seguro que deseas eliminar esta promoción?')) {
                            setPromotions(promotions.filter(item => item.id !== promotion.id))
                          }
                        }}
                      >
                        Eliminar
                      </button>

                    </div>

                  </div>
                ))}

                {promotions.length === 0 && (
                  <p className="promotion-empty">
                    Todavía no hay promociones registradas.
                  </p>
                )}

              </div>

            </div>

          )}
          {selectedOrder && (
            <div className="admin-modal-overlay">
              <div className="admin-order-modal">

                <div className="admin-modal-heading">
                  <div>
                    <span className="admin-eyebrow">
                      DETALLE DE COMPRA
                    </span>
                    <h2>Pedido #{selectedOrder.id}</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                  >
                    ✕
                  </button>
                </div>

                <div className="admin-modal-section">
                  <h3>Datos del comprador</h3>
                  <p><strong>Nombre:</strong> {selectedOrder.customer?.name || 'No registrado'}</p>
                  <p><strong>Correo:</strong> {selectedOrder.customer?.email || 'No registrado'}</p>
                  <p><strong>Teléfono:</strong> {selectedOrder.customer?.phone || 'No registrado'}</p>
                </div>

                <div className="admin-modal-section">
                  <h3>Datos de entrega</h3>
                  <p><strong>Método:</strong> {selectedOrder.delivery?.method || 'No registrado'}</p>

                  {selectedOrder.delivery?.method !== 'retiro' && (
                    <>
                      <p><strong>Dirección:</strong> {selectedOrder.delivery?.address || 'No registrada'}</p>
                      <p><strong>Comuna:</strong> {selectedOrder.delivery?.commune || 'No registrada'}</p>
                      <p><strong>Región:</strong> {selectedOrder.delivery?.region || 'No registrada'}</p>
                    </>
                  )}
                </div>

                <div className="admin-modal-section">
                  <h3>Productos comprados</h3>


                  {selectedOrder.products?.map((product) => (
                    <div
                      className="admin-modal-product"
                      key={`${product.id}-${product.selectedFabric || 'sin-tela'}-${product.selectedColor || 'sin-color'}`}
                    >
                      {product.image && (
                        <img src={product.image} alt={product.name} />
                      )}

                      <div>
                        <strong>{product.name}</strong>

                        {product.selectedFabric && (
                          <p><strong>Tela:</strong> {product.selectedFabric}</p>
                        )}

                        {product.selectedColor && (
                          <p><strong>Color:</strong> {product.selectedColor}</p>
                        )}

                        <p>Cantidad: {product.quantity}</p>

                        <p>
                          ${Number(product.price * product.quantity).toLocaleString('es-CL')}
                        </p>
                      </div>
                    </div>
                  ))}

                </div>

                <div className="admin-modal-section">
                  <h3>Resumen de pago</h3>
                  <p><strong>Subtotal:</strong> ${Number(selectedOrder.subtotal || 0).toLocaleString('es-CL')}</p>
                  <p><strong>Descuento:</strong> ${Number(selectedOrder.discount || 0).toLocaleString('es-CL')}</p>
                  <p><strong>Código:</strong> {selectedOrder.promotionCode || 'Sin promoción'}</p>
                  <p><strong>Total:</strong> ${Number(selectedOrder.total || 0).toLocaleString('es-CL')}</p>
                  <p><strong>Estado:</strong> {selectedOrder.status}</p>
                  <p>
                    <strong>Fecha:</strong>{' '}
                    {selectedOrder.date
                      ? new Date(selectedOrder.date).toLocaleString('es-CL')
                      : 'No registrada'}
                  </p>
                </div>

                <button
                  type="button"
                  className="admin-modal-close"
                  onClick={() => setSelectedOrder(null)}
                >
                  Cerrar detalles
                </button>

              </div>
            </div>
          )}

        </section>

      </main>
    </div>
  )
}

export default Admin