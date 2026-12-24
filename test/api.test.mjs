import assert from 'node:assert/strict';
import test from 'node:test';
import { createApi, readUser } from '../src/js/api.js';

const memory = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
};
const jwt = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const ANNA = { sub: 'u1', email: 'anna@example.ch' };
const tokens = (n = 1) => ({ access_token: jwt({ ...ANNA, n }), refresh_token: `r${n}`, expires_in: 3600 });
const json = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status });

// routes: { 'POST /auth/v1/…': (request) => Response }
function setup(routes, { stored, now = () => 0 } = {}) {
  const calls = [];
  const events = [];
  const storage = memory(stored ? { 'bpo.session': JSON.stringify(stored) } : {});
  const api = createApi({
    url: 'https://x.test', key: 'pub', storage, now, onSignedOut: () => events.push('signed out'),
    fetchFn: async (url, init) => {
      const request = { path: url.replace('https://x.test', ''), method: init.method, headers: init.headers, body: init.body && JSON.parse(init.body) };
      calls.push(request);
      const route = routes[`${request.method} ${request.path.split('?')[0]}`];
      assert.ok(route, `unerwartete Anfrage: ${request.method} ${request.path}`);
      return route(request);
    },
  });
  return { api, calls, events, storage };
}
const live = (n = 1) => ({ ...tokens(n), expires_at: 3_600_000, user: { id: 'u1', email: ANNA.email } });
const code = (expected) => (error) => error.code === expected;

test('Anmelden mit Passwort startet eine Sitzung und sendet den Schlüssel als apikey', async () => {
  const { api, calls, storage } = setup({ 'POST /auth/v1/token': () => json(tokens()) });
  await api.signIn('anna@example.ch', 'geheim');
  assert.deepEqual(api.user, { id: 'u1', email: 'anna@example.ch' });
  assert.equal(calls[0].path, '/auth/v1/token?grant_type=password');
  assert.equal(calls[0].headers.apikey, 'pub');
  assert.equal(calls[0].headers.authorization, undefined);
  assert.ok(!storage.getItem('bpo.session').includes('geheim'));
});

test('Falsches Passwort: Fehlercode kommt durch, keine Sitzung', async () => {
  const { api } = setup({ 'POST /auth/v1/token': () => json({ code: 400, error_code: 'invalid_credentials', msg: 'x' }, 400) });
  await assert.rejects(api.signIn('a@b.ch', 'x'), code('invalid_credentials'));
  assert.equal(api.user, null);
});

test('Anmelde-Link: nur für Eingeladene, und die Antwort verrät nicht, wer eingeladen ist', async () => {
  for (const errorCode of ['otp_disabled', 'signup_disabled']) {
    const { api, calls } = setup({ 'POST /auth/v1/otp': () => json({ code: 422, error_code: errorCode }, 422) });
    await api.sendLink('fremd@example.ch', 'https://u.github.io/app/');
    assert.equal(calls[0].body.create_user, false);
    assert.equal(calls[0].path, '/auth/v1/otp?redirect_to=https%3A%2F%2Fu.github.io%2Fapp%2F');
  }
  const { api } = setup({ 'POST /auth/v1/otp': () => json({ code: 429, error_code: 'over_email_send_rate_limit' }, 429) });
  await assert.rejects(api.sendLink('a@b.ch', 'x'), code('over_email_send_rate_limit'));
});

test('Einladung einlösen sendet nur token_hash und type', async () => {
  const { api, calls } = setup({ 'POST /auth/v1/verify': () => json(tokens()) });
  await api.confirmLink({ tokenHash: 'abc', type: 'invite' });
  assert.deepEqual(calls[0].body, { token_hash: 'abc', type: 'invite' });
  assert.equal(api.user.id, 'u1');
});

test('Abgelaufenes Token wird einmal erneuert, auch bei gleichzeitigen Anfragen', async () => {
  const { api, calls } = setup({
    'POST /auth/v1/token': () => json(tokens(2)),
    'GET /rest/v1/members': (r) => {
      assert.equal(readUser(r.headers.authorization.slice(7)).id, 'u1');
      assert.equal(r.headers.authorization, `Bearer ${tokens(2).access_token}`);
      return json([]);
    },
  }, { stored: { ...live(1), expires_at: 1000 }, now: () => 5000 });
  await Promise.all([api.team(), api.team()]);
  assert.equal(calls.filter((c) => c.path.includes('grant_type=refresh_token')).length, 1);
  assert.deepEqual(calls[0].body, { refresh_token: 'r1' });
});

test('Server lehnt Token ab: einmal erneuern und wiederholen, dann aufgeben', async () => {
  let attempts = 0;
  const { api } = setup({
    'POST /auth/v1/token': () => json(tokens(2)),
    'GET /rest/v1/members': () => (++attempts === 1 ? json({ code: 'PGRST303' }, 401) : json([{ user_id: 'u1' }])),
  }, { stored: live() });
  assert.deepEqual(await api.team(), [{ user_id: 'u1' }]);
  assert.equal(attempts, 2);

  attempts = -10;
  const always = setup({ 'POST /auth/v1/token': () => json(tokens(2)), 'GET /rest/v1/members': () => json({ code: 'PGRST303' }, 401) }, { stored: live() });
  await assert.rejects(always.api.team(), (e) => e.status === 401);
  assert.equal(always.calls.length, 3); // Anfrage, Erneuerung, eine Wiederholung
});

test('Sitzung ist weg: lokal abmelden und Bescheid geben', async () => {
  const { api, events, storage } = setup({ 'POST /auth/v1/token': () => json({ code: 400, error_code: 'refresh_token_not_found' }, 400) }, { stored: { ...live(), expires_at: 0 } });
  await assert.rejects(api.team(), code('refresh_token_not_found'));
  assert.deepEqual(events, ['signed out']);
  assert.equal(storage.getItem('bpo.session'), null);

  const deleted = setup({ 'PUT /auth/v1/user': () => json({ code: 403, error_code: 'session_not_found' }, 403) }, { stored: live() });
  await assert.rejects(deleted.api.setPassword('x'), code('session_not_found'));
  assert.deepEqual(deleted.events, ['signed out']);
});

test('Netz weg oder Server überlastet: Anmeldung bleibt erhalten', async () => {
  const offline = setup({ 'POST /auth/v1/token': () => { throw new TypeError('Failed to fetch'); } }, { stored: { ...live(), expires_at: 0 } });
  await assert.rejects(offline.api.team(), code('network'));
  const busy = setup({ 'POST /auth/v1/token': () => new Response('Bad Gateway', { status: 502 }) }, { stored: { ...live(), expires_at: 0 } });
  await assert.rejects(busy.api.team(), code('unknown'));
  const limited = setup({ 'POST /auth/v1/token': () => json({}, 429) }, { stored: { ...live(), expires_at: 0 } });
  await assert.rejects(limited.api.team(), code('over_request_rate_limit'));
  for (const { api, events } of [offline, busy, limited]) {
    assert.ok(api.user);
    assert.deepEqual(events, []);
  }
});

test('Abmelden während einer Erneuerung: die späte Antwort meldet nicht wieder an', async () => {
  let answer;
  const { api } = setup({
    'POST /auth/v1/token': () => new Promise((resolve) => { answer = () => resolve(json(tokens(2))); }),
    'POST /auth/v1/logout': () => json(null, 204),
  }, { stored: { ...live(), expires_at: 0 } });
  const pending = api.team();
  await new Promise(setImmediate);
  await api.signOut();
  answer();
  await assert.rejects(pending, code('signed_out'));
  assert.equal(api.user, null);
});

test('Abmelden klappt auch offline und beendet nur diese Sitzung', async () => {
  const { api, calls, events } = setup({ 'POST /auth/v1/logout': () => { throw new TypeError('offline'); } }, { stored: live() });
  await api.signOut();
  assert.equal(api.user, null);
  assert.equal(calls[0].path, '/auth/v1/logout?scope=local');
  assert.deepEqual(events, []); // bewusst abgemeldet, kein «Sitzung abgelaufen»
});

test('Ohne Sitzung geht keine Anfrage hinaus', async () => {
  const { api, calls } = setup({});
  await assert.rejects(api.team(), code('signed_out'));
  assert.equal(calls.length, 0);
});

test('readUser liest Umlaute richtig und übersteht Unsinn', () => {
  assert.deepEqual(readUser(jwt({ sub: 'u', email: 'jürg@example.ch' })), { id: 'u', email: 'jürg@example.ch' });
  for (const bad of ['', 'a.b.c', undefined, jwt({ email: 'ohne-sub@example.ch' })]) assert.equal(readUser(bad), null);
});
