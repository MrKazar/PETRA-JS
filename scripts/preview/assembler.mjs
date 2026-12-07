// Prépare le site de préversion : gabarit téléphone (index.html) + appli web construite (app/).
// Utilisé par .github/workflows/preversion-web.yml. Usage : node scripts/preview/assembler.mjs <sortie>
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = process.argv[2] ?? 'preview-site'
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const { PR_NUMBER = '', PR_TITLE = '', PR_SHA = '' } = process.env

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
cpSync('dist', join(out, 'app'), { recursive: true })
const html = readFileSync('scripts/preview/telephone.html', 'utf8')
  .replaceAll('__PR_LABEL__', esc(PR_NUMBER ? `PR #${PR_NUMBER}` : 'main'))
  .replaceAll('__PR_TITLE__', esc(PR_TITLE))
  .replaceAll('__SHA__', esc(PR_SHA.slice(0, 7)))
writeFileSync(join(out, 'index.html'), html)
console.log(`Préversion prête dans ${out}/`)
