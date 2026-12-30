import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PREPARE_SQL, checkSql, copiedRows } from '../restore-backup.ts'

// Shape of `pg_restore --data-only --file`.
const script = [
  "SET row_security = off;",
  'COPY public.builds (id, name) FROM stdin;',
  '1\tCOPY public.fake (id) FROM stdin;',
  '2\tline one\\nline two',
  '\\.',
  '',
  'COPY public.follows (a, b) FROM stdin;',
  '\\.',
  "SELECT pg_catalog.setval('public.tags_id_seq', 9, true);",
  '',
].join('\n')

describe('restore-backup', () => {
  it('counts the rows of every table, empty ones included', () => {
    expect([...copiedRows(script)]).toEqual([['public.builds', 2], ['public.follows', 0]])
  })

  it('checks each table against the dump inside the transaction', () => {
    const sql = checkSql(copiedRows(script))
    expect(sql).toContain('(select count(*) from public.builds) <> 2')
    expect(sql).toContain('(select count(*) from public.follows) <> 0')
  })

  it('turns triggers off and refuses a project with accounts before it empties anything', () => {
    const at = ['session_replication_role = replica', 'from auth.users', 'raise exception', "'truncate '"].map(s => PREPARE_SQL.indexOf(s))
    expect(at.every(i => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('is what the backup guide documents', () => {
    const guide = readFileSync(join(__dirname, '..', '..', 'docs', 'DATABASE.md'), 'utf8')
    const backups = guide.slice(guide.indexOf('\n## Backups'))
    expect(backups).toContain('node scripts/restore-backup.ts backup.dump')
    expect(backups).not.toMatch(/^pg_restore .*--disable-triggers/m)
  })
})
