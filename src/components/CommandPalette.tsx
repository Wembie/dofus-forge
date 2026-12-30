import { useEffect, useId, useRef, useState, type ElementType } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Search, CornerDownLeft } from 'lucide-react'
import { normalizeSearch } from '@/ui/normalize.ts'
import { useFocusTrap } from '@/ui/useFocusTrap.ts'

export type Command = {
  key:       string
  label:     string
  Icon:      ElementType
  onRun:     () => void
  disabled?: boolean
}

const OPEN_EVENT = 'forge:open-palette'

/** Opens the mounted palette, for a visible header button next to the shortcut. */
export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

/** Ctrl/Cmd+K power-user shortcut — a flat list of the same actions already
 * reachable through the header/menu buttons, just faster to reach without
 * hunting through toolbars. Each page passes its own relevant command set;
 * this component owns nothing except the open/search/keyboard-nav state. */
export function CommandPalette({ commands }: { commands: Command[] }) {
  const { t } = useTranslation()
  const [open, setOpen]     = useState(false)
  const [query, setQuery]   = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef  = useRef<HTMLDivElement>(null)
  const listId   = useId()
  useFocusTrap(panelRef, open, () => setOpen(false))

  const filtered = query.trim() === ''
    ? commands
    : commands.filter(c => normalizeSearch(c.label).includes(normalizeSearch(query.trim())))

  useEffect(() => {
    function onGlobalKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(o => !o)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onGlobalKey)
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => {
      window.removeEventListener('keydown', onGlobalKey)
      window.removeEventListener(OPEN_EVENT, onOpen)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  useEffect(() => {
    setActive(0)
    const scroller = listRef.current?.parentElement
    if (scroller) scroller.scrollTop = 0
  }, [query])

  if (!open) return null

  function run(cmd: Command) {
    if (cmd.disabled) return
    setOpen(false)
    cmd.onRun()
  }

  function select(i: number) {
    const next = Math.max(0, Math.min(i, filtered.length - 1))
    setActive(next)
    listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); select(active + 1); return }
    if (e.key === 'ArrowUp')   { e.preventDefault(); select(active - 1); return }
    if (e.key === 'Enter' && filtered[active]) { e.preventDefault(); run(filtered[active]) }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center pt-[12vh] px-4"
      style={{ background: 'rgb(10 13 19 / 0.7)' }}
      onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('command_palette_title')}
        tabIndex={-1}
        className="w-full max-w-lg rounded-frame overflow-hidden flex flex-col focus:outline-none"
        style={{ background: 'var(--surface)', border: '1px solid var(--line)', boxShadow: '0 12px 40px rgb(0 0 0 / 0.3)' }}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: '1px solid var(--metal-edge)' }}>
          <Search size={15} style={{ color: 'var(--ink-faint)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('command_palette_placeholder')}
            aria-label={t('command_palette_placeholder')}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
            className="flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--ink)' }}
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--surface-void)', border: '1px solid var(--metal-edge)', color: 'var(--ink-faint)' }}>Esc</kbd>
        </div>

        <div className="max-h-[50vh] overflow-y-auto py-1.5">
          {filtered.length === 0 && (
            <p className="text-xs text-center py-6" style={{ color: 'var(--ink-faint)' }}>{t('command_palette_empty')}</p>
          )}
          <div ref={listRef} id={listId} role="listbox" aria-label={t('command_palette_title')}>
            {filtered.map((cmd, i) => (
              <button
                key={cmd.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                disabled={cmd.disabled}
                onClick={() => run(cmd)}
                onMouseMove={() => setActive(i)}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-left text-[14px] transition-colors disabled:opacity-30"
                style={i === active
                  ? { background: 'var(--hover)', color: 'var(--text)' }
                  : { color: 'var(--muted)' }}
              >
                <cmd.Icon size={14} />
                <span className="flex-1">{cmd.label}</span>
                {i === active && <CornerDownLeft size={12} style={{ color: 'var(--muted)' }} />}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
