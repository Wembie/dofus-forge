import { expect, test, type Page } from '@playwright/test'

// The prerendered page is visible before React hydrates it (root.tsx sets the flag).
const hydrated = (page: Page) => page.locator('html[data-hydrated]').waitFor({ state: 'attached' })

test('public routes render and the optimizer runs in the browser with WASM', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))

  const equipmentLoaded = page.waitForResponse(response =>
    response.url().includes('/data/en/equipment.json') && response.ok(),
  )
  await page.goto('en/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'The Forger' })).toBeVisible()
  await equipmentLoaded

  const publicPages = [
    ['en/explore', 'Explore builds'],
    ['en/about', 'About Dofus Forge'],
    ['en/how-to-use', 'How to Use Dofus Forge'],
    ['en/forge-guide', 'The Forger'],
  ] as const
  for (const [route, heading] of publicPages) {
    await page.goto(route, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }

  await page.goto('en/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'The Forger' })).toBeVisible()
  await hydrated(page)

  await page.getByRole('button', { name: 'The Forger' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('radio', { name: 'Iop' }).click()
  await dialog.getByRole('radio', { name: 'Quick' }).click()
  await dialog.getByRole('button', { name: 'Add AP to the order' }).click()
  // Pin an item: every build must wear it. The search is a combobox (its
  // matches drop down as you type), named by its label.
  const itemSearch = dialog.getByRole('combobox', { name: 'Search an item or set…' })
  await itemSearch.fill('wand')
  await itemSearch.press('Enter')
  await expect(dialog.getByText(/goes in Weapon/)).toBeVisible()

  const wasmLoaded = page.waitForResponse(response =>
    /\/wasm\/dofus_forge_optimizer(_simd)?_bg\.wasm/.test(response.url()) && response.ok(),
  )
  await dialog.getByRole('button', { name: 'Light the forge' }).click()
  await wasmLoaded
  await expect(dialog.getByText(/Build #1/)).toBeVisible({ timeout: 60_000 })
  // The best build's pieces are folded; open them to find the pinned one.
  await dialog.getByRole('button', { name: /^Show the \d+ pieces?$/ }).first().click()
  await expect(dialog.getByText(/· pinned/).first()).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('turbo forges with one more Worker that polishes the best builds', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('en/', { waitUntil: 'domcontentloaded' })
  await hydrated(page)
  // The equipment slots replace the loading line once the catalog is in the store;
  // lighting the forge before that only shows the "game data hasn't loaded" notice.
  await page.locator('.workshop-slot').first().waitFor({ timeout: 60_000 })
  await page.getByRole('button', { name: 'The Forger' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Iop' }).click()
  await dialog.getByRole('radio', { name: 'Quick' }).click()
  await dialog.getByRole('button', { name: 'Add AP to the order' }).click()
  const turbo = dialog.getByRole('checkbox', { name: 'Turbo' })
  test.skip(await turbo.isDisabled(), 'no free core for the polisher on this machine')
  await turbo.check()
  await dialog.getByRole('button', { name: 'Light the forge' }).click()
  await expect(dialog.getByText('Turbo: one more thread polishes the best pieces.')).toBeVisible()
  await expect(dialog.getByText(/Build #1/)).toBeVisible({ timeout: 60_000 })
  // Quick searches with 4 Workers; the polisher is the fifth.
  expect(page.workers()).toHaveLength(5)
  const scene = dialog.locator('.forge-scene')
  await expect(scene).not.toHaveClass(/is-stoking/)
  await dialog.getByRole('button', { name: 'Stoke the fire' }).click()
  await expect(scene).toHaveClass(/is-stoking/)
  await expect(scene.locator('.forge-bellows-board')).toHaveCSS('animation-name', 'forge-pump-board')
  await dialog.getByRole('button', { name: 'Temper now' }).click()
  await expect(scene).toHaveClass(/is-tempering/)
  await expect(scene.locator('.forge-anvil-reflection')).toHaveCSS('opacity', '0')
  // The build's pieces come out of the water, then drop into the best result.
  await expect(dialog.locator('.forge-loot-piece img').first()).toBeAttached()
  await expect(dialog.getByRole('heading', { name: 'Forged pieces' })).toBeVisible()
  await expect(dialog.locator('.fg-pieces.is-landing')).toHaveCount(1)
  expect(pageErrors).toEqual([])
})

test('the forge hammer contacts the piece without penetration and emits sparks on impact', async ({ page }) => {
  await page.goto('en/forge-guide', { waitUntil: 'domcontentloaded' })
  await hydrated(page)
  const scene = page.locator('.forge-scene')
  await expect(scene).toBeVisible()
  for (const width of [1440, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(scene).toBeVisible()
    let anvilMatrix: number[] | undefined
    for (const phase of [0, 0.28, 0.4, 0.48, 0.53, 0.54, 0.57, 0.63, 0.72, 0.85, 0.99]) {
      const frame = await scene.evaluate((element, phase) => {
        for (const animation of element.getAnimations({ subtree: true })) {
          animation.pause()
          animation.currentTime = Number(animation.effect!.getTiming().duration) * phase
        }
        const hammer = element.querySelector<SVGGElement>('.forge-hammer')!
        const head = hammer.querySelectorAll('rect')[1]
        const piece = element.querySelector<SVGRectElement>('.forge-piece')!
        const stroke = parseFloat(getComputedStyle(head).strokeWidth) / 2
        const x = head.x.baseVal.value, y = head.y.baseVal.value
        const w = head.width.baseVal.value, h = head.height.baseVal.value
        const face = new DOMPoint(x + w / 2, y + h + stroke).matrixTransform(hammer.getCTM()!)
        const target = new DOMPoint(x + w / 2, piece.y.baseVal.value).matrixTransform(piece.getCTM()!)
        const corners = [[x - stroke, y - stroke], [x + w + stroke, y - stroke], [x - stroke, y + h + stroke], [x + w + stroke, y + h + stroke]]
          .map(([cx, cy]) => new DOMPoint(cx, cy).matrixTransform(hammer.getCTM()!))
        const spark = element.querySelector<SVGGElement>('.forge-spark')!
        const origin = new DOMPoint(0, 0).matrixTransform(spark.querySelector('circle')!.getCTM()!)
        const anvil = element.querySelector<SVGGElement>('.forge-anvil')!.getCTM()!
        return {
          gap: target.y - face.y,
          horizontalGap: target.x - face.x,
          penetration: Math.max(...corners.map(p => p.y)) - target.y,
          top: Math.min(...corners.map(p => p.y)),
          sparks: Number(getComputedStyle(spark).opacity),
          flash: Number(getComputedStyle(element.querySelector('.forge-piece-flash')!).opacity),
          extraSparks: [...element.querySelectorAll('.forge-spark.is-extra')].map(s => Number(getComputedStyle(s).opacity)),
          emissionOffset: Math.abs(origin.x - target.x),
          emissionGap: origin.y - target.y,
          contactHalfWidth: w / 2 * Math.abs(hammer.getCTM()!.a),
          anvil: [anvil.a, anvil.b, anvil.c, anvil.d, anvil.e, anvil.f],
        }
      }, phase)
      expect(frame.penetration, `phase ${phase}, width ${width}`).toBeLessThanOrEqual(0.1)
      expect(frame.top).toBeGreaterThanOrEqual(0)
      anvilMatrix ??= frame.anvil
      expect(frame.anvil).toEqual(anvilMatrix)
      if (phase === 0.54 || phase === 0.57) {
        expect(Math.abs(frame.gap)).toBeLessThan(0.1)
        expect(Math.abs(frame.horizontalGap)).toBeLessThan(0.1)
        if (phase === 0.54) {
          expect(Math.abs(frame.emissionGap)).toBeLessThan(0.1)
          expect(frame.emissionOffset).toBeLessThanOrEqual(frame.contactHalfWidth)
        }
        expect(frame.sparks).toBeGreaterThan(0)
        expect(frame.flash).toBeGreaterThan(0)
        expect(frame.extraSparks.every(opacity => opacity === 0)).toBe(true)
      } else if (phase < 0.54 || phase > 0.74) {
        expect(frame.sparks).toBe(0)
        if (phase < 0.54 || phase > 0.76) expect(frame.flash).toBe(0)
      }
    }
  }
  const discovery = await scene.evaluate(element => {
    element.classList.add('is-discovery')
    for (const animation of element.getAnimations({ subtree: true })) animation.currentTime = Number(animation.effect!.getTiming().duration) * 0.54
    return [...element.querySelectorAll('.forge-spark.is-extra')].map(s => Number(getComputedStyle(s).opacity))
  })
  expect(discovery.length).toBeGreaterThan(0)
  expect(discovery.every(opacity => opacity > 0)).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => scene.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0)
})

test('the tongs dip the hot billet before the splash and lift it out cold', async ({ page }) => {
  await page.goto('en/forge-guide', { waitUntil: 'domcontentloaded' })
  await hydrated(page)
  const scene = page.locator('.forge-scene')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const quench = await scene.evaluate(element => {
    element.classList.add('is-tempering')
    const piece = element.querySelector<SVGRectElement>('.forge-piece')!
    const heat = element.querySelector('.forge-residual-heat')!
    const drip = element.querySelector('.forge-drip')!
    const ring = element.querySelector<SVGEllipseElement>('.forge-drip-ring')!
    const water = element.querySelector('.forge-water')!.getBoundingClientRect()
    const finite = element.getAnimations({ subtree: true }).filter(a => a.effect!.getTiming().iterations === 1)
    for (const animation of finite) animation.pause()
    function frame(ms: number) {
      for (const animation of finite) animation.currentTime = ms
      const tip = new DOMPoint(piece.x.baseVal.value, piece.y.baseVal.value + piece.height.baseVal.value / 2)
        .matrixTransform(piece.getScreenCTM()!)
      const visible = (selector: string) => [...element.querySelectorAll(selector)].some(node => Number(getComputedStyle(node).opacity) > 0)
      const drop = drip.getBoundingClientRect()
      return {
        x: tip.x, y: tip.y, fill: getComputedStyle(piece).fill,
        heatTravel: new DOMMatrix(getComputedStyle(heat).transform).e,
        heatVisible: visible('.forge-residual-heat'), crest: visible('.forge-water-crest'),
        drip: visible('.forge-drip'), ring: visible('.forge-drip-ring'),
        dropX: drop.x + drop.width / 2, dropBottom: drop.bottom,
        steam: visible('.forge-steam'), drops: visible('.forge-drop'), ripple: visible('.forge-ripple'),
      }
    }
    return {
      held: frame(0), carried: frame(330), dipped: frame(555), bead: frame(805),
      impact: frame(878), afterImpact: frame(905), lifted: frame(1050),
      ringCenter: new DOMPoint(ring.cx.baseVal.value, ring.cy.baseVal.value).matrixTransform(ring.getScreenCTM()!).toJSON(),
      water: { left: water.left, right: water.right, top: water.top, bottom: water.bottom },
      steelFill: getComputedStyle(element.querySelector('.forge-hammer rect:nth-child(2)')!).fill,
      hammerStopped: element.querySelector('.forge-hammer')!.getAnimations().every(a => a.playState === 'paused'),
      chipsStopped: [...element.querySelectorAll('.forge-spark')].every(path => path.getAnimations().length === 0),
    }
  })
  const { held, carried, dipped, lifted, bead, impact, afterImpact, water } = quench
  expect(carried.x).toBeGreaterThan(held.x)
  expect(carried.y).toBeLessThan(held.y)
  expect(carried).toMatchObject({ heatVisible: true, heatTravel: 0, steam: false, drops: false, crest: false, ripple: false })
  expect(dipped.x).toBeGreaterThan(water.left)
  expect(dipped.x).toBeLessThan(water.right)
  expect(dipped.y).toBeGreaterThan(water.bottom)
  expect(dipped).toMatchObject({ steam: true, drops: true, crest: true, ripple: true, drip: false })
  expect(dipped.heatTravel).toBeGreaterThan(0)
  expect(dipped.heatTravel).toBeLessThan(34)
  expect(bead.heatTravel).toBeGreaterThan(34)
  expect(bead).toMatchObject({ drip: true, ring: false })
  expect(impact.dropBottom).toBeGreaterThan(bead.dropBottom)
  expect(Math.abs(impact.dropX - quench.ringCenter.x)).toBeLessThan(1)
  expect(Math.abs(impact.dropBottom - quench.ringCenter.y)).toBeLessThan(2)
  expect(afterImpact).toMatchObject({ drip: false, ring: true })
  expect(lifted.y).toBeLessThan(water.top)
  expect(lifted).toMatchObject({ fill: quench.steelFill, heatVisible: false, steam: false, drops: false, ripple: false, ring: false })
  expect(quench.hammerStopped && quench.chipsStopped).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => scene.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0)
  await expect(scene.locator('.forge-piece')).toHaveCSS('fill', quench.steelFill)
  await expect(scene.locator('.forge-tongs')).toHaveCSS('opacity', '1')
  await expect(scene.locator('.forge-residual-heat')).toHaveCSS('opacity', '0')
  await expect(scene.locator('.forge-drip')).toHaveCSS('opacity', '0')
})
