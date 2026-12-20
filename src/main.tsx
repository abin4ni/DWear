import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/global.css'
import { bootstrap } from './auth/session'
import { App } from './App'

const root=createRoot(document.getElementById('root')!)
void bootstrap(()=>root.unmount()).then(()=>root.render(<StrictMode><App/></StrictMode>))
