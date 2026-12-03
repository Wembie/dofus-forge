import { chromium } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

mkdirSync('temp', { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } })
  const page = await context.newPage()
  async function openEditor(slot) {
    await page.locator('.beta-tabs button').first().click()
    const label = await page.waitForFunction(async slot => {
      const b = (await import('/tools/beta/buildStore.ts')).useBuildStore.getState()
      const data = (await import('/src/store/dataStore.ts')).useDataStore.getState()
      const name = data.equipment.find(item => item.ankama_id === b.equipped[slot])?.name
      return [...document.querySelectorAll('.workshop-slot.has-item')].find(el => el.getAttribute('aria-label')?.endsWith(': ' + name))?.getAttribute('aria-label')
    }, slot)
    const piece = page.getByRole('button', { name: await label.jsonValue(), exact: true })
    await piece.focus(); await page.keyboard.press('r')
    await page.getByRole('tab', { name: /^Draco/i }).click()
    await page.locator('.beta-dracos').waitFor()
  }
  async function closeEditor() {
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  const errors = [], cloud = []
  page.on('pageerror', error => errors.push(String(error)))
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType()) && !['localhost', '127.0.0.1'].includes(new URL(request.url()).hostname)) cloud.push(request.url())
  })
  await page.goto('http://127.0.0.1:5188/beta')
  await page.locator('.beta-class select').selectOption('iop')
  await page.locator('.beta-header select').selectOption('en')
  await page.waitForFunction(async () => (await import('/src/store/dataStore.ts')).useDataStore.getState().lang === 'en' && !(await import('/src/store/dataStore.ts')).useDataStore.getState().loading)
  assert.equal(await page.locator('.beta-tabs button').count(), 4)
  assert.equal(await page.locator('.beta-dracos').count(), 0)
  const fixture = await page.evaluate(async () => {
    const { useBuildStore } = await import('/tools/beta/buildStore.ts')
    const b = useBuildStore.getState()
    const hat = b._equipment.find(it => it.slot === 'hat' && it.level >= 190 && it.effects.some(e => e.stat === 'Strength' && e.min > 0) && !it.effects.some(e => ['Agility', 'Air Damage'].includes(e.stat)))
    if (!hat) throw new Error('Missing real beta hat for conversion: ' + JSON.stringify({ count: b._equipment.length, sample: b._equipment.filter(it => it.slot === 'hat').slice(0, 2) }))
    b.equipItem('hat', hat.ankama_id); b.setRune('hat', 'Strength', 10)
    return { id: hat.ankama_id, strength: useBuildStore.getState().stats.strength }
  })
  await openEditor('hat')
  assert.equal(await page.getByRole('tab').count(), 3)
  await page.locator('.beta-draco-help summary').click()
  assert.equal(await page.locator('.beta-draco-help li').count(), 4)
  assert.match(await page.locator('.beta-draco-help').innerText(), /simulation tool/)
  await page.locator('.beta-draco-help summary').click()
  const air = page.locator('.beta-draco-choices input[value="air"]')
  assert.equal(await page.locator('.beta-draco-choices input').count(), 6)
  await air.focus(); await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('.beta-draco-choices input:checked').inputValue(), 'ivory')
  await air.check()
  await page.locator('.beta-dracos .beta-controls select').first().selectOption('earth')
  assert.equal(await page.locator('.beta-draco-apply').isEnabled(), true)
  await page.waitForFunction(() => [...document.querySelectorAll('.beta-dracos img')].every(img => img.complete))
  await page.locator('.runes-dialog').screenshot({ path: 'temp/beta-dracorunes-desktop.png' })
  const accessibility = await new AxeBuilder({ page }).include('.runes-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  assert.deepEqual(accessibility.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [])
  await page.evaluate(() => document.documentElement.classList.add('light'))
  const lightAccessibility = await new AxeBuilder({ page }).include('.runes-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  assert.deepEqual(lightAccessibility.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [])
  await page.locator('.beta-dracos').screenshot({ path: 'temp/beta-dracorunes-mineral.png' })
  await page.evaluate(() => document.documentElement.classList.remove('light'))
  await page.locator('.beta-draco-apply').click()
  await page.locator('.beta-draco-applied').waitFor()
  assert.equal(await page.getByRole('tab').nth(0).isDisabled(), true)
  assert.equal(await page.getByRole('tab').nth(1).isDisabled(), true)
  assert.equal(await page.locator('.beta-draco-choices input').count(), 0)
  await page.locator('.beta-dracos').screenshot({ path: 'temp/beta-dracorunes-applied.png' })
  await page.locator('.beta-draco-actions button').click()
  assert.equal(await page.evaluate(async () => (await import('/tools/beta/buildStore.ts')).useBuildStore.getState().stats.strength), fixture.strength)
  assert.equal(await page.getByRole('tab').nth(0).isEnabled(), true)
  await closeEditor()
  await page.evaluate(async () => {
    const { useBuildStore } = await import('/tools/beta/buildStore.ts')
    const b = useBuildStore.getState(); b.equipItem('ring1', 12104)
  })
  await openEditor('ring1')
  assert.match(await page.locator('.beta-draco-incompatible').innerText(), /Dracorune impossible/)
  assert.equal(await page.locator('.beta-draco-apply').isDisabled(), true)
  await closeEditor(); await openEditor('hat')
  await air.check()
  await page.locator('.beta-dracos .beta-controls select').first().selectOption('earth')
  await page.evaluate(async () => (await import('/tools/beta/buildStore.ts')).useBuildStore.getState().setRune('hat', 'Agility', 10))
  assert.match(await page.locator('.beta-draco-incompatible').innerText(), /in-game check/)
  assert.equal(await page.locator('.beta-draco-apply').isDisabled(), true)
  await page.evaluate(async () => (await import('/tools/beta/buildStore.ts')).useBuildStore.getState().clearRune('hat', 'Agility'))
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.runes-dialog').screenshot({ path: 'temp/beta-dracorunes-mobile.png' })
  await closeEditor()
  for (const lang of ['es', 'fr', 'pt', 'en']) {
    await page.locator('.beta-header select').selectOption(lang)
    await page.waitForFunction(async lang => (await import('/src/store/dataStore.ts')).useDataStore.getState().lang === lang && !(await import('/src/store/dataStore.ts')).useDataStore.getState().loading, lang)
    await openEditor('hat')
    assert.equal(await page.locator('.beta-dracos').innerText().then(text => /beta_draco_|beta_ebony_/.test(text)), false)
    await closeEditor()
  }
  await page.setViewportSize({ width: 1440, height: 1100 })
  for (const kind of ['earth', 'fire', 'water', 'air', 'ivory', 'ebony']) {
    const choice = await page.evaluate(async kind => {
      const { useBuildStore } = await import('/tools/beta/buildStore.ts')
      const { dracoruneOptions } = await import('/tools/beta/forgeCatalog.ts')
      const { transformDracorune } = await import('/tools/beta/dracorunes.ts')
      const b = useBuildStore.getState(); b.reset(); b.setClass('iop')
      for (const item of b._equipment.filter(it => it.slot === 'hat')) for (const rune of dracoruneOptions([kind])) {
        if (!transformDracorune(item, {}, rune)) continue
        b.equipItem('hat', item.ankama_id)
        return { rune, stats: useBuildStore.getState().stats }
      }
      throw new Error('No real conversion fixture for ' + kind)
    }, kind)
    await openEditor('hat')
    await page.locator('.beta-draco-choices input[value="' + kind + '"]').check()
    if (choice.rune.kind !== 'ebony') await page.locator('.beta-dracos .beta-controls select').first().selectOption(choice.rune.from)
    if (choice.rune.kind === 'ivory') await page.locator('.beta-dracos .beta-controls select').nth(1).selectOption(choice.rune.to)
    assert.equal(await page.locator('.beta-draco-apply').isEnabled(), true, kind)
    await page.locator('.beta-draco-apply').click()
    await page.locator('.beta-draco-applied').waitFor()
    await page.locator('.beta-draco-actions button').click()
    assert.deepEqual(await page.evaluate(async () => (await import('/tools/beta/buildStore.ts')).useBuildStore.getState().stats), choice.stats, 'Restores the real item after ' + kind)
    await closeEditor()
  }
  const primordial = await page.evaluate(async () => {
    const { useBuildStore } = await import('/tools/beta/buildStore.ts')
    const { passiveBonus } = await import('/tools/beta/passives.ts')
    const b = useBuildStore.getState(); b.reset(); b.setClass('iop')
    const set = b._sets.find(set => set.ankama_id === 1122)
    b.equipMultiple(set.items.slice(0, 2).map(id => { const item = b._equipment.find(it => it.ankama_id === id); return { slot: item.slot === 'ring' ? 'ring1' : item.slot, ankama_id: id } }))
    const without = useBuildStore.getState().stats.critChance
    b.setPassive('739.0', 3)
    const bonus = passiveBonus(Object.values(useBuildStore.getState().equipped), useBuildStore.getState().passives)
    b.equipItem('dofus1', 739)
    const withDofus = useBuildStore.getState().stats.critChance
    const withBonus = passiveBonus(Object.values(useBuildStore.getState().equipped), useBuildStore.getState().passives)
    b.unequipItem('dofus1')
    return { without, withDofus, bonus, withBonus }
  })
  assert.equal(primordial.without, 30); assert.equal(primordial.withDofus, 30)
  assert.deepEqual(primordial.bonus, { finalDamagePercent: 3 }); assert.deepEqual(primordial.withBonus, primordial.bonus)
  await page.locator('.beta-tabs button').first().click()
  await page.locator('.beta-stats .view-switch').waitFor()
  assert.equal(await page.locator('.beta-stats .view-count').innerText(), '1')
  await page.locator('.beta-stats .view-switch [role="radio"]').nth(1).click()
  assert.equal(await page.locator('.stats-panel header .view-tag, .stats-panel header span').count() > 0, true)
  assert.match(await page.locator('[data-tool="passives"]').innerText(), /Turquoise Dofus/)
  const weaponName = await page.evaluate(async () => {
    const { useBuildStore, applyDracorune } = await import('/tools/beta/buildStore.ts')
    const { canTransformWeapon } = await import('/src/features/equipment/runeRules.ts')
    const { transformDracorune } = await import('/tools/beta/dracorunes.ts')
    const { dracoruneOptions } = await import('/tools/beta/forgeCatalog.ts')
    const b = useBuildStore.getState(); b.reset(); b.setClass('iop')
    for (const item of b._equipment.filter(it => it.slot === 'weapon' && canTransformWeapon(it))) for (const rune of dracoruneOptions(['air', 'earth', 'fire', 'water'])) {
      if (!transformDracorune(item, {}, rune)) continue
      b.equipItem('weapon', item.ankama_id); applyDracorune('weapon', rune)
      return item.name
    }
    throw new Error('Missing a real neutral weapon for the Dracorune exception')
  })
  const weaponButton = page.getByRole('button', { name: 'Weapon: ' + weaponName, exact: true })
  await weaponButton.focus(); await page.keyboard.press('r')
  await page.locator('.beta-draco-weapon').waitFor()
  await page.locator('.beta-draco-weapon .runes-elements button.fire').click()
  await page.locator('.beta-draco-weapon .runes-ratios button').filter({ hasText: '68 %' }).click()
  assert.deepEqual(await page.evaluate(async () => (await import('/tools/beta/buildStore.ts')).useBuildStore.getState().weaponTransforms.weapon), { element: 'fire', ratio: 68 })
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('dialog').count(), 0)
  assert.deepEqual(errors, []); assert.deepEqual(cloud, [])
  console.log('Dracorune UX passed: item smithmagic tabs, locked converted item, instructions, keyboard, six rune choices, preview, apply/restore, restrictions, neutral weapon exception, 320/390px, four locales, axe and Tiama/Turquoise deduplication. Captures: temp/beta-dracorunes-*.png')
} finally { await browser.close() }
