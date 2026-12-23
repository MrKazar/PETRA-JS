import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type: 'json' }

// PETRA_STORE=play : version Google Play (pas de mise à jour intégrée depuis GitHub).
const store = process.env.PETRA_STORE === 'play' ? 'play' : 'github'

export default defineConfig({
  plugins: [react()],
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __STORE__: JSON.stringify(store) },
  build: { target: 'es2020' },
})
