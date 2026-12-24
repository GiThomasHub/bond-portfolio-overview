# Sicherheit

## Lücke melden

Bitte kein öffentliches Issue eröffnen, sondern im Tab **Security** dieses Repos auf «Report a vulnerability» klicken. Hilfreich sind die Schritte zum Nachstellen und die mögliche Auswirkung. Teste nur mit eigenen Konten und greife nicht auf Daten anderer zu.

## So ist das Tool geschützt

- **Zugang nur auf Einladung, doppelt gesichert.** Die Registrierung ist in Supabase aus. Zusätzlich zeigt die Datenbank Daten nur Personen, die eingeladen wurden und in `members` stehen. Wer sich trotz allem selbst registriert, sieht nichts.
- **Bestätigte Adresse.** Ohne den Link aus der Einladung gibt es kein Passwort.
- **Keine Auskunft über Adressen.** Die Seite antwortet gleich, ob eine Adresse eingeladen ist oder nicht.
- **Nichts Geheimes im Code.** Der Publishable Key ist für den Browser bestimmt. Den Schutz übernehmen die Zugriffsregeln (Row Level Security), geprüft in `supabase/tests/rls.sql`.
- **Enge Content Security Policy.** Die Seite lädt nur eigene Skripte und spricht nur mit dem einen Supabase-Projekt.
- **Kurze Sitzung.** Die Anmeldung endet mit dem Tab.
- **Prüfung bei jeder Veröffentlichung.** Ist die Registrierung offen oder eine Tabelle ohne Anmeldung lesbar, bricht der Deploy ab.

## Bekannte Grenzen

- Alle Seiten unter `githomashub.github.io` gelten für den Browser als dieselbe Website. Eine Lücke in einem anderen Projekt dort könnte dieses hier treffen. Vor den ersten echten Portfolios gehört das Tool auf eine eigene Domain.
- Der zweite Faktor fehlt noch. Er kommt, bevor echte Portfolios hineinkommen.
