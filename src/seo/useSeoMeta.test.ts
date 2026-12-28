import { describe, expect, it } from 'vitest'
import { seoTags, serialize, siteJsonLd } from './useSeoMeta.ts'

type Node = Record<string, unknown>
const graph = (data: ReturnType<typeof siteJsonLd>) => data['@graph'] as Node[]
const byType = (nodes: Node[], type: string) => nodes.find(n => n['@type'] === type)

describe('site JSON-LD', () => {
  it('describes the home page in its own language with the web application', () => {
    const tags = seoTags('es')
    const nodes = graph(siteJsonLd(tags, true))
    const app = byType(nodes, 'WebApplication')!
    expect(app.url).toBe('https://dofusforge.com/es')
    expect(app.inLanguage).toBe('es')
    expect(app.description).toBe(tags.description)
    expect(app.image).toBe(tags.image)
    expect(byType(nodes, 'WebPage')).toMatchObject({
      '@id': 'https://dofusforge.com/es#webpage',
      inLanguage: 'es',
      isPartOf: { '@id': 'https://dofusforge.com/#website' },
      about: { '@id': 'https://dofusforge.com/#app' },
    })
  })

  it('keeps the shared entities and leaves the application off other pages', () => {
    const tags = seoTags('fr', '/sets')
    const nodes = graph(siteJsonLd(tags, false))
    expect(nodes.map(n => n['@type'])).toEqual(['Organization', 'WebSite', 'WebPage'])
    expect(byType(nodes, 'WebSite')).toMatchObject({ publisher: { '@id': 'https://dofusforge.com/#organization' } })
    expect(byType(nodes, 'WebPage')).toMatchObject({ url: tags.canonical, name: tags.title, inLanguage: 'fr' })
  })

  it('never lets data close the script element', () => {
    expect(serialize({ name: '</script><b>' })).not.toContain('<')
  })
})

describe('og:locale', () => {
  it('names each page language, Brazilian Portuguese for /pt', () => {
    expect(seoTags('en').ogLocale).toBe('en_US')
    expect(seoTags('es').ogLocale).toBe('es_ES')
    expect(seoTags('fr').ogLocale).toBe('fr_FR')
    expect(seoTags('pt').ogLocale).toBe('pt_BR')
  })
})
