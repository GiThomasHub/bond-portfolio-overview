// Prüft das verbundene Supabase-Projekt von aussen, nur mit dem öffentlichen Publishable Key:
// 1. Alle Tabellen und Spalten aus supabase/migrations existieren und sind ohne Anmeldung nicht lesbar.
// 2. Die Registrierung ist aus, und E-Mail-Adressen müssen bestätigt werden.
// Nicht geprüft: Policies, Trigger, Funktionen (dafür scripts/test-sql.sh).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CONFIG, isConfigured } from '../src/config.js';

// Liest "create table public.x (…)" und "alter table public.x add column …" aus den SQL-Texten.
export function expectedSchema(sqlTexts) {
  const tables = {};
  for (const raw of sqlTexts) {
    // Kommentare und Zeichenketten entfernen, damit Kommas und Klammern darin nicht zählen
    const sql = raw.replace(/'(?:[^']|'')*'|--[^\n]*/g, (m) => (m.startsWith('-') ? '' : "''"));
    for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.(\w+)\s*\(/gi)) {
      let depth = 1;
      let part = '';
      const parts = [];
      for (let i = m.index + m[0].length; i < sql.length && depth; i++) {
        const c = sql[i];
        if (c === '(') depth++;
        if (c === ')') depth--;
        if ((c === ',' && depth === 1) || !depth) {
          parts.push(part.trim());
          part = '';
        } else part += c;
      }
      tables[m[1]] = parts.map((p) => p.split(/[\s(]/)[0]).filter((w) => w && !/^(check|primary|unique|foreign|constraint|exclude)$/i.test(w));
    }
    for (const m of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?public\.(\w+)\s+add\s+column\s+(?:if\s+not\s+exists\s+)?(\w+)/gi)) {
      (tables[m[1]] ??= []).push(m[2]);
    }
  }
  return tables;
}

export function readMigrations(dir = new URL('../supabase/migrations/', import.meta.url)) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => fs.readFileSync(new URL(f, dir), 'utf8'));
}

// anon hat nirgends Rechte: "42501 permission denied" heisst, dass Tabelle und alle abgefragten Spalten existieren.
// Eine offene Antwort (200) ist hier ein Fehler: Dann wäre die Tabelle ohne Anmeldung lesbar.
export async function checkSchema(schema, { url, key, fetchFn = fetch }) {
  const probe = async (table, columns) => {
    const response = await fetchFn(`${url}/rest/v1/${table}?select=${columns}&limit=0`, { headers: { apikey: key } });
    const body = response.ok ? {} : await response.json().catch(() => ({}));
    return { open: response.ok, exists: body.code === '42501', detail: `${response.status} ${body.code ?? ''} ${body.message ?? ''}`.trim() };
  };
  // Gegenprobe: Eine erfundene Spalte muss als fehlend gemeldet werden, sonst wäre die Prüfung wertlos.
  const canary = await probe(Object.keys(schema)[0], 'column_that_does_not_exist');
  if (canary.exists || canary.open) return [`Prüfung nicht aussagekräftig: erfundene Spalte wurde nicht erkannt (${canary.detail})`];
  const problems = [];
  for (const [table, columns] of Object.entries(schema)) {
    const result = await probe(table, columns.join(','));
    if (result.open) problems.push(`${table}: ohne Anmeldung lesbar`);
    else if (!result.exists) problems.push(`${table}: ${result.detail}`);
  }
  return problems;
}

// Neue Supabase-Projekte erlauben die Registrierung. Ohne diese Prüfung fiele ein vergessener Schalter nicht auf.
export async function checkLogin({ url, key, fetchFn = fetch }) {
  const response = await fetchFn(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  if (!response.ok) return [`Login-Einstellungen nicht lesbar: ${response.status}`];
  const { disable_signup, mailer_autoconfirm, external = {} } = await response.json();
  const others = Object.keys(external).filter((name) => external[name] && name !== 'email');
  return [
    disable_signup !== true && 'Registrierung ist offen: «Allow new users to sign up» ausschalten',
    mailer_autoconfirm !== false && 'Adressen gelten ohne Bestätigung: «Confirm email» einschalten',
    external.email !== true && 'Anmeldung per E-Mail ist aus: «Enable email provider» einschalten',
    others.length && `Weitere Anmeldewege sind offen: ${others.join(', ')}`,
  ].filter(Boolean);
}

async function main() {
  const ready = isConfigured();
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `ready=${ready}\n`);
  if (!ready) {
    console.log('::notice::Supabase ist noch nicht verbunden (src/config.js). Prüfung übersprungen.');
    return;
  }
  const target = { url: CONFIG.SUPABASE_URL, key: CONFIG.SUPABASE_PUBLISHABLE_KEY };
  const schema = expectedSchema(readMigrations());
  let problems;
  try {
    problems = [...await checkSchema(schema, target), ...await checkLogin(target)];
  } catch (error) {
    problems = [`Projekt nicht erreichbar (${error.cause?.code ?? error.message}). Pausiert? Dann im Supabase-Dashboard wieder starten`];
  }
  if (problems.length) {
    console.error(`Supabase passt nicht zum Code:\n- ${problems.join('\n- ')}\nSchritte: docs/setup.md. Danach diesen Lauf wiederholen.`);
    process.exitCode = 1;
    return;
  }
  console.log(`Supabase stimmt: ${Object.keys(schema).length} Tabelle(n) geprüft, Zugang nur auf Einladung`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
