// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import '@/test/i18n.ts'
import { DOFUS_CLASSES } from '@/engine/types.ts'
import type { StatBlock } from '@/engine/types.ts'
import { ExportCard, type ExportData } from '../ExportCard.tsx'

const sheet = (over: Partial<ExportData> = {}) => render(
  <ExportCard name="Build" classLabel="Iop" classSlug="iop" level={200} gender="male" equipped={{}} stats={{ unknownStats: {} } as StatBlock} {...over} />,
).container.querySelector<HTMLElement>('.export-sheet')!

afterEach(cleanup)

describe('ExportCard', () => {
  it('uses a portrait that exists for every class and gender', () => {
    const missing: string[] = []
    for (const classSlug of DOFUS_CLASSES) for (const gender of ['male', 'female'] as const) {
      const src = sheet({ classSlug, gender }).querySelector('img[src*="data/classes/"]')!.getAttribute('src')!
      if (!existsSync(join(process.cwd(), 'public', src))) missing.push(src)
      cleanup()
    }
    expect(missing).toEqual([])
  })
})
