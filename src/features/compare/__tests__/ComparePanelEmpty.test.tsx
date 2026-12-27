// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import '@/test/i18n.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useCompareStore } from '@/store/compareStore.ts'
import { ComparePanel } from '../ComparePanel.tsx'

const original = { build: useBuildStore.getState(), compare: useCompareStore.getState() }
afterEach(() => {
  cleanup()
  useBuildStore.setState(original.build, true)
  useCompareStore.setState(original.compare, true)
})

describe('ComparePanel empty state', () => {
  it('asks for a class when the player has none yet', () => {
    useBuildStore.setState({ stats: null })
    useCompareStore.setState({ statsB: null })
    render(<ComparePanel />)
    expect(screen.getByText('cmp_none_title')).toBeTruthy()
    expect(screen.getByText('cmp_none_body')).toBeTruthy()
    expect(screen.queryByText('cmp_pin_current')).toBeNull()
  })

  it('with a class picked, asks only for the reference build and shows the current one', () => {
    useBuildStore.setState({ stats: {} as never, selectedClass: 'iop', level: 200, buildName: 'Mi Iop' })
    useCompareStore.setState({ statsB: null })
    render(<ComparePanel />)
    expect(screen.queryByText('cmp_none_body')).toBeNull()
    expect(screen.getByText('quickfix_cmp_need_ref_title')).toBeTruthy()
    expect(screen.getByText('quickfix_cmp_need_ref_body')).toBeTruthy()
    expect(screen.getByText('Mi Iop')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'cmp_pin_current' })).toBeTruthy()
  })
})
