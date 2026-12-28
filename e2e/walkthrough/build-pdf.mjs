// Builds docs/qa/Employee-Lifecycle-Walkthrough.pdf from docs/qa/walkthrough/<part>/steps.json and bugs.json.
// Run after the walkthrough specs: npm run walkthrough:pdf
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(here, '../../../docs/qa/walkthrough')
const OUT = path.resolve(here, '../../../docs/qa/Employee-Lifecycle-Walkthrough.pdf')
const PARTS = [
  ['hr', 'Part 1: HR runs the employee cycle'],
  ['self-service', 'Part 2: Employee and manager self-service'],
  ['sweep', 'Part 3: Every page, by role'],
]

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const readJson = (part, name) => {
  const f = path.join(ROOT, part, name)
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []
}
const TAG = { 'bug-fixed': '<span class="tag fixed">Bug found and fixed</span>', 'bug-open': '<span class="tag open">Open bug</span>' }

const parts = PARTS.map(([key, title]) => ({ key, title, steps: readJson(key, 'steps.json'), bugs: readJson(key, 'bugs.json') }))
const bugs = parts.flatMap((p) => p.bugs.map((b) => ({ ...b, part: p.title })))
const fixed = bugs.filter((b) => b.status === 'fixed').length

function stepHtml(part, s) {
  return `<article class="step ${s.viewport === 'phone' ? 'phone' : ''}">
  <h3><span class="n">${s.n}.</span> ${esc(s.title)} ${TAG[s.status] ?? ''}</h3>
  <p class="meta">${esc(s.role)}${s.role ? ' · ' : ''}${esc(s.url)}</p>
  <img src="${pathToFileURL(path.join(ROOT, part.key, s.img)).href}">
  <p><b>What happens:</b> ${esc(s.what)}</p>
  ${s.result ? `<p><b>Result:</b> ${esc(s.result)}</p>` : ''}
  ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
</article>`
}

function partHtml(part) {
  if (!part.steps.length) return ''
  let html = `<h1 class="part">${esc(part.title)}</h1>`
  let section = null
  let open = false
  for (const s of part.steps) {
    if (s.section !== section) {
      if (open) html += '</div>'
      section = s.section
      html += `<h2>${esc(section)}</h2><div class="${part.key === 'sweep' ? 'grid' : ''}">`
      open = true
    }
    html += stepHtml(part, s)
  }
  return html + (open ? '</div>' : '')
}

const bugRows = bugs.map((b) => `<tr><td>${esc(b.id)}</td><td>${esc(b.title)}</td><td>${esc(b.severity)}</td><td>${esc(b.area)}</td><td>${esc(b.fix || b.cause)}</td><td>${esc(b.status)}</td></tr>`).join('')

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>PeopleNex HRMS walkthrough</title><style>
body { font: 10.5pt/1.45 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; }
.cover { height: 240mm; display: flex; flex-direction: column; justify-content: center; }
.cover h1 { font-size: 26pt; margin: 0 0 8pt; }
.cover p { font-size: 12pt; color: #334155; margin: 2pt 0; }
h1.part { break-before: page; font-size: 19pt; border-bottom: 2px solid #0f172a; padding-bottom: 4pt; }
h2 { font-size: 14pt; margin: 16pt 0 6pt; color: #1e293b; break-after: avoid; }
h3 { font-size: 11pt; margin: 0 0 2pt; }
.step { break-inside: avoid; margin: 0 0 14pt; }
.step img { width: 100%; border: 1px solid #cbd5e1; border-radius: 4px; }
.step.phone img { width: 42%; }
.step p { margin: 3pt 0; }
.meta { color: #475569; font-size: 9pt; }
.note { color: #475569; font-style: italic; }
.n { color: #64748b; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; }
.grid .step.phone img { width: 60%; }
.tag { font-size: 8pt; font-weight: 600; padding: 1pt 5pt; border-radius: 3pt; margin-left: 4pt; }
.fixed { background: #dcfce7; color: #166534; }
.open { background: #fee2e2; color: #991b1b; }
table { border-collapse: collapse; width: 100%; font-size: 8.5pt; }
th, td { border: 1px solid #cbd5e1; padding: 3pt 5pt; vertical-align: top; text-align: left; }
th { background: #f1f5f9; }
ul.toc { font-size: 12pt; }
</style></head><body>
<section class="cover">
  <h1>PeopleNex HRMS: employee lifecycle walkthrough</h1>
  <p>Every step of an employee's cycle, from company setup and joining to payroll and exit, with a screenshot of each page.</p>
  <p>Recorded on ${esc(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))} on a local test copy with made-up data.</p>
  <ul class="toc">${parts.filter((p) => p.steps.length).map((p) => `<li>${esc(p.title)}: ${p.steps.length} steps</li>`).join('')}
  <li>Bugs found and fixed during the walkthrough: ${fixed}${bugs.length > fixed ? `, still open: ${bugs.length - fixed}` : ''}</li></ul>
</section>
${parts.map(partHtml).join('\n')}
${bugs.length ? `<h1 class="part">Appendix: bugs found during the walkthrough</h1><table><tr><th>ID</th><th>Bug</th><th>Severity</th><th>Area</th><th>Fix</th><th>Status</th></tr>${bugRows}</table>` : ''}
</body></html>`

fs.mkdirSync(ROOT, { recursive: true })
const htmlFile = path.join(ROOT, 'walkthrough.html')
fs.writeFileSync(htmlFile, html)
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' })
await page.pdf({
  path: OUT, format: 'A4', printBackground: true,
  margin: { top: '14mm', bottom: '16mm', left: '12mm', right: '12mm' },
  displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#64748b">PeopleNex HRMS walkthrough · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
})
await browser.close()
console.log(`Wrote ${OUT} (${parts.reduce((n, p) => n + p.steps.length, 0)} steps, ${bugs.length} bugs)`)
