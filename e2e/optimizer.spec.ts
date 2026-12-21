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
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const quench = await scene.evaluate(element => {
    element.classList.add('is-tempering')
    const piece = element.querySelector('.forge-piece')!
    const steam = [...element.querySelectorAll('.forge-steam')]
    const animations = element.getAnimations({ subtree: true })
    const finite = animations.filter(animation => {
      const target = (animation.effect as KeyframeEffect).target as Element
      return target.matches('.forge-piece, .forge-steam')
    })
    const timings = finite.map(animation => animation.effect!.getTiming().iterations)
    for (const animation of finite) { animation.pause(); animation.currentTime = 250 }
    const warmFill = getComputedStyle(piece).fill
    const visibleSteam = steam.some(path => Number(getComputedStyle(path).opacity) > 0)
    for (const animation of finite) animation.currentTime = 1200
    return {
      finiteCount: finite.length,
      timings,
      visibleSteam,
      warmFill,
      coldFill: getComputedStyle(piece).fill,
      steelFill: getComputedStyle(element.querySelector('.forge-hammer rect:nth-child(2)')!).fill,
      steamFinished: steam.every(path => Number(getComputedStyle(path).opacity) === 0),
      hammerStopped: element.querySelector('.forge-hammer')!.getAnimations().length === 0,
      chipsStopped: [...element.querySelectorAll('.forge-spark')].every(path => path.getAnimations().length === 0),
    }
  })
  expect(quench.finiteCount).toBe(4)
  expect(quench.timings.every(iterations => iterations === 1)).toBe(true)
  expect(quench.visibleSteam).toBe(true)
  expect(quench.warmFill).not.toBe(quench.coldFill)
  expect(quench.coldFill).toBe(quench.steelFill)
  expect(quench.steamFinished).toBe(true)
  expect(quench.hammerStopped && quench.chipsStopped).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => scene.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0)
})
