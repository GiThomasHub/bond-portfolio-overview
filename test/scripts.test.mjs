import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { checkFile, isIsin } from '../scripts/check-repo.mjs';
import { checkLogin, checkSchema, expectedSchema, readMigrations } from '../scripts/check-supabase.mjs';
import { patchConfig, patchCsp, validate } from '../scripts/configure.mjs';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const URL_OK = 'https://abcdefghijklmnopqrst.supabase.co';
const KEY_OK = 'sb_publishable_0123456789abcdefXY';

// Echte ISIN nie am Stück schreiben, sonst schlägt die Prüfung auf diese Datei an
const APPLE = ['US', '0378331005'].join('');

test('ISIN-Prüfziffer', () => {
  assert.ok(isIsin(APPLE));
  assert.ok(!isIsin(['US', '0378331006'].join('')));
  assert.ok(!isIsin('ABCDEFGHIJKL'));
});

test('Echte ISIN, Schlüssel und Datendateien werden abgelehnt', () => {
  const problems = (path, text) => checkFile(path, Buffer.from(text));
  assert.match(problems('src/x.js', `const a = '${APPLE}';`)[0], /echte ISIN/);
  assert.match(problems('docs/x.md', ['sb', 'secret', 'abcdefghijklmnop'].join('_'))[0], /Secret Key/);
  assert.match(problems('x.txt', ['-----BEGIN', 'PRIVATE KEY-----'].join(' '))[0], /Privater Schlüssel/);
  for (const path of ['data/Portfolio.xlsx', 'liste.CSV', 'a/b.sqlite', '.env', 'agent/.env.local']) assert.equal(problems(path, '').length, 1, path);
  assert.match(problems('gross.js', 'x'.repeat(300_001))[0], /grösser/);
});

test('Erfundene ISIN, Vorlagen und normaler Code sind erlaubt', () => {
  for (const [path, text] of [['test/x.mjs', 'ZZ0000000016 ZZ0000000024'], ['.env.example', 'KEY='], ['src/config.js', KEY_OK], ['a.md', 'MAINPROTECT2']]) {
    assert.deepEqual(checkFile(path, Buffer.from(text)), [], path);
  }
});

test('configure: nur Project-URL und Publishable Key', () => {
  assert.equal(validate(URL_OK, KEY_OK), null);
  assert.match(validate(URL_OK, ['sb', 'secret', 'x'].join('_')), /kein Publishable Key/);
  assert.match(validate(URL_OK, 'eyJhbGciOi'), /kein Publishable Key/);
  assert.match(validate('http://localhost:54321', KEY_OK), /Project-URL/);
  assert.ok(validate(undefined, undefined));
});

test('configure: schreibt config.js und CSP, auch beim zweiten Mal', () => {
  let config = read('src/config.js');
  let html = read('src/index.html');
  for (const url of [URL_OK, URL_OK.replace('abc', 'xyz')]) {
    config = patchConfig(config, url, KEY_OK);
    html = patchCsp(html, url);
    assert.ok(config.includes(`SUPABASE_URL: '${url}'`) && config.includes(`SUPABASE_PUBLISHABLE_KEY: '${KEY_OK}'`));
    assert.ok(html.includes(`connect-src 'self' ${url};`));
  }
  assert.ok(!html.includes('YOUR-PROJECT-REF'));
});

const answer = (status, code) => ({ ok: status < 300, status, json: async () => ({ code, message: 'x' }) });
const database = (columns, { open = false } = {}) => async (url) => {
  const [, table, asked] = /\/rest\/v1\/(\w+)\?select=([\w,]+)/.exec(url);
  if (!columns[table]) return answer(404, 'PGRST205');
  if (asked.split(',').some((c) => !columns[table].includes(c))) return answer(400, '42703');
  return open ? answer(200) : answer(401, '42501');
};
const check = (schema, fetchFn) => checkSchema(schema, { url: 'https://x.test', key: 'k', fetchFn });

test('Schema-Prüfung liest die echten Migrationen', () => {
  assert.deepEqual(expectedSchema(readMigrations()).members, ['user_id', 'email', 'created_at']);
  assert.deepEqual(expectedSchema(["create table public.a (\n  id int primary key, -- x, y\n  b text default 'c,(d', check (b <> ''));\nalter table public.a add column c int;"]), { a: ['id', 'b', 'c'] });
});

test('Schema-Prüfung findet fehlende Spalten, fehlende Tabellen und offene Tabellen', async () => {
  const schema = { members: ['user_id', 'email'] };
  assert.deepEqual(await check(schema, database({ members: ['user_id', 'email'] })), []);
  assert.match((await check(schema, database({ members: ['user_id'] })))[0], /42703/);
  assert.match((await check(schema, database({})))[0], /PGRST205/);
  assert.match((await check(schema, database({ members: ['user_id', 'email'] }, { open: true })))[0], /ohne Anmeldung lesbar/);
  assert.match((await check(schema, async () => answer(200)))[0], /nicht aussagekräftig/);
});

test('Login-Prüfung findet eine offene Registrierung und unbestätigte Adressen', async () => {
  const good = { disable_signup: true, mailer_autoconfirm: false, external: { email: true, phone: false, anonymous_users: false } };
  const settings = (json, status = 200) => checkLogin({ url: 'https://x.test', key: 'k', fetchFn: async (url) => {
    assert.equal(url, 'https://x.test/auth/v1/settings');
    return { ok: status < 300, status, json: async () => json };
  } });
  assert.deepEqual(await settings(good), []);
  assert.match((await settings({ ...good, disable_signup: false }))[0], /Registrierung ist offen/);
  assert.match((await settings({ ...good, mailer_autoconfirm: true }))[0], /ohne Bestätigung/);
  assert.match((await settings({ ...good, external: { email: false } }))[0], /per E-Mail ist aus/);
  assert.match((await settings({ ...good, external: { email: true, anonymous_users: true, google: true } }))[0], /anonymous_users, google/);
  assert.equal((await settings({})).length, 3);
  assert.match((await settings({}, 401))[0], /nicht lesbar: 401/);
});
