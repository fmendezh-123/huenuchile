import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import Admin from './pages/admin/Admin.jsx'
import * as api from './services/huenu-api.js'

// Servidor de Vercel: crea los pedidos (stock, cupón, correos) y conecta con Webpay.
api.configurarServidor('https://api.huenuchile.cl')

const esPanelAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {esPanelAdmin ? <Admin /> : <App />}
  </StrictMode>,
)
