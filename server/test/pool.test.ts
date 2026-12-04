import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPool, errorCode } from '../src/db/pool.ts';

test('a dropped idle connection is logged in one line, never crashing or printing connection details', async () => {
  const lines: string[] = [];
  const pool = createPool('postgresql://user:not-a-real-password@db.example:5432/postgres', (l) => lines.push(l));
  // pg-pool re-emits idle client errors on the pool; with no handler Node would crash.
  pool.emit('error', Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }), {} as never);
  assert.deepEqual(lines, ['database connection dropped (ECONNRESET) — will reconnect']);
  assert.ok(!lines.join('').includes('not-a-real-password'));
  await pool.end();
});

test('errorCode never includes anything but the code or error name', () => {
  assert.equal(errorCode(Object.assign(new Error('secret stuff'), { code: '28P01' })), '28P01');
  assert.equal(errorCode(new TypeError('x')), 'TypeError');
  assert.equal(errorCode('weird'), 'unknown error');
});
