import { describe, expect, it } from 'vitest'
import { GAME_CLASSES } from '../../src/data/classes.generated.ts'
import { classPortraitFiles, gameClasses, renderClasses, validateClasses } from '../lib/classes.ts'
import { classCatalogSql, libpqEnv } from '../sync-game-classes.ts'

function fixture() {
  const breeds = new Map<number, Record<string, unknown>>(GAME_CLASSES.map(row => [row.breed, { shortNameId: row.breed, breedSpellsId: { Array: [100] } }]))
  const texts: Record<string, string> = Object.fromEntries(GAME_CLASSES.map(row => [row.breed, row.name]))
  return { breeds, texts }
}

describe('game class discovery', () => {
  it('adds a new playable breed without an English name allowlist', () => {
    const { breeds, texts } = fixture()
    const nextBreed = Math.max(...GAME_CLASSES.map(row => row.breed)) + 1
    breeds.set(nextBreed, { shortNameId: 999, breedSpellsId: { Array: [99999] } }); texts[999] = 'Nouveau Voyageur'
    const rows = gameClasses(breeds, texts, GAME_CLASSES)
    expect(rows.slice(0, -1)).toEqual(GAME_CLASSES)
    expect(rows.at(-1)).toEqual({ id: 'nouveau-voyageur', name: 'Nouveau Voyageur', breed: nextBreed })
    expect(classPortraitFiles([rows.at(-1)!])).toEqual([{ headId: nextBreed * 10, slug: 'nouveau-voyageur' }, { headId: nextBreed * 10 + 1, slug: 'nouveau-voyageur-f' }])
  })
  it('keeps stored slugs and build links when Ankama renames a class', () => {
    const { breeds, texts } = fixture(); texts[9] = 'Renamed Cra'
    expect(gameClasses(breeds, texts, GAME_CLASSES).find(row => row.breed === 9)).toEqual({ id: 'cra', name: 'Renamed Cra', breed: 9 })
  })
  it('refuses incomplete metadata, missing classes and colliding identities', () => {
    const { breeds, texts } = fixture()
    breeds.delete(9); expect(() => gameClasses(breeds, texts, GAME_CLASSES)).toThrow('disappeared')
    breeds.set(9, { shortNameId: 9, breedSpellsId: { Array: [] } }); expect(() => gameClasses(breeds, texts, GAME_CLASSES)).toThrow('Incomplete')
    const row = { id: 'cra', name: 'Cra', breed: 9 }
    expect(() => validateClasses([row, { ...row, breed: 22 }])).toThrow('Duplicate')
    expect(() => validateClasses([row, { ...row, id: 'new-class' }])).toThrow('Duplicate')
    for (const id of ['../new-class', "x');drop table builds;--", 'common/../../x', '__proto__']) expect(() => validateClasses([{ ...row, id }])).toThrow()
  })
  it('generates deterministic catalogs and permits only the official channel in the database', () => {
    expect(renderClasses(GAME_CLASSES, '3.7.12.12', 'dofus3')).toBe(renderClasses(GAME_CLASSES, '3.7.12.12', 'dofus3'))
    expect(() => classCatalogSql(GAME_CLASSES, 'dofus3beta')).toThrow('Only official')
    const sql = classCatalogSql([{ id: 'new-class', name: 'New class', breed: 22 }], 'dofus3')
    expect(sql).toContain("('new-class', 22)")
    expect(sql).not.toMatch(/delete|truncate|alter/i)
  })
})

describe('class sync connection', () => {
  it('splits a pooler URI into libpq env vars instead of a PGDATABASE URI', () => {
    expect(libpqEnv('postgresql://postgres.ref:p%40ss%3Aw0rd@aws-0-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require')).toEqual({
      PGHOST: 'aws-0-us-east-1.pooler.supabase.com',
      PGPORT: '5432',
      PGUSER: 'postgres.ref',
      PGPASSWORD: 'p@ss:w0rd',
      PGDATABASE: 'postgres',
      PGSSLMODE: 'require',
    })
  })
})
