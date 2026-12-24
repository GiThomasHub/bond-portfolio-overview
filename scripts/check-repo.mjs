// Dieses Repo ist öffentlich. Die Prüfung verhindert, dass Portfolios, Bondlisten, Bloomberg-Daten oder Schlüssel
// hineingeraten. Läuft in CI und vor jedem Commit (.pre-commit-config.yaml).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const DATA_FILE = /\.(xlsx?|xlsm|xlsb|ods|csv|tsv|parquet|feather|sqlite3?|db|duckdb|pdf|docx?|pptx?|zip|7z|gz|pem|key|p12|pfx)$|(^|\/)\.env(\.(?!example$)[^/]*)?$/i;
const MAX_BYTES = 300_000;

const SECRETS = [
  ['Supabase Secret Key', /sb_secret_[A-Za-z0-9_-]{10,}/],
  ['JWT (alter Supabase-Key oder Sitzung)', /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/],
  ['Anthropic-Key', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['GitHub-Token', /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/],
  ['Privater Schlüssel', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

// Gültige ISIN: Aufbau und Prüfziffer stimmen (ISO 6166).
export function isIsin(text) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(text)) return false;
  const digits = [...text].map((c) => parseInt(c, 36)).join('');
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

// Erfundene Wertpapiere für Tests beginnen mit ZZ. Dieses Länderkürzel vergibt ISO nie.
const realIsins = (text) => [...new Set(text.match(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/g) ?? [])].filter((m) => !m.startsWith('ZZ') && isIsin(m));

export function checkFile(path, content) {
  if (DATA_FILE.test(path)) return [`${path}: Dateityp gehört nicht ins öffentliche Repo`];
  const problems = [];
  if (content.length > MAX_BYTES) problems.push(`${path}: grösser als ${MAX_BYTES / 1000} kB, bitte prüfen`);
  const text = content.toString('utf8');
  for (const [name, pattern] of SECRETS) if (pattern.test(text)) problems.push(`${path}: ${name} gefunden`);
  const isins = realIsins(text);
  if (isins.length) problems.push(`${path}: echte ISIN gefunden (${isins.length}). Für Tests erfundene mit ZZ verwenden`);
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter((f) => f && fs.existsSync(f));
  const problems = files.flatMap((f) => checkFile(f, fs.readFileSync(f)));
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(`Repo sauber: ${files.length} Dateien geprüft`);
}
