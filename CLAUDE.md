# Bond Portfolio Overview

Übersicht für Obligationen und Portfolios. Aufbau und Datenorte: README.md. Einrichtung: docs/setup.md.

## Nie
- Auf `main` pushen oder mergen. Nur Branch und Draft-PR, der Besitzer übernimmt selbst.
- Portfolios, Bondlisten, echte ISIN, Bloomberg-Werte, Kundendaten oder Schlüssel ins Repo, in Tests, Commits oder PR-Texte. Das Repo ist öffentlich. Erfundene ISIN beginnen mit `ZZ`.
- Dateien mit echten Daten lesen. Bloomberg-Werte bleiben auf dem Terminal-PC, gehen also auch nicht an ein Sprachmodell oder zu Supabase.

## Immer
- Standard: Schweiz (CHF, Schweizer Recht) und Windows.
- Oberfläche und Doku auf Deutsch mit ss, in Du-Form, Anführungszeichen « ». Code und Dateinamen auf Englisch.
- Zahlen: Dezimalpunkt, Apostroph als Tausendertrennzeichen, Datum TT.MM.JJJJ. Beträge in der Bondwährung.

## Frontend (`src/`)
- Vanilla JS mit ES-Modulen, ohne Build und ohne Abhängigkeiten.
- Elemente nur mit `h()` und `s()` aus `ui.js` bauen, nie HTML aus Zeichenketten (CSP mit Trusted Types).
- Farben und Grössen nur über Tokens aus `css/tokens.css`. Genau ein `h1` pro Seite, Ziele ab 48 px, hell und dunkel.
- `sessionStorage` statt `localStorage`: Alle Pages-Seiten des Kontos teilen sich denselben Speicher.

## Datenbank (`supabase/`)
- Änderungen nur als neue Datei in `migrations/`, abwärtskompatibel, vor dem Merge eingespielt.
- Jede Tabelle: RLS an, `revoke all … from anon, authenticated`, dann nur nötige Rechte, Policy über `(select app.is_member())`. Alle im Team sehen alle Portfolios.
- Zu jeder Regel ein Negativtest in `tests/rls.sql`.

## Vor jedem PR
```
node --test test/*.test.mjs
node scripts/check-repo.mjs
bash scripts/test-sql.sh
python test/e2e/login_test.py
```
