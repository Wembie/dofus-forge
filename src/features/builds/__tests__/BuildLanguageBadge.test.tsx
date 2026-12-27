// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import { BuildLanguageBadge } from '../BuildLanguageBadge.tsx'
import { buildLanguageFromLocale, parseBuildLanguage } from '../buildLanguage.ts'

afterEach(cleanup)

describe('build language', () => {
  it('shows the code with a spoken label', () => {
    const { container } = render(<BuildLanguageBadge language="fr" />)
    expect(container.textContent).toContain('FR')
    expect(screen.getByText('build_lang_badge_fr').className).toBe('sr-only')
  })

  it('shows nothing for an unknown or missing language', () => {
    expect(render(<BuildLanguageBadge language={null} />).container.innerHTML).toBe('')
    expect(render(<BuildLanguageBadge language="de" />).container.innerHTML).toBe('')
  })

  it('maps site locales to build languages', () => {
    expect(buildLanguageFromLocale('pt-BR')).toBe('pt')
    expect(buildLanguageFromLocale('ES')).toBe('es')
    expect(buildLanguageFromLocale('de')).toBe('en')
    expect(buildLanguageFromLocale(undefined)).toBe('en')
    expect(parseBuildLanguage('fr')).toBe('fr')
    expect(parseBuildLanguage('FR')).toBeNull()
  })
})
