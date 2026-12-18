import { describe, expect, it } from 'vitest'
import { GUIDES, guideArticleLd } from './guides.ts'

describe('guide articles', () => {
  it('ties each guide to its localized page, author and real dates', () => {
    const ld = guideArticleLd('damage-guide', 'fr', 'Les dégâts', 'La formule')
    expect(ld).toMatchObject({
      '@type': 'TechArticle',
      '@id': 'https://dofusforge.com/fr/damage-guide#article',
      url: 'https://dofusforge.com/fr/damage-guide',
      mainEntityOfPage: { '@id': 'https://dofusforge.com/fr/damage-guide#webpage' },
      inLanguage: 'fr',
      headline: 'Les dégâts',
      author: { name: 'Wembie', url: 'https://dofusforge.com/u/wembie' },
      publisher: { '@id': 'https://dofusforge.com/#organization' },
    })
  })

  it('never dates a change before the guide existed', () => {
    for (const { published, modified } of Object.values(GUIDES)) {
      expect(published).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(modified >= published).toBe(true)
    }
  })
})
