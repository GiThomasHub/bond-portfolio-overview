# Bond Portfolio Overview

Übersicht über Obligationen und Portfolios für ein kleines Team von Vermögensverwaltern: Was hat sich bewegt, was fällt aus dem Rahmen, und ist ein Bond absolut und im Vergleich richtig bewertet?

**Stand:** Etappe 1. Login auf Einladung und alle Seiten sind da, die Seiten sind noch leer. Bondliste, Portfolios und Kurse folgen in den nächsten Etappen.

## Wo was liegt

| Teil | Ort | Inhalt |
|---|---|---|
| Website (`src/`) | GitHub Pages | nur Programmcode, keine Daten |
| Login und Portfolios (`supabase/`) | Supabase, Region Zürich | Team, später Portfolios mit Kürzel statt Kundennamen |
| Lokales Programm (ab Etappe 3) | Terminal-PC jeder Person | Bloomberg-Werte und Analysen, verlassen den PC nie |

**Dieses Repo ist öffentlich.** Portfolios, Bondlisten, Bloomberg-Werte und Schlüssel gehören nie hinein. Eine Prüfung vor jedem Commit und in CI blockiert sie.

## Einrichten

Schritt für Schritt in [docs/setup.md](docs/setup.md), rund 30 Minuten.

## Entwickeln

Vanilla JS mit ES-Modulen, ohne Build und ohne Abhängigkeiten. Nötig sind Node ab 22 und Python ab 3.12.

```
pip install pre-commit
pre-commit install

node --test test/*.test.mjs
pip install -r test/e2e/requirements.txt
python test/e2e/login_test.py
```

Der Browser-Test braucht Google Chrome und spielt Einladung, Anmeldung und Sperren gegen ein nachgestelltes Supabase durch. Die Zugriffsregeln der Datenbank prüft `scripts/test-sql.sh` (Postgres ab 16, läuft auch in CI).

`main` ändert sich nur über Pull Requests, die der Besitzer selbst übernimmt.

Lücke gefunden? Siehe [SECURITY.md](SECURITY.md).
