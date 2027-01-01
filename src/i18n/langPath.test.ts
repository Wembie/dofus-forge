import { describe, expect, it } from 'vitest'
import { langPathPrefix, langPathRootSegment } from './langPath.ts'
import { languagePath } from '@/ui/LanguageSwitcher.tsx'

describe('language paths', () => {
  it('builds localized home paths without trailing slashes', () => {
    expect(`/${langPathRootSegment('es')}`).toBe('/es')
    expect(`/${langPathRootSegment('fr')}`).toBe('/fr')
    expect(`/${langPathRootSegment('pt')}`).toBe('/pt')
    expect(`/${langPathRootSegment('en')}`).toBe('/')
  })

  it('keeps language prefixes for nested routes', () => {
    expect(`/${langPathPrefix('es')}my-builds`).toBe('/es/my-builds')
    expect(`/${langPathPrefix('en')}my-builds`).toBe('/my-builds')
  })

  it('maps the current page to each language without trailing slashes', () => {
    expect(languagePath('fr', '/es/sets/gobball-set')).toBe('/fr/sets/gobball-set')
    expect(languagePath('en', '/es/sets/gobball-set')).toBe('/sets/gobball-set')
    expect(languagePath('pt', '/classes/cra')).toBe('/pt/classes/cra')
    expect(languagePath('es', '/')).toBe('/es')
    expect(languagePath('en', '/fr')).toBe('/')
    expect(languagePath('fr', '/fr/explore')).toBe('/fr/explore')
    expect(languagePath('es', '/espace')).toBe('/es/espace')
    expect(languagePath('en', '/fr/sets/gobball-set/')).toBe('/sets/gobball-set')
    expect(languagePath('es', '/about/')).toBe('/es/about')
  })

  it('replaces the /en prefix too', () => {
    expect(languagePath('es', '/en')).toBe('/es')
    expect(languagePath('fr', '/en/explore')).toBe('/fr/explore')
    expect(languagePath('en', '/en/sets/gobball-set')).toBe('/sets/gobball-set')
  })
})
