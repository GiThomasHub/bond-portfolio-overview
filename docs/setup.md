# Einrichten

Einmalig, rund 30 Minuten. Nötig sind Adminzugang zu diesem Repo, ein Konto bei [supabase.com](https://supabase.com), Git und Node ab 22. Alle Befehle laufen in PowerShell und WSL gleich.

## 1. Supabase-Projekt anlegen

Eigenes Projekt, Region **Central Europe (Zurich)**. Das Datenbank-Passwort gehört in den Passwortmanager, das Tool braucht es nie.

Gratis-Projekte pausieren nach 7 Tagen ohne Nutzung. Für den Alltag lohnt sich darum Pro (ab USD 25 pro Monat).

## 2. Login einstellen

Alles im Menü **Authentication**:

| Seite | Einstellung | Wert |
|---|---|---|
| Sign In / Providers | Allow new users to sign up | **aus** |
| | Allow anonymous sign-ins | **aus** |
| | Confirm email | **an** |
| Sign In / Providers, dort «Email» | Enable email provider | an |
| | Enable magic links and email OTP | an |
| | Secure password change | an |
| | Require current password when updating | **aus**, sonst können Eingeladene kein Passwort setzen |
| | Minimum password length | 12 |
| URL Configuration | Site URL | `https://githomashub.github.io/bond-portfolio-overview/` |
| | Redirect URLs | `http://localhost:8765/` (nur zum lokalen Testen) |

## 3. Datenbank einspielen

Im **SQL Editor** den Inhalt jeder Datei aus [`supabase/migrations/`](../supabase/migrations) einfügen und ausführen, in der Reihenfolge der Dateinamen. Zurzeit ist es eine Datei.

Mit der Supabase-CLI geht es auch so:

```
supabase login
supabase link --project-ref <Project ID>
supabase db push
```

## 4. E-Mail-Versand einrichten

Supabase verschickt ohne eigenen Versand nur an Mitglieder deiner Supabase-Organisation, höchstens 2 E-Mails pro Stunde. Zum Ausprobieren mit der eigenen Adresse reicht das. Fürs Team unter **Authentication → Emails**:

1. **SMTP Settings:** Postfach der Firma oder eines Mail-Dienstes eintragen. Link-Tracking beim Anbieter ausschalten, sonst kommen die Links verändert an.
2. **Templates:** Inhalt und Betreff ersetzen.

| Vorlage | Datei | Betreff |
|---|---|---|
| Invite user | [`supabase/templates/invite.html`](../supabase/templates/invite.html) | Einladung zu Bond Portfolio Overview |
| Magic link or OTP | [`supabase/templates/magic-link.html`](../supabase/templates/magic-link.html) | Dein Anmelde-Link |

Die eigenen Vorlagen sind wichtig: Mail-Filter wie Microsoft Safe Links öffnen jeden Link vorab. Den Link der Standardvorlage verbrauchen sie damit, den eigenen erst ein Klick auf der Seite.

## 5. GitHub einstellen

Unter **Settings**:

1. **Pages:** Source «GitHub Actions».
2. **Rulesets → New ruleset → Import a ruleset:** Datei [`.github/ruleset-main.json`](../.github/ruleset-main.json) wählen, dann «Create». Danach geht nichts mehr direkt auf `main`, und rote Prüfungen sperren den Merge.
3. **Advanced Security:** Dependabot alerts, Push protection, CodeQL analysis (Set up → Default) und Private vulnerability reporting einschalten.
4. **General → Pull Requests:** nur «Allow squash merging», dazu «Automatically delete head branches».

## 6. Website mit Supabase verbinden

Die Project ID steht in Supabase unter **Project Settings → General**, der Publishable Key unter **Project Settings → API Keys**. Er beginnt mit `sb_publishable_` und darf öffentlich sein. Einen Secret Key lehnt das Skript ab.

```
git switch -c chore/supabase
node scripts/configure.mjs https://<Project ID>.supabase.co <Publishable Key>
node scripts/check-supabase.mjs
git commit -am "Connect Supabase project"
git push -u origin chore/supabase
```

`check-supabase` meldet fehlende Tabellen und vergessene Schalter aus Schritt 2. Ist alles in Ordnung, den Pull Request öffnen und übernehmen. Danach veröffentlicht «Deploy» die Seite.

## 7. Erste Person einladen

1. **Authentication → Users → Add user → Send invitation.** Nicht «Create new user»: So angelegte Personen gehören nicht zum Team und sehen nichts.
2. In der E-Mail auf «Einladung annehmen» klicken und ein Passwort wählen. Der Hub erscheint, unter «Konto» steht das Team.
3. Gegenprobe: Mit einer nicht eingeladenen Adresse einen Anmelde-Link anfordern. Es kommt keine E-Mail.

## 8. Eigene Domain, bevor echte Portfolios hineinkommen

Alle Seiten unter `githomashub.github.io` gelten für den Browser als dieselbe Website. Sie teilen sich den Speicher und ab Etappe 3 auch die Freigabe für das lokale Programm. Mit einer eigenen Domain ist das Tool getrennt:

1. Beim Domain-Anbieter einen CNAME setzen, zum Beispiel `bonds.deine-firma.ch` auf `githomashub.github.io`.
2. Die Domain im GitHub-Profil unter **Settings → Pages** bestätigen, damit niemand sonst sie übernehmen kann.
3. Im Repo unter **Settings → Pages** als «Custom domain» eintragen und «Enforce HTTPS» einschalten.
4. In Supabase die Site URL anpassen.

## Im Betrieb

| Fall | Vorgehen |
|---|---|
| Einladung abgelaufen (nach 1 Stunde) | Dieselbe Adresse nochmals einladen |
| Passwort vergessen | «Anmelde-Link anfordern», danach unter «Konto» ein neues wählen |
| Jemand verlässt das Team | Authentication → Users → Person löschen. Der Zugriff endet sofort |
| Pull Request mit neuer Migration | Vor dem Merge einspielen (Schritt 3), dann den Check `supabase` wiederholen |
| Projekt pausiert | Im Supabase-Dashboard wieder starten |
| Links sollen länger gelten | «Email OTP expiration» unter «Email», höchstens 86400 Sekunden. Gilt für Einladungen und Anmelde-Links, Text der Vorlagen anpassen |

## Lokal ansehen

In PowerShell `py -m http.server 8765 -d src`, in WSL `python3 -m http.server 8765 -d src`. Dann <http://localhost:8765/> öffnen.
