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
    expect(languagePath('fr', 'es', '/es/sets/gobball-set')).toBe('/fr/sets/gobball-set')
    expect(languagePath('en', 'es', '/es/sets/gobball-set')).toBe('/sets/gobball-set')
    expect(languagePath('pt', 'en', '/classes/cra')).toBe('/pt/classes/cra')
    expect(languagePath('es', 'en', '/')).toBe('/es')
    expect(languagePath('en', 'fr', '/fr')).toBe('/')
    expect(languagePath('fr', 'fr', '/fr/explore')).toBe('/fr/explore')
    expect(languagePath('es', 'en', '/espace')).toBe('/es/espace')
    expect(languagePath('en', 'fr', '/fr/sets/gobball-set/')).toBe('/sets/gobball-set')
    expect(languagePath('es', 'en', '/about/')).toBe('/es/about')
  })
})
