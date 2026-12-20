// Runs schema.sql and 003_quiz_leaderboard.sql in an isolated PostgreSQL WASM instance.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';

const sql = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const [ALICE, BOB] = [id(1), id(2)];
let db;

before(async () => {
  db = new PGlite();
  // Supabase grants every new public table and function to the browser roles by default.
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  await db.exec(await sql('schema.sql'));
  // The live database still has the old policy that this migration must remove.
  await db.exec(`drop policy if exists "public read leaderboard" on game_progress;
    create policy "public read leaderboard" on game_progress for select using (true);`);
  for (let n = 1; n <= 12; n++) {
    await db.query('insert into auth.users values ($1)', [id(n)]);
    await db.query(`insert into game_progress (user_id, high_score, total, correct, history, display_name)
      values ($1, $2, 10, 5, '[{"ticker":"AAPL"}]', $3)`, [id(n), n * 10, n === 1 ? 'Alice' : null]);
  }
  await db.exec(await sql('003_quiz_leaderboard.sql'));
});
after(async () => { await db?.close(); });

async function as(role, user, action) {
  await db.exec(`set request.jwt.claim.sub = '${user ?? ''}'; set role ${role}`);
  try { return await action(); } finally { await db.exec('reset role; reset request.jwt.claim.sub'); }
}
const board = () => db.query('select * from quiz_leaderboard()').then(r => r.rows);

test('migration is repeatable, and rerunning schema.sql does not reopen the table', async () => {
  await db.exec(await sql('003_quiz_leaderboard.sql'));
  await db.exec(await sql('schema.sql'));
  const policies = await db.query(`select policyname from pg_policies where tablename = 'game_progress'`);
  assert.deepEqual(policies.rows.map(r => r.policyname), ['own progress']);
});
test('visitors cannot read the progress table at all', async () => {
  await as('anon', null, () => assert.rejects(db.query('select history from game_progress'), { code: '42501' }));
});
test('a signed-in player reads and writes only their own row', async () => {
  await as('authenticated', ALICE, async () => {
    const rows = (await db.query('select user_id, history from game_progress')).rows;
    assert.deepEqual(rows.map(r => r.user_id), [ALICE]);
    assert.equal((await db.query('update game_progress set score = 1 where user_id = $1 returning score', [ALICE])).rows.length, 1);
    assert.equal((await db.query('update game_progress set score = 999 where user_id = $1 returning score', [BOB])).rows.length, 0);
  });
});
test('the leaderboard shows only public fields, best score first', async () => {
  const rows = await as('anon', null, board);
  assert.equal(rows.length, 10);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['correct', 'high_score', 'is_me', 'place', 'player', 'total']);
  assert.deepEqual([rows[0].place, rows[0].high_score, rows[0].is_me], [1, 120, false]);
  assert.match(rows[0].player, /^Player-[0-9a-f]{4}$/);
});
test('players who have not scored are left off the leaderboard', async () => {
  await db.exec('begin; update game_progress set high_score = 0 where display_name is null');
  try { assert.deepEqual((await as('anon', null, board)).map(r => [r.place, r.player]), [[1, 'Alice']]); }
  finally { await db.exec('rollback'); }
});
test('a player outside the top ten also gets their own place', async () => {
  const rows = await as('authenticated', ALICE, board);
  assert.equal(rows.length, 11);
  assert.deepEqual(rows[10], { place: 12, player: 'Alice', high_score: 10, total: 10, correct: 5, is_me: true });
});
test('migration stops if another policy still opens the whole table', async () => {
  await db.exec('create policy "unknown name" on game_progress for select using (true)');
  try { await assert.rejects(db.exec(await sql('003_quiz_leaderboard.sql')), /still public/); }
  finally { await db.exec('rollback; drop policy "unknown name" on game_progress'); }
});
