import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { CONFIG, isConfigured } from '../src/config.js';
import { findRoute, ROUTES } from '../src/js/routes.js';
import { checkEmail, checkNewPassword } from '../src/js/rules.js';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('CSP erlaubt Verbindungen nur zur eigenen Seite und zum eingetragenen Supabase-Projekt', () => {
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(read('src/index.html'))[1];
  const directives = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/ (.*)/s)));
  assert.equal(directives['connect-src'], `'self' ${CONFIG.SUPABASE_URL}`, 'scripts/configure.mjs ausführen, damit config.js und index.html zusammenpassen');
  assert.equal(directives['default-src'], "'none'");
  assert.equal(directives['script-src'], "'self'");
  assert.ok(!csp.includes('unsafe'));
});

test('Konfiguration enthält nie einen geheimen Schlüssel', () => {
  assert.match(CONFIG.SUPABASE_PUBLISHABLE_KEY, /^sb_publishable_/);
  assert.equal(isConfigured({ SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' }), false);
  assert.equal(isConfigured({ SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' }), true);
});

test('Kein HTML aus Zeichenketten und keine Skripte von fremden Servern', () => {
  const files = fs.readdirSync(new URL('../src/js', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js'));
  for (const file of files) {
    assert.doesNotMatch(read(`src/js/${file}`), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, file);
  }
  assert.doesNotMatch(read('src/index.html'), /(src|href)="https?:/);
});

test('Seiten: Adresse führt zur richtigen Seite, Unbekanntes nirgendwohin', () => {
  for (const route of ROUTES) assert.equal(findRoute(`#/${route.id}`), route);
  assert.equal(findRoute('#/mehr').id, 'mehr');
  for (const hash of ['', '#/gibtsnicht', '#main', undefined]) assert.equal(findRoute(hash), null);
  assert.equal(ROUTES.filter((r) => r.mobile).length, 4, 'am Handy höchstens 5 Ziele inklusive «Mehr»');
});

test('Alle Pflichttexte sind da und in Schweizer Schreibweise', () => {
  for (const route of ROUTES.filter((r) => r.id !== 'konto')) assert.ok(route.empty.title && route.empty.text && route.lead, route.id);
  for (const file of ['src/js/routes.js', 'src/js/messages.js', 'src/js/rules.js', 'src/js/views/auth.js', 'src/js/views/pages.js', 'src/js/main.js']) {
    assert.ok(!read(file).includes('\u00df'), `${file}: ss statt Eszett`);
  }
});

test('E-Mail-Prüfung', () => {
  for (const ok of ['anna@example.ch', ' anna@example.ch ', 'a.b+c@sub.example.com']) assert.equal(checkEmail(ok), null, ok);
  for (const bad of ['', 'anna', 'anna@example', 'a b@example.ch']) assert.ok(checkEmail(bad), bad);
});

test('Neues Passwort: 12 Zeichen bis 72 Byte, sonst keine Vorschriften', () => {
  assert.equal(checkNewPassword('zwölf Zeichn'), null);
  assert.equal(checkNewPassword('velo tanne regal kaffee'), null);
  assert.match(checkNewPassword('elf Zeichen'), /mindestens 12/);
  assert.match(checkNewPassword('ä'.repeat(37)), /höchstens 72/);
  assert.ok(checkNewPassword(''));
});
