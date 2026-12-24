// Verbindet die Website mit einem Supabase-Projekt: schreibt URL und Publishable Key nach src/config.js
// und erlaubt genau diese Adresse in der Content Security Policy von src/index.html.
// Aufruf: node scripts/configure.mjs https://<ref>.supabase.co sb_publishable_…
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const URL_RE = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/;
const KEY_RE = /^sb_publishable_[A-Za-z0-9_-]{16,}$/;

export function validate(url, key) {
  if (/^sb_secret_/.test(key ?? '') || /^eyJ/.test(key ?? '')) return 'Das ist kein Publishable Key. Secret Keys und alte JWT-Keys gehören nie in die Website.';
  if (!URL_RE.test(url ?? '')) return 'Die Project-URL sieht so aus: https://abcdefghijklmnopqrst.supabase.co';
  if (!KEY_RE.test(key ?? '')) return 'Der Publishable Key beginnt mit sb_publishable_ (Dashboard: Project Settings, API Keys).';
  return null;
}

export const patchConfig = (source, url, key) => source
  .replace(/(SUPABASE_URL: ')[^']*'/, (_, before) => `${before}${url}'`)
  .replace(/(SUPABASE_PUBLISHABLE_KEY: ')[^']*'/, (_, before) => `${before}${key}'`);

export const patchCsp = (html, url) => html.replace(/(connect-src 'self' )https:\/\/[^;\s]+/, (_, before) => before + url);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [url, key] = process.argv.slice(2);
  const problem = validate(url?.replace(/\/$/, ''), key);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  const base = url.replace(/\/$/, '');
  const config = new URL('../src/config.js', import.meta.url);
  const html = new URL('../src/index.html', import.meta.url);
  fs.writeFileSync(config, patchConfig(fs.readFileSync(config, 'utf8'), base, key));
  fs.writeFileSync(html, patchCsp(fs.readFileSync(html, 'utf8'), base));
  console.log('Verbunden. Geändert: src/config.js, src/index.html. Jetzt prüfen: node scripts/check-supabase.mjs');
}
