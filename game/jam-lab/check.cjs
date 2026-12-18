const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const page = await browser.newPage({
      viewport: { width: 1100, height: 700 },
    })
    const errors = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e)
    })
    await page.goto(
      require('url').pathToFileURL(require('path').resolve('dist/index.html'))
        .href,
    )
    const shot = async (name) => {
      await page.waitForTimeout(200)
      await page.screenshot({ path: 'dist/' + name + '.png' })
    }
    const wait = (mode) =>
      page.waitForSelector('body[data-mode="' + mode + '"]', { timeout: 16000 })
    await wait('title')
    await shot('opening')
    await page.click('#duet')
    await wait('duet')
    await page.click('#mother')
    await page.click('#reset')
    await page.click('#help')
    await page.waitForSelector('text=Call Mother next')
    await page.click('#leave')
    await page.click('#duet')
    for (const [i, route] of ['112', '11122', '1112222'].entries()) {
      await page.waitForSelector(
        'text=' + ['First echo', 'Undertow', 'Two hearts'][i],
      )
      if (i === 2) {
        await shot('duet')
        await page.setViewportSize({ width: 390, height: 844 })
        await shot('duet-mobile')
        await page.setViewportSize({ width: 1100, height: 700 })
      }
      for (const k of route) await page.keyboard.press(k)
    }
    await wait('coda')
    await page.waitForSelector('text=Perfect harmony')
    await page.click('#duet')
    await page.keyboard.press('Escape')
    await wait('title')
    await page.click('#go')
    const u = 700 / 7.3
    let level = 0
    for (const [dx, dy, route] of [
      [-1.04, -0.03, '2345'],
      [-1.38, -1, '234256'],
      [1.69, 1.04, '2345246748'],
    ]) {
      await wait('turn')
      level++
      if (level === 1) await shot('turn')
      await page.mouse.move(550, 350)
      await page.mouse.down()
      await page.mouse.move(550 + dx * u, 350 + dy * u)
      await page.mouse.up()
      await wait('trace')
      if (level === 1) {
        await page.mouse.click(550 - 0.9 * u, 357 - 0.69 * u)
        await page.waitForSelector('text=1 / 4 lines')
        await page.click('#reset')
      }
      await shot('trace' + level)
      if (level === 2) {
        for (const k of '25') await page.keyboard.press(k)
        await page.waitForSelector('text=That cuts off a star.')
        await page.click('#reset')
        await page.click('#reset')
      }
      for (const k of route) await page.keyboard.press(k)
      await wait('cross')
    }
    await wait('end')
    await shot('ending')
    await page.click('#go')
    await wait('intro')
    await page.mouse.click(400, 300)
    await wait('turn')
    await page.click('#help')
    await page.setViewportSize({ width: 390, height: 844 })
    await shot('mobile')
    assert.deepEqual(errors, [])
    console.log('Three turns, three charts, undo, ending and replay passed')
  } finally {
    await browser.close()
  }
})()
