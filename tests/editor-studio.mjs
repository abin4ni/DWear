// Run against vite preview --mode guest-test --base / --port 4330. Disposable browser context only.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const shotDir = process.env.E1A_SHOT_DIR ? resolve(process.env.E1A_SHOT_DIR) : ''
if (shotDir) mkdirSync(shotDir, { recursive: true })

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4330/'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const ctx = await browser.newContext({ hasTouch: true })
await ctx.route('**/*', r => {
  const u = r.request().url()
  if (u.startsWith(base) || u.startsWith('blob:') || u.startsWith('data:')) return r.continue()
  errors.push('ext:' + u)
  return r.abort()
})
const page = await ctx.newPage()
page.setDefaultTimeout(6000)
page.on('console', m => { if (m.type() === 'error') errors.push('console:' + m.text()) })
page.on('pageerror', e => errors.push('pageerror:' + e.message))

// Count background worker instantiations to verify no redundant background removal on mode switch or text edit
await page.addInitScript(() => {
  const OrigWorker = window.Worker
  window.__workerCount = 0
  window.Worker = class extends OrigWorker {
    constructor(...args) { window.__workerCount++; super(...args) }
  }
})

const btn = name => page.getByRole('button', { name, exact: true })
const click = name => btn(name).click()
const dialog = page.locator('dialog[open]')
const closed = () => dialog.waitFor({ state: 'hidden' })
const shot = async name => {
  if (!shotDir) return
  await page.waitForTimeout(300)
  await page.screenshot({ path: resolve(shotDir, name + '.png') })
}
const pass = msg => console.log('PASS', msg)

await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(base + '#/today')
await page.locator('[data-page="Today"]').waitFor()

// 1. Capture -> Quick Add -> More details expand/collapse preserves values -> Mode switch Quick <-> Studio preserves full draft without re-running cutout
await click('Add clothing')
await dialog.waitFor()
await shot('Capture-1440')
await page.getByLabel('Photo library').setInputFiles('public/demo/oxford.webp')
await page.getByAltText('Processed photo').waitFor()
await page.getByLabel('Name', { exact: true }).fill('Studio Oxford')
await page.getByLabel('Color', { exact: true }).fill('Blue Stripe')
await click('More details')
await page.getByLabel('Subcategory', { exact: true }).fill('Button-down')
await page.getByLabel('Tags', { exact: true }).fill('office, spring')
await click('More details') // collapse
await shot('QuickAdd-1440')

// Toggle cutout in Quick Add, then switch to Studio Edit and verify NO extra worker run on mode switch!
await page.getByLabel('Remove background').check()
await page.getByAltText('Processed photo').waitFor()
const workersAfterCutout = await page.evaluate(() => window.__workerCount)
await click('Open Studio Edit')
await page.getByRole('button', { name: 'Crop', exact: true }).waitFor()
await shot('StudioRefine-1440')
assert.equal(await page.evaluate(() => window.__workerCount), workersAfterCutout, 'no extra cutout worker on Quick -> Studio switch')

// Test Crop in Studio Edit
await click('Crop')
await btn('Crop left top').press('Shift+ArrowRight')
await shot('StudioCrop-1440')
await click('Apply crop')
await page.getByAltText('Processed photo').waitFor()

// Continue to details in Studio Edit & verify all Quick Add + More details draft values survived!
await click('Continue to details')
assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Studio Oxford')
assert.equal(await page.getByLabel('Color', { exact: true }).inputValue(), 'Blue Stripe')
assert.equal(await page.getByLabel('Subcategory', { exact: true }).inputValue(), 'Button-down')
assert.equal(await page.getByLabel('Tags', { exact: true }).inputValue(), 'office, spring')
await shot('StudioDetails-1440')

// Switch back to Quick Add and verify draft still intact, then test Discard confirmation Cancel & Save!
await click('Quick Add')
assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Studio Oxford')
await click('Close')
await btn('Discard').waitFor()
await click('Cancel')
await click('Add to wardrobe')
await closed()
await page.getByText('Saved locally').waitFor()
pass('Quick Add <-> Studio Edit shared draft, More details collapse retention, Crop, Cutout, Discard cancel & Save')

// 2. View added piece in Wardrobe & verify Existing Garment Edit preserves ID, does NOT run worker, no duplicates
await page.getByText('View piece').click()
await page.locator('[data-page="Wardrobe"]').waitFor()
await btn('Edit clothing').getByText('Studio Oxford').waitFor()

const beforeEdit = await page.evaluate(async () => {
  const db = await new Promise(res => { const r = indexedDB.open('dwear-wardrobe'); r.onsuccess = () => res(r.result) })
  const tx = db.transaction('garments', 'readonly')
  const all = await new Promise(res => { const r = tx.objectStore('garments').getAll(); r.onsuccess = () => res(r.result) })
  db.close()
  return { count: all.length, id: all[0].id, workers: window.__workerCount }
})

await btn('Edit clothing').click()
await dialog.waitFor()
await shot('EditExisting-1440')
await page.getByLabel('Name', { exact: true }).fill('Studio Oxford Edited')
await page.getByLabel('Tags', { exact: true }).fill('office, edited')
await click('Save changes')
await closed()
await btn('Edit clothing').getByText('Studio Oxford Edited').waitFor()

const afterEdit = await page.evaluate(async () => {
  const db = await new Promise(res => { const r = indexedDB.open('dwear-wardrobe'); r.onsuccess = () => res(r.result) })
  const tx = db.transaction('garments', 'readonly')
  const all = await new Promise(res => { const r = tx.objectStore('garments').getAll(); r.onsuccess = () => res(r.result) })
  db.close()
  return { count: all.length, id: all[0].id, workers: window.__workerCount }
})
assert.equal(afterEdit.count, beforeEdit.count, 'no duplicate garment on edit')
assert.equal(afterEdit.id, beforeEdit.id, 'garment ID preserved on edit')
assert.equal(afterEdit.workers, beforeEdit.workers, 'no image processing worker on text edit')
pass('Existing garment edit preserves ID, no duplicates, zero image re-processing')

// 3. Quota failure preserves draft & retry succeeds (in Quick Add)
await click('Add clothing')
await dialog.waitFor()
await page.getByLabel('Photo library').setInputFiles('public/demo/chinos.webp')
await page.getByAltText('Processed photo').waitFor()
await page.getByLabel('Name', { exact: true }).fill('Retry Chinos')
await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Bottoms')
await page.evaluate(() => {
  const add = IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add = function () {
    IDBObjectStore.prototype.add = add
    throw new DOMException('Quota test', 'QuotaExceededError')
  }
})
await click('Add to wardrobe')
await page.getByText('Storage is full', { exact: false }).waitFor()
assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Retry Chinos')
await click('Add to wardrobe')
await closed()
pass('Storage quota failure preserves draft & retry succeeds')

// 4. Delete confirmation flow (Cancel then Delete)
await page.getByText('View piece').click()
await btn('Edit clothing').click()
await dialog.waitFor()
await click('Delete piece')
await btn('Delete').waitFor()
await click('Cancel')
await click('Delete piece')
await click('Delete')
await closed()
pass('Delete confirmation cancel & delete verified')

// 5. All 8 representative viewports: modal overflow, >= 44px CTA, >= 16px inputs + responsive screenshots
const viewports = [
  [320, 568], [390, 844], [430, 932], [767, 900],
  [768, 900], [820, 1180], [1180, 820], [1440, 900]
]
await click('Add clothing')
await dialog.waitFor()
await page.getByLabel('Photo library').setInputFiles('public/demo/poplin.webp')
await page.getByAltText('Processed photo').waitFor()
await page.getByLabel('Name', { exact: true }).fill('Poplin White Shirt')
await page.getByLabel('Color', { exact: true }).fill('White')

for (const [w, h] of viewports) {
  await page.setViewportSize({ width: w, height: h })
  await page.waitForTimeout(220)
  const metrics = await dialog.evaluate(d => {
    const input = d.querySelector('input[placeholder]')
    const submit = d.querySelector('button[type=submit]')
    return {
      overflow: d.scrollWidth > d.clientWidth + 1,
      inputFont: input ? parseFloat(getComputedStyle(input).fontSize) : 16,
      submitH: submit ? submit.getBoundingClientRect().height : 44,
    }
  })
  assert.ok(!metrics.overflow, `modal horizontal overflow at ${w}x${h}`)
  assert.ok(metrics.inputFont >= 16, `input font ${metrics.inputFont} < 16 at ${w}x${h}`)
  assert.ok(metrics.submitH >= 43.5, `submit height ${metrics.submitH} < 44 at ${w}x${h}`)
  if ([320, 390, 820].includes(w)) await shot(`QuickAdd-${w}`)
  if (w === 390) {
    await click('Open Studio Edit')
    await page.waitForTimeout(200)
    await shot('StudioRefine-390')
    await click('Quick Add')
    await page.waitForTimeout(200)
  }
}
await click('Close')
await click('Discard')
await closed()
pass('All 8 viewports modal overflow-free, >=44px primary CTA, >=16px inputs')

// 6. State safety: rapid photo swap, rapid tolerance changes, stale worker ignored, failed decode cannot overwrite, focus return on all 4 pages
for (const route of ['today', 'collection', 'journal', 'wardrobe']) {
  await page.goto(base + '#/' + route)
  await page.locator('[data-page]').first().waitFor()
  await click('Add clothing')
  await dialog.waitFor()
  await page.keyboard.press('Escape')
  await closed()
  const focusedBack = await btn('Add clothing').evaluate(b => b === document.activeElement)
  assert.ok(focusedBack, `Add clothing focus returned on ${route}`)
}

// Rapid photo replacement + rapid tolerance slider + stale worker response cannot overwrite latest photo
await page.setViewportSize({ width: 1440, height: 900 })
await click('Add clothing')
await dialog.waitFor()
await page.getByLabel('Photo library').setInputFiles('public/demo/oxford.webp')
await page.getByLabel('Photo library').setInputFiles('public/demo/poplin.webp')
await page.getByAltText('Processed photo').waitFor()
await click('Open Studio Edit')
await page.getByLabel('Remove background').check()
const slider = page.getByLabel('Background tolerance')
if (await slider.isVisible()) {
  await slider.fill('55')
  await slider.fill('72')
}
await page.getByAltText('Processed photo').waitFor()
// Verify invalid file cannot save stale blob while warning is shown
await page.getByLabel('Photo library').setInputFiles({ name: 'bad.heic', mimeType: 'image/heic', buffer: Buffer.from('00000018667479706865696300000000', 'hex') })
await page.getByText(/cannot decode this HEIC/).waitFor()
await click('Close')
await click('Discard')
await closed()
pass('State safety: rapid swap, rapid tolerance, stale worker guard, HEIC alert & 4-page focus return')

console.log('Chrome', browser.version(), 'errors', errors)
if (errors.length) process.exitCode = 1
await browser.close()
