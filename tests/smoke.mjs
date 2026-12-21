import assert from 'node:assert/strict'
import { mkdir, readdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const devices = [
  ['desktop', 1440, 900],
  ['ipad-landscape', 1180, 820],
  ['ipad-portrait', 820, 1180],
  ['iphone', 390, 844],
  ['compact', 375, 667],
  ['landscape', 667, 375],
  ['tablet', 1024, 768],
]
const errors = []
const output = '../DWear.local/ProjectArchive/DWear/V0.5.0-C.1/.work/demo'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
// Pages only serves files. Disable Vite's SPA fallback so bad paths cannot pass.
const server = await preview({mode:'guest-test', appType: 'mpa', preview: { host: '127.0.0.1', port: 4173 } })
const base = server.resolvedUrls.local[0]
console.log('Local production preview', base)
const checkPage = async (page, name) => {
  await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())))
  await page.waitForTimeout(560)
  const layout = await page.evaluate(() => {
    const root = document.documentElement
    const required = document.querySelectorAll('header a, header button, h1, main h2, main .circle, main .random, [aria-label="Categories"] button')
    const dots = document.querySelector('[aria-label="Nearby pieces"]')?.getBoundingClientRect()
    const bar = document.querySelector('[aria-label="Categories"]')?.getBoundingClientRect()
    return {
      overlap: !!(dots && bar && dots.height && dots.bottom > bar.top),
      width: root.scrollWidth - innerWidth, height: root.scrollHeight - innerHeight,
      clipped: [...required].filter(el => {
        const r = el.getBoundingClientRect()
        return r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
      }).map(el => el.outerHTML.slice(0, 80))
    }
  })
  assert.deepEqual(layout, {overlap: false, width: 0, height: 0, clipped: []}, name + ' layout ' + JSON.stringify(layout))
  await page.screenshot({ path: output + '/' + name + '.png' })
}
try {
  assert.equal(new URL(base).pathname, '/DWear/')
  for (const [device, width, height] of devices) {
    const touch = device !== 'desktop'
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    page.setDefaultTimeout(4500)
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    page.on('pageerror', err => errors.push(err.message))
    page.on('request', request => {
      if (!request.url().startsWith(base)) errors.push('Outside Pages base: ' + request.url())
    })
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
    const role = (role, name) => page.getByRole(role, { name, exact: true })
    const button = name => role('button', name)
    const click = name => button(name).click()
    const nav = async name => {
      await role('link', name).click()
      await page.locator('nav [aria-current="page"]').filter({hasText:name}).waitFor()
    }
    const current = () => page.locator('section button[aria-pressed="true"]').getAttribute('aria-label')
    const images = () => page.locator('main [aria-live] img').evaluateAll(list => list.map(img => img.alt))
    assert.equal((await page.goto(base)).status(), 200)
    await page.locator('h1').waitFor()
    await checkPage(page, device + '-wardrobe')
    if (device === 'desktop') {
      const assets = ['brand/dwear.png', 'brand/mark.png', ...(await readdir('public/demo')).map(file => 'demo/' + file)]
      await page.evaluate(async paths => {
        await Promise.all(paths.map(path => {
          const img = new Image()
          img.src = new URL(path, document.baseURI).href
          return img.decode()
        }))
      }, assets)
      assert.equal(await page.locator('header img').getAttribute('src'), '/DWear/brand/dwear.png')
      assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), '/DWear/brand/mark.png')
      for (const name of ['Today', 'Journal', 'Wardrobe']) {
        await nav(name)
        const expected = base + '#/' + name.toLowerCase()
        assert.equal(page.url(), expected)
        assert.equal((await page.reload()).status(), 200)
        await page.locator('nav [aria-current="page"]').filter({ hasText: name }).waitFor()
        assert.equal(page.url(), expected)
      }
      console.log('PASS Pages assets:', assets.length, 'images and all three hash routes after reload')
    }
    assert.equal(await current(), 'Harrington Jacket')
    await click('Next piece')
    assert.equal(await current(), 'Chore Jacket')
    await click('Previous piece')
    assert.equal(await current(), 'Harrington Jacket')
    await page.waitForTimeout(570)
    const x = width / 2, y = height / 2
    if (touch) {
      const session = await page.context().newCDPSession(page)
      for (const [type, dx] of [['touchStart', 0], ['touchMove', -25], ['touchMove', -85], ['touchEnd', -85]]) {
        await session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y }] })
      }
      await session.detach()
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x - 115, y, { steps: 8 })
      await page.mouse.up()
    }
    await page.waitForTimeout(100)
    assert.equal(await current(), 'Chore Jacket', device + ' swipe')
    await button('Next piece').press('ArrowLeft')
    assert.equal(await current(), 'Harrington Jacket')
    await click('Tops')
    assert.equal(await current(), 'Fleece Hoodie')
    await click('Bottoms')
    assert.equal(await current(), 'Wide-Leg Trousers')
    await click('Outerwear')
    await click('Previous piece')
    assert.equal(await current(), 'Chore Jacket')
    await click('All')
    if (await button('Show Harrington Jacket').isVisible()) {
      await click('Show Harrington Jacket')
      assert.equal(await current(), 'Harrington Jacket')
    }
    await click('Add clothing')
    await role('dialog', 'Add clothing').waitFor()
    await page.keyboard.press('Escape')
    await click('Menu')
    await page.mouse.click(5, 5)
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await click('Search')
    await page.getByRole('searchbox').fill('denim-unmatched')
    await page.getByText('No matching pieces.').waitFor()
    await page.getByRole('searchbox').fill('oxford')
    await page.getByRole('dialog').getByText('Oxford Shirt').click()
    assert.equal(await current(), 'Oxford Shirt')
    await nav('Today')
    await checkPage(page, device + '-today')
    const before = await images()
    await click('Lock top')
    await click('Random outfit')
    const after = await images()
    assert.equal(before[0], after[0])
    assert.notEqual(before[1], after[1])
    await click('Lock bottom')
    assert.equal(await button('Random outfit').isDisabled(), true)
    await click('Lock top')
    await click('Next top')
    assert.notEqual((await images())[0], before[0])
    await click('Favorite outfit')
    await nav('Journal')
    await page.getByRole('group',{name:'Journal views'}).waitFor()
    await click('Menu')
    await click('Favorite outfits (1)')
    await page.getByRole('dialog').locator('button:has(img)').click()
    assert.equal(await button('Favorite outfit').getAttribute('aria-pressed'), 'true')
    await nav('Wardrobe')
    assert.equal(await current(), 'Oxford Shirt')
    if (await button('Try daily pick 1').isVisible()) {
      await click('Random daily pick 1')
      const pick = await button('Try daily pick 1').locator('img').evaluateAll(list => list.map(img => img.alt))
      await click('Try daily pick 1')
      await button('Random outfit').waitFor()
      assert.deepEqual(await images(), pick)
      await nav('Wardrobe')
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await page.locator('section button[aria-pressed="true"]').evaluate(el => getComputedStyle(el).transitionDuration), '0s')
    await page.close()
    console.log('PASS', device, width, height, touch ? 'touch' : 'mouse')
  }
  assert.deepEqual(errors, [])
  console.log('PASS console, runtime and HTTP checks')
} finally {
  await browser.close()
  await server.close()
}
