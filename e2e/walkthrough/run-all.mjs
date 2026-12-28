// Runs every walkthrough part, then builds the PDF. Needs the app running (docs/qa/scripts/start-servers.sh).
// npm run walkthrough
import { spawnSync } from 'node:child_process'

for (const part of ['hr', 'self-service', 'sweep']) {
  const r = spawnSync('npx', ['playwright', 'test', '-c', 'playwright.walkthrough.config.js', `e2e/walkthrough/${part}.spec.js`], {
    stdio: 'inherit', shell: true, env: { ...process.env, QA_PART: part },
  })
  if (r.status !== 0) console.error(`Walkthrough part "${part}" failed (exit ${r.status}); the PDF will show what it recorded.`)
}
spawnSync('node', ['e2e/walkthrough/build-pdf.mjs'], { stdio: 'inherit', shell: true })
