import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import type { db } from '../db/client'
import { newDesign, validateDesign } from '../services/threed/design/document'
import { inspectSavedDesign } from '../services/threed/design/inspect-saved-design'

const pg = new PGlite()
const database = drizzle(pg) as unknown as typeof db
try {
  const document = validateDesign({
    ...newDesign(),
    version: 13,
    nodes: [
      { id: 'a', x: 0, z: 0 },
      { id: 'b', x: 6, z: 0 },
    ],
    walls: [{
      id: 'wall',
      levelId: 'ground',
      start: 'a',
      end: 'b',
      height: 3,
      thickness: 0.15,
      elevation: 0,
    }],
    openings: [
      {
        id: 'door',
        wallId: 'wall',
        kind: 'door',
        width: 0.9144,
        height: 2,
        offset: 1,
        sill: 0,
      },
      {
        id: 'window',
        wallId: 'wall',
        kind: 'window',
        width: 1,
        height: 1,
        offset: 3,
        sill: 0.8,
      },
    ],
    stairs: [{
      id: 'descending',
      levelId: 'ground',
      anchor: 'a',
      direction: 0,
      startY: 1,
      endY: 0,
      stepHeight: 0.18,
      stepLength: 0.25,
      width: 1,
    }],
  })
  await pg.exec(`CREATE TABLE project (id integer PRIMARY KEY, user_id text, is_active boolean, config jsonb, updated_at timestamp);
    INSERT INTO project VALUES (1,'owner',true,'{}',now()),(2,'owner',false,'{}',now()),
      (3,'owner',true,'{"threeDArchitecture":{"version":99}}',now());`)
  const inspect = (kind: 'door' | 'window' | 'stairs') => inspectSavedDesign(database, 'owner', 1, kind)
  assert.equal((await inspect('door')).status, 'empty')
  assert.equal((await inspectSavedDesign(database, 'owner', 3, 'door')).status, 'invalid')
  assert.equal((await inspectSavedDesign(database, 'owner', 2, 'door')).status, 'unavailable')
  await pg.query('UPDATE project SET config=$1 WHERE id=1', [JSON.stringify({
    privateData: 'must stay private',
    threeDArchitecture: {
      version: 1,
      document,
    },
  })])
  const before = await pg.query('SELECT * FROM project WHERE id=1')
  await pg.exec('SET default_transaction_read_only = on')
  assert.equal((await inspectSavedDesign(database, 'other', 1, 'window')).status, 'unavailable')
  const door = await inspect('door')
  assert.equal(door.status, 'ready')
  assert.deepEqual(door.items.map(item => item.id), ['door'])
  assert.equal(door.items[0].dimensions[0].metres, 0.9144)
  assert.equal(door.items[0].level, 'Ground')
  assert.doesNotMatch(JSON.stringify(door), /privateData|window|descending/)
  const window = await inspect('window')
  assert.equal(window.status, 'ready')
  assert.equal(window.items[0].dimensions[2].metres, 0.8)
  const stairs = await inspect('stairs')
  assert.equal(stairs.status, 'ready')
  assert.equal(stairs.items[0].count, 6)
  assert.equal(stairs.items[0].dimensions[1].metres, 1 / 6)
  assert.equal(stairs.items[0].dimensions[3].metres, 1.5)
  assert.deepEqual(await pg.query('SELECT * FROM project WHERE id=1'), before)
  console.log('PASS read-only Design inspection, isolation, openings and descending stairs')
} finally {
  await pg.close()
}
