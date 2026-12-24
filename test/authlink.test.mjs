import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { parseAuthLink } from '../src/js/authlink.js';

const HASH = 'a1b2c3d4e5f6a7b8c9d0';

test('Eigene Vorlage: Link wird gelesen, aber noch nicht eingelöst', () => {
  assert.deepEqual(parseAuthLink(`#/bestaetigen?token_hash=${HASH}&type=invite`), { kind: 'confirm', tokenHash: HASH, type: 'invite' });
  assert.equal(parseAuthLink(`#/bestaetigen?token_hash=${HASH}&type=email`).type, 'email');
});

test('Eigene Vorlage: unvollständig, falscher Typ oder manipuliert gilt als abgelaufen', () => {
  for (const bad of ['', '?token_hash=kurz&type=invite', `?token_hash=${HASH}`, `?token_hash=${HASH}&type=signup`, `?token_hash=${HASH}<script>&type=invite`]) {
    assert.deepEqual(parseAuthLink(`#/bestaetigen${bad}`), { kind: 'error', code: 'otp_expired' }, bad);
  }
});

test('Standardvorlage: Sitzung steht im Hash', () => {
  const link = parseAuthLink('#access_token=A&expires_at=1&expires_in=3600&refresh_token=R&token_type=bearer&type=invite');
  assert.deepEqual(link, { kind: 'session', type: 'invite', session: { access_token: 'A', refresh_token: 'R', expires_in: '3600' } });
});

test('Standardvorlage: Fehler steht im Hash', () => {
  assert.deepEqual(parseAuthLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid&sb='), { kind: 'error', code: 'otp_expired' });
});

test('Normale Seiten sind keine Links', () => {
  for (const hash of ['', '#', '#/hub', '#/bonds', '#main', undefined]) assert.equal(parseAuthLink(hash), null);
});

test('Links aus den eigenen E-Mail-Vorlagen werden erkannt', () => {
  for (const [file, type] of [['invite', 'invite'], ['magic-link', 'email']]) {
    const html = fs.readFileSync(new URL(`../supabase/templates/${file}.html`, import.meta.url), 'utf8');
    const [, href] = /href="([^"]+)"/.exec(html);
    const link = new URL(href.replace('{{ .SiteURL }}', 'https://example.test/app/').replace('{{ .TokenHash }}', HASH));
    assert.deepEqual(parseAuthLink(link.hash), { kind: 'confirm', tokenHash: HASH, type }, file);
  }
});
