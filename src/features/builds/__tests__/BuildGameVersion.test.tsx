// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import i18n from '@/test/i18n.ts'
import { BuildGameVersion } from '../BuildGameVersion.tsx'

const translations = Object.fromEntries(['es', 'en', 'fr', 'pt'].map(lang => {
  const resource = JSON.parse(readFileSync(join(__dirname, '../../../../public/locales', lang, 'translation.json'), 'utf8'))
  i18n.addResourceBundle(lang, 'translation', resource)
  return [lang, resource]
}))
afterEach(cleanup)

describe('build game version metadata', () => {
  it.each(['es', 'en', 'fr', 'pt'])('distinguishes original and saved versions in %s', async lang => {
    await i18n.changeLanguage(lang)
    render(<BuildGameVersion build={{ created_game_version: '3.7.12.12', game_version: '3.8.0.0' }} />)
    expect(screen.getByText(translations[lang].build_game_created.replace('{{version}}', '3.7.12.12'))).toBeTruthy()
    expect(screen.getByText(translations[lang].build_game_saved.replace('{{version}}', '3.8.0.0'))).toBeTruthy()
  })

  it('does not repeat an unchanged version', async () => {
    await i18n.changeLanguage('en')
    const { container } = render(<BuildGameVersion build={{ created_game_version: '3.7.12.12', game_version: '3.7.12.12' }} />)
    expect(container.textContent).toBe('Created in Dofus 3.7.12.12')
  })

  it('explains a legacy origin without borrowing the current catalog version', async () => {
    await i18n.changeLanguage('en')
    render(<BuildGameVersion build={{ game_version: '3.6.0.0' }} />)
    expect(screen.getByText('Creation version not recorded')).toBeTruthy()
    expect(screen.getByText('Last saved: Dofus 3.6.0.0')).toBeTruthy()
  })

  it('handles missing metadata from older cached rows', async () => {
    await i18n.changeLanguage('en')
    const { container } = render(<BuildGameVersion build={{}} compact />)
    expect(container.textContent).toBe('Creation version not recorded')
  })

  it('keeps cards concise, using the last saved version only when origin is unknown', async () => {
    await i18n.changeLanguage('en')
    const { container, rerender } = render(<BuildGameVersion build={{ created_game_version: '3.7.12.12', game_version: '3.8.0.0' }} compact />)
    expect(container.textContent).toBe('Created in Dofus 3.7.12.12')
    rerender(<BuildGameVersion build={{ created_game_version: null, game_version: '3.8.0.0' }} compact />)
    expect(container.textContent).toBe('Last saved: Dofus 3.8.0.0')
  })
})
