import { describe, expect, it } from 'vitest'
import { VISUAL_REVISION } from '@/data/visual.ts'
import { bbcodeText, buildCardUrl, markdownText, plainName, shareText, SHORT_CODE, shortBuildUrl, type ShareTextInput } from '../shareText.ts'

const ORIGIN = 'https://dofusforge.com'
const ID = '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e'
const url = shortBuildUrl(ORIGIN, 'aB3dE9xQ')
const image = buildCardUrl(ORIGIN, 'fr', ID, '2026-12-01T00:00:00Z')
const input = (name: string): ShareTextInput => ({ url, image, name, classLabel: 'Crâ', levelLabel: 'Niv 200', imageLabel: 'Carte du build' })

// Every address in a pasted text: only our own short link and card may appear.
const addresses = (text: string) => [...text.matchAll(/(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[^\s\]()[]*/gi)].map(m => m[0])

describe('short link and card URLs', () => {
  it('builds the short link and the versioned card the Worker serves', () => {
    expect(url).toBe('https://dofusforge.com/b/aB3dE9xQ')
    expect(image).toBe(`https://dofusforge.com/og/fr/${ID}.png?v=${Date.parse('2026-12-01T00:00:00Z')}-${VISUAL_REVISION}`)
    expect(buildCardUrl(ORIGIN, 'pt-BR', ID, 'not a date')).toBe(`https://dofusforge.com/og/pt/${ID}.png?v=0-${VISUAL_REVISION}`)
  })

  it('matches the server code format: 8 base62 characters', () => {
    for (const ok of ['aB3dE9xQ', '00000000', 'zzzzzzzz']) expect(SHORT_CODE.test(ok)).toBe(true)
    for (const bad of ['aB3dE9x', 'aB3dE9xQZ', 'aB3dE9x-', 'aB3d E9x', 'aB3dE9x/', '']) expect(SHORT_CODE.test(bad)).toBe(false)
  })
})

describe('forum BBCode', () => {
  it('is the bold title, the card linking to the build, then the link', () => {
    expect(bbcodeText(input('Cra Terre'))).toBe(
      `[b]Cra Terre · Crâ Niv 200[/b]\n[url=${url}][img]${image}[/img][/url]\n[url]${url}[/url]`)
  })

  it('cannot open tags from the build name', () => {
    const text = bbcodeText(input('[url=https://evil.example][img]https://evil.example/x.png[/img][/url] [b]'))
    expect(text.split('\n')[0]).toBe('[b](url=evil.example)(img)evil.example/x.png(/img)(/url) (b) · Crâ Niv 200[/b]')
    expect(text.match(/\[url[=\]]/g)).toHaveLength(2)
    expect(text.match(/\[img\]/g)).toHaveLength(1)
    expect(addresses(text).every(a => a === url || a === image)).toBe(true)
  })
})

describe('Reddit / Discord Markdown', () => {
  it('is the title linking to the build, then the card', () => {
    expect(markdownText(input('Cra Terre'))).toBe(`[Cra Terre · Crâ Niv 200](${url})\n[Carte du build](${image})`)
  })

  it('escapes brackets, parentheses, pipes and formatting in the name', () => {
    const text = markdownText(input('Iop [PvP] | (12 AP) *crit* _feu_ ~x~ `y` <z> #1 !img'))
    expect(text.split('\n')[0]).toBe(
      `[Iop \\[PvP\\] \\| \\(12 AP\\) \\*crit\\* \\_feu\\_ \\~x\\~ \\\`y\\\` \\<z\\> \\#1 \\!img · Crâ Niv 200](${url})`)
  })

  it('cannot add its own link, image or mention', () => {
    const text = markdownText(input('x](https://evil.example) ![a](http://evil.example/p.png) www.evil.example @everyone'))
    expect(addresses(text).every(a => a === url || a === image)).toBe(true)
    expect(text).not.toMatch(/(?<!\\)\]\((?!https:\/\/dofusforge\.com\/)/)
    expect(text).toContain('\\@everyone')
  })
})

describe('plain build names', () => {
  it('folds control characters and line breaks into one line', () => {
    expect(plainName('  Fire\n\nIop\u200b\u2028Build \t ')).toBe('Fire Iop Build')
  })

  it('removes web addresses of its own', () => {
    expect(plainName('see https://evil.example or www.evil.example')).toBe('see evil.example or www evil.example')
  })
})

describe('shareText', () => {
  it('copies the bare link for the link format', () => {
    expect(shareText('link', input('A'))).toBe(url)
    expect(shareText('bbcode', input('A'))).toBe(bbcodeText(input('A')))
    expect(shareText('markdown', input('A'))).toBe(markdownText(input('A')))
  })
})
