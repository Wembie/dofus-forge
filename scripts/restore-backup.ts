/**
 * Loads a nightly dump (.github/workflows/db-backup.yml) into a NEW Supabase
 * project where supabase/schema.sql has already run. Steps: docs/DATABASE.md,
 * "Backups". Needs psql and pg_restore of the dump's Postgres version or newer.
 *
 *   DB_URL='postgresql://...' node scripts/restore-backup.ts backup.dump
 *
 * Everything goes in one transaction: a failure, or a table that ends with
 * other rows than the dump has, leaves the project as it was. A plain
 * `pg_restore --data-only` cannot do this: the dump is not ordered by foreign
 * key, the triggers would reset counters and create empty profiles, and
 * schema.sql already fills the catalog tables. --disable-triggers needs a
 * superuser, which Supabase's postgres role is not.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Skips triggers and foreign key checks in this session, then drops the rows schema.sql inserted. */
export const PREPARE_SQL = `set session_replication_role = replica;
do $$ begin
  if exists (select 1 from auth.users) then
    raise exception 'This project already has accounts. Restore only into a new one.';
  end if;
  execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') || ' cascade' from pg_catalog.pg_tables where schemaname = 'public');
end $$;
`

/** Rows each COPY block of a pg_restore script loads, by table. */
export function copiedRows(sql: string): Map<string, number> {
  const rows = new Map<string, number>()
  let table: string | null = null
  for (const line of sql.split('\n')) {
    if (table === null) table = /^COPY (\S+) \(.*\) FROM stdin;$/.exec(line)?.[1] ?? null
    else if (line === '\\.') table = null
    else rows.set(table, (rows.get(table) ?? 0) + 1)
    if (table !== null && !rows.has(table)) rows.set(table, 0)
  }
  return rows
}

/** Fails the transaction when a table does not hold what the dump had. */
export function checkSql(rows: Map<string, number>): string {
  return [...rows].map(([table, n]) =>
    `do $$ begin if (select count(*) from ${table}) <> ${n} then raise exception '${table.replaceAll("'", "''")} does not have the ${n} rows of the dump'; end if; end $$;\n`).join('')
}

function run(command: string, args: string[]) {
  const { status, error } = spawnSync(command, args, { stdio: ['ignore', 'ignore', 'inherit'] })
  if (error) throw error
  if (status !== 0) throw new Error(`${command} failed (exit ${status}). Nothing was restored.`)
}

function main() {
  const dump = process.argv[2]
  const url = process.env.DB_URL?.replace(/\s/g, '')
  if (!dump || !url) throw new Error("Usage: DB_URL='postgresql://...' node scripts/restore-backup.ts backup.dump")
  // The files hold account emails: gone when the script ends.
  const dir = mkdtempSync(join(tmpdir(), 'forge-restore-'))
  try {
    const file = (name: string) => join(dir, `${name}.sql`)
    // Accounts and their logins only: open sessions are not worth moving.
    run('pg_restore', ['--data-only', '--schema=auth', '--table=users', '--table=identities', `--file=${file('auth')}`, dump])
    run('pg_restore', ['--data-only', '--schema=public', `--file=${file('public')}`, dump])
    const rows = new Map(['auth', 'public'].flatMap(name => [...copiedRows(readFileSync(file(name), 'utf8'))]))
    if (!rows.get('auth.users') || !rows.get('public.profiles')) throw new Error('The dump has no accounts or no profiles. Nothing was restored.')
    writeFileSync(file('prepare'), PREPARE_SQL)
    writeFileSync(file('check'), checkSql(rows))
    run('psql', [url, '--no-psqlrc', '--quiet', '--set=ON_ERROR_STOP=1', '--single-transaction', ...['prepare', 'auth', 'public', 'check'].map(name => `--file=${file(name)}`)])
    for (const [table, n] of rows) console.log(`${String(n).padStart(8)}  ${table}`)
    console.log(`Restored ${rows.size} tables.`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (process.argv[1]?.endsWith('restore-backup.ts')) {
  try { main() } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 }
}
