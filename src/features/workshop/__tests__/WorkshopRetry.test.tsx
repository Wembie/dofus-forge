// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Hammer } from 'lucide-react'
import '@/test/i18n.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { WorkshopBar } from '../WorkshopBar.tsx'

const noop = () => {}
const renderBar = () => render(
  <WorkshopBar onForge={noop} onCompare={noop} compareActive={false} onPublish={noop} publishLabel="publish" PublishIcon={Hammer} onIdentity={noop} onShare={noop} />,
)

afterEach(() => { cleanup(); useDataStore.setState({ error: null, loading: false }) })

describe('catalog error in the workshop heading', () => {
  it('offers a retry that reloads the catalog', () => {
    const retry = vi.fn(async () => {})
    useDataStore.setState({ error: 'Error: 503', loading: false, retry })
    renderBar()
    expect(screen.getByRole('alert').textContent).toBe('error_loading')
    fireEvent.click(screen.getByText('workshop_retry'))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('has no retry while the catalog is fine', () => {
    renderBar()
    expect(screen.queryByText('workshop_retry')).toBeNull()
  })
})
