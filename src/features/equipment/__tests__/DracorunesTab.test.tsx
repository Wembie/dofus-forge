// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { DRACORUNE_IDS } from '@/engine/dracorunes.ts'
import { DracorunesTab } from '../DracorunesTab.tsx'

const CLOAK = {
  ankama_id: 50, name: 'Sinistrofu Cloak', level: 200, type: 'Cloak', slot: 'cape',
  effects: [{ stat: 'Earth Damage', min: 11, max: 15 }], set_id: null, image_url: null,
} as AppItem
const rune = (id: number, name: string, icon: number) =>
  ({ ankama_id: id, name, level: 200, type: 'Dracorune', slot: '', effects: [], set_id: null, image_url: `/img/item/${icon}-128.png`, description: `${name} flavor` }) as AppItem

afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
  useDataStore.setState({ dracorunes: new Map() })
})

describe('DracorunesTab', () => {
  it('shows each Dracorune with its icon and name from the Dracorune catalog', () => {
    useBuildStore.setState({ _equipment: [CLOAK], equipped: { cape: CLOAK.ankama_id } })
    useDataStore.setState({ dracorunes: new Map([
      [DRACORUNE_IDS.air, rune(DRACORUNE_IDS.air, 'Emerald Dracorune', 26031)],
      [DRACORUNE_IDS.ebony, rune(DRACORUNE_IDS.ebony, 'Ebony Dracorune', 26036)],
    ]) })
    const { container } = render(<DracorunesTab slotId="cape" />)
    expect(screen.getByText('Emerald Dracorune')).toBeTruthy()
    expect(screen.getByText('Ebony Dracorune')).toBeTruthy()
    const icons = [...container.querySelectorAll('.beta-draco-choice img')].map(img => img.getAttribute('src'))
    expect(icons).toEqual(expect.arrayContaining(['/img/item/26031-128.png', '/img/item/26036-128.png']))
  })

  it('offers no conversion on a piece the game does not magesmith', () => {
    useBuildStore.setState({ _equipment: [{ ...CLOAK, enhanceable: false }], equipped: { cape: CLOAK.ankama_id } })
    const { container } = render(<DracorunesTab slotId="cape" />)
    expect(screen.getByText('runes_block_fixed')).toBeTruthy()
    expect(container.querySelector<HTMLButtonElement>('.beta-draco-apply')!.disabled).toBe(true)
  })

  it('falls back to its own names, without icons, when the catalog has none', () => {
    useBuildStore.setState({ _equipment: [CLOAK], equipped: { cape: CLOAK.ankama_id } })
    const { container } = render(<DracorunesTab slotId="cape" />)
    expect(screen.getByText('beta_draco_air')).toBeTruthy()
    expect(container.querySelectorAll('.beta-draco-choice img')).toHaveLength(0)
  })
})
