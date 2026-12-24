"""Browsertest: alle Wege in die App und wieder hinaus, gegen einen nachgebauten Supabase-Dienst.

Aufruf:  python3 test/e2e/login_test.py [--shots ordner]
Braucht: pip install -r test/e2e/requirements.txt und ein installiertes Google Chrome.
"""

import argparse
import functools
import http.server
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from fake_supabase import FakeSupabase  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
SUPABASE = 'https://abcdefghijklmnopqrst.supabase.co'
KEY = 'sb_publishable_browsertest0000000'
PAGES = {
    'hub': 'Was heute zählt',
    'bonds': 'Bonds filtern',
    'vergleich': 'Günstig oder teuer?',
    'portfolios': 'Portfolios',
    'maerkte': 'Zinsen, Notenbanken, Spreads',
    'daten': 'Daten',
    'konto': 'Konto',
}


def serve(folder):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=folder))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}'


class Run:
    def __init__(self, browser, base, shots):
        self.browser, self.base, self.shots = browser, base, shots
        self.problems, self.passed = [], 0

    def open(self, path='', *, supabase=None, viewport=(1280, 800), folder='app', **options):
        """Neues Fenster wie bei einer neuen Person: eigener Speicher, eigener Dienst."""
        context = self.browser.new_context(viewport={'width': viewport[0], 'height': viewport[1]}, locale='de-CH', **options)
        fake = supabase or FakeSupabase()
        context.route(f'{SUPABASE}/**', fake.handle)
        page = context.new_page()
        page.set_default_timeout(5000)
        # Antworten mit Fehlerstatus protokolliert Chrome selbst; alles andere (Skriptfehler, CSP) ist ein Befund
        page.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and self.problems.append(m.text))
        page.on('pageerror', lambda e: self.problems.append(str(e)))
        page.goto(f'{self.base}/{folder}/{path}')
        return page, fake

    def shot(self, page, name):
        if self.shots:
            page.screenshot(path=str(self.shots / f'{name}.png'), full_page=True)

    def check(self, name, test):
        test(self)
        self.passed += 1
        print(f'ok  {name}')


def heading(page, text):
    expect(page.get_by_role('heading', level=1)).to_have_text(text)
    expect(page.get_by_role('heading', level=1)).to_have_count(1)


def sign_in(page, email='anna@example.ch', password='velo tanne regal'):
    page.get_by_label('E-Mail-Adresse').fill(email)
    page.get_by_label('Passwort', exact=True).fill(password)
    page.get_by_role('button', name='Anmelden', exact=True).click()


def stored(page):
    return page.evaluate('[sessionStorage.length, localStorage.length]')


def password_login(run):
    page, _ = run.open()
    heading(page, 'Anmelden')
    expect(page).to_have_title('Anmelden – Bond Portfolio Overview')
    run.shot(page, 'login')
    button = page.get_by_role('button', name='Anmelden', exact=True)
    button.click()
    expect(page.get_by_role('alert')).to_be_focused()
    expect(page.get_by_role('alert').get_by_role('link')).to_have_count(2)
    expect(page).to_have_title('Fehler: Anmelden – Bond Portfolio Overview')
    run.shot(page, 'login-fehler')
    page.get_by_role('link', name='Gib dein Passwort ein.').click()
    expect(page.get_by_label('Passwort', exact=True)).to_be_focused()
    page.get_by_label('E-Mail-Adresse').fill('anna@example.ch')
    expect(page.get_by_role('alert')).to_be_hidden()  # nur noch ein Fehler, er steht am Feld
    button.click()
    expect(page.get_by_label('Passwort', exact=True)).to_be_focused()
    sign_in(page, password='falsch')
    expect(page.get_by_role('alert')).to_contain_text('E-Mail-Adresse oder Passwort stimmt nicht')
    expect(page.get_by_label('E-Mail-Adresse')).to_have_value('anna@example.ch')
    page.get_by_label('Passwort anzeigen').check()
    expect(page.get_by_label('Passwort', exact=True)).to_have_attribute('type', 'text')
    sign_in(page)
    heading(page, 'Was heute zählt')
    assert stored(page) == [1, 0], 'Sitzung gehört nur in sessionStorage'
    page.reload()
    heading(page, 'Was heute zählt')


def navigation(run):
    page, _ = run.open('#/maerkte')
    sign_in(page)
    heading(page, PAGES['maerkte'])  # gewünschte Seite bleibt über die Anmeldung erhalten
    nav = page.get_by_role('navigation', name='Hauptnavigation')
    expect(nav.get_by_role('link')).to_have_count(7)
    for route, title in PAGES.items():
        nav.locator(f'[data-route={route}]').click()
        heading(page, title)
        expect(page).to_have_title(f'{title} – Bond Portfolio Overview')
        expect(page.get_by_role('heading', level=1)).to_be_focused()
        expect(nav.locator('[aria-current=page]')).to_have_attribute('data-route', route)
        run.shot(page, route)
    page.go_back()
    heading(page, 'Daten')
    page.keyboard.press('Tab')
    page.evaluate("document.querySelector('.skip-link').focus()")
    page.keyboard.press('Enter')
    expect(page.get_by_role('heading', level=1)).to_be_focused()
    assert page.url.endswith('#/daten'), page.url
    page.evaluate("location.hash = '#/gibtsnicht'")
    heading(page, 'Was heute zählt')


def phone(run):
    page, _ = run.open(viewport=(390, 780), has_touch=True, is_mobile=True)
    run.shot(page, 'handy-login')
    sign_in(page)
    heading(page, 'Was heute zählt')
    nav = page.get_by_role('navigation', name='Hauptnavigation')
    expect(nav.get_by_role('link')).to_have_text(['Hub', 'Bonds', 'Portfolios', 'Märkte', 'Mehr'])
    run.shot(page, 'handy-hub')
    nav.get_by_role('link', name='Mehr').click()
    heading(page, 'Mehr')
    run.shot(page, 'handy-mehr')
    page.get_by_role('main').get_by_role('link', name='Vergleich').click()
    heading(page, 'Günstig oder teuer?')
    expect(nav.get_by_role('link', name='Mehr')).to_have_attribute('aria-current', 'true')


def sign_out(run):
    page, fake = run.open('#/konto')
    sign_in(page)
    heading(page, 'Konto')
    expect(page.get_by_role('listitem')).to_have_text(['anna@example.chdu', 'beat@example.ch'])
    page.get_by_role('button', name='Abmelden').click()
    heading(page, 'Anmelden')
    expect(page.get_by_role('status')).to_have_text('Du bist abgemeldet.')
    assert stored(page) == [0, 0]
    assert not fake.sessions, 'Sitzung auch auf dem Server beendet'
    page.go_back()
    expect(page.get_by_role('navigation')).to_have_count(0)


def change_password(run):
    page, fake = run.open('#/konto')
    sign_in(page)
    field = page.get_by_label('Neues Passwort')
    button = page.get_by_role('button', name='Passwort ändern')
    field.fill('zu kurz')
    button.click()
    expect(field).to_be_focused()
    expect(field).to_have_attribute('aria-invalid', 'true')
    expect(page.locator('#new-password-error')).to_contain_text('mindestens 12 Zeichen')
    field.fill('velo tanne regal')
    expect(field).not_to_have_attribute('aria-invalid', 'true')
    button.click()
    expect(page.get_by_role('alert')).to_contain_text('bisheriges Passwort')
    field.fill('lampe fluss kaktus')
    button.click()
    expect(page.get_by_role('status')).to_contain_text('Passwort geändert')
    expect(field).to_have_value('')
    assert fake.people['anna@example.ch']['password'] == 'lampe fluss kaktus'


def request_link(run):
    page, fake = run.open()
    page.get_by_label('E-Mail-Adresse').fill('anna@example.ch')
    page.get_by_role('button', name='Anmelde-Link anfordern').click()
    heading(page, 'Anmelde-Link anfordern')
    texts = []
    for address in ['anna@example.ch', 'fremd@example.ch', 'beat@example.ch']:
        expect(page.get_by_label('E-Mail-Adresse')).to_be_visible()
        page.get_by_label('E-Mail-Adresse').fill(address)
        page.get_by_role('button', name='Link senden').click()
        heading(page, 'Sieh im Posteingang nach')
        texts.append(page.get_by_role('main').inner_text().replace(address, 'X'))
        run.shot(page, 'link-gesendet')
        page.get_by_role('button', name='Zurück zur Anmeldung').click()
        heading(page, 'Anmelden')
        expect(page.get_by_label('E-Mail-Adresse')).to_have_value(address)
        page.get_by_role('button', name='Anmelde-Link anfordern').click()
    assert len(set(texts)) == 1, 'Antwort verrät, wer eingeladen ist'
    assert fake.mails == ['anna@example.ch']


def invite_with_own_template(run):
    fake = FakeSupabase()
    fake.links['einladung-beat-1'] = 'beat@example.ch'
    page, _ = run.open('#/bestaetigen?token_hash=einladung-beat-1&type=invite', supabase=fake)
    heading(page, 'Einladung annehmen')
    assert 'einladung-beat-1' not in page.url
    assert fake.redeemed == 0, 'Öffnen allein darf den Link nicht verbrauchen (Safe Links)'
    run.shot(page, 'einladung')
    page.get_by_role('button', name='Einladung annehmen').click()
    heading(page, 'Passwort wählen')
    run.shot(page, 'passwort')
    page.get_by_label('Neues Passwort').fill('wolke brot leiter')
    page.get_by_role('button', name='Passwort speichern').click()
    heading(page, 'Was heute zählt')
    again, _ = run.open(supabase=fake)
    sign_in(again, 'beat@example.ch', 'wolke brot leiter')
    heading(again, 'Was heute zählt')
    used, _ = run.open('#/bestaetigen?token_hash=einladung-beat-1&type=invite', supabase=fake)
    used.get_by_role('button', name='Einladung annehmen').click()
    expect(used.get_by_role('alert')).to_contain_text('abgelaufen oder wurde schon benutzt')
    used.get_by_role('button', name='Zur Anmeldung').click()
    heading(used, 'Anmelden')


def invite_with_default_template(run):
    fake = FakeSupabase()
    tokens = fake.session_for('beat@example.ch')
    page, _ = run.open(
        f'#access_token={tokens["access_token"]}&expires_in=3600&refresh_token={tokens["refresh_token"]}&token_type=bearer&type=invite',
        supabase=fake,
    )
    heading(page, 'Passwort wählen')
    assert 'access_token' not in page.url
    page.get_by_label('Neues Passwort').fill('wolke brot leiter')
    page.get_by_role('button', name='Passwort speichern').click()
    heading(page, 'Was heute zählt')


def link_in_open_tab(run):
    page, fake = run.open()
    heading(page, 'Anmelden')
    fake.links['anmeldung-anna-1'] = 'anna@example.ch'
    page.evaluate("location.hash = '#/bestaetigen?token_hash=anmeldung-anna-1&type=email'")
    heading(page, 'Mit dem Link anmelden')
    page.get_by_role('button', name='Jetzt anmelden').click()
    heading(page, 'Was heute zählt')


def expired_link(run):
    page, _ = run.open('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid&sb=')
    heading(page, 'Anmelden')
    expect(page.get_by_role('status')).to_contain_text('Dieser Link ist abgelaufen')
    broken, _ = run.open('#access_token=unsinn&refresh_token=x&type=invite')
    heading(broken, 'Anmelden')
    assert stored(broken) == [0, 0]


def not_invited(run):
    page, _ = run.open()
    sign_in(page, 'carla@example.ch', 'selbst registriert')
    heading(page, 'Kein Zugang')
    expect(page.get_by_role('navigation')).to_have_count(0)
    run.shot(page, 'kein-zugang')
    page.get_by_role('button', name='Abmelden').click()
    heading(page, 'Anmelden')


def session_ends(run):
    page, fake = run.open('#/konto')
    sign_in(page)
    heading(page, 'Konto')
    fake.sessions.clear()  # Person gelöscht oder auf einem anderen Gerät abgemeldet
    page.get_by_label('Neues Passwort').fill('lampe fluss kaktus')
    page.get_by_role('button', name='Passwort ändern').click()
    heading(page, 'Anmelden')
    expect(page.get_by_role('status')).to_contain_text('Sitzung ist abgelaufen')
    sign_in(page)
    heading(page, 'Konto')  # zurück auf der Seite von vorher


def offline(run):
    page, fake = run.open()
    fake.offline = True
    sign_in(page)
    expect(page.get_by_role('alert')).to_contain_text('Keine Verbindung')
    fake.offline = False
    sign_in(page)
    heading(page, 'Was heute zählt')
    fake.offline = True
    page.reload()
    heading(page, 'Daten nicht erreichbar')
    run.shot(page, 'offline')
    fake.offline = False
    page.get_by_role('button', name='Nochmals versuchen').click()
    heading(page, 'Was heute zählt')


def locked_down(run):
    page, _ = run.open()
    reached = page.evaluate("""async () => {
      const tries = { fremderServer: () => fetch('https://example.com/'), anderesProjekt: () => fetch('https://zzzzzzzzzzzzzzzzzzzz.supabase.co/'),
        html: () => { document.body.innerHTML = '<p>x</p>'; },
        skript: () => {
          const script = document.createElement('script');
          script.append('window.eingeschleust = true');
          document.body.append(script);
          if (!window.eingeschleust) throw new Error('gesperrt');
        } };
      const open = [];
      for (const [name, run] of Object.entries(tries)) { try { await run(); open.push(name); } catch { /* gesperrt, wie es sein soll */ } }
      return open;
    }""")
    assert reached == [], f'CSP lässt durch: {reached}'
    run.problems.clear()  # die Sperren von oben erscheinen in der Konsole
    framed, _ = run.open('rahmen.html', folder='rahmen')
    frame = framed.frame_locator('iframe')
    expect(frame.get_by_role('heading', level=1)).to_have_text('Öffne die Seite direkt')
    expect(frame.get_by_role('textbox')).to_have_count(0)


def not_configured(run):
    page, _ = run.open(folder='roh')
    heading(page, 'Noch nicht eingerichtet')


TESTS = {
    'Anmelden mit Passwort, Fehler am richtigen Ort': password_login,
    'Navigation, Titel, Fokus, Zurück-Taste': navigation,
    'Handy: Leiste mit fünf Zielen, Rest unter Mehr': phone,
    'Abmelden räumt auf': sign_out,
    'Passwort ändern': change_password,
    'Anmelde-Link: gleiche Antwort für alle Adressen': request_link,
    'Einladung über eigene Vorlage, Link nur einmal gültig': invite_with_own_template,
    'Einladung über Standardvorlage': invite_with_default_template,
    'E-Mail-Link im offenen Tab': link_in_open_tab,
    'Abgelaufener und kaputter Link': expired_link,
    'Nicht eingeladen: kein Zugang': not_invited,
    'Sitzung endet mitten in der Arbeit': session_ends,
    'Ohne Netz': offline,
    'Sperren: fremde Server, HTML, eingebettete Fenster': locked_down,
    'Ohne Supabase-Projekt': not_configured,
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--shots', type=Path)
    shots = parser.parse_args().shots
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
        # Kopie der Website verbinden wie in der Anleitung; das prüft configure.mjs gleich mit
        for folder in ('src', 'scripts'):
            shutil.copytree(REPO / folder, Path(tmp, 'repo', folder))
        site = Path(tmp, 'site')
        shutil.copytree(REPO / 'src', site / 'roh')
        # Unverbunden, auch wenn das Repo schon mit einem echten Projekt verbunden ist
        config = site / 'roh' / 'config.js'
        unset = re.sub(r"(SUPABASE_URL: ')[^']*", r'\1https://YOUR-PROJECT-REF.supabase.co', config.read_text(encoding='utf-8'))
        config.write_text(unset, encoding='utf-8')
        subprocess.run(['node', 'scripts/configure.mjs', SUPABASE, KEY], cwd=Path(tmp, 'repo'), check=True, stdout=subprocess.DEVNULL)
        shutil.copytree(Path(tmp, 'repo', 'src'), site / 'app')
        (site / 'rahmen').mkdir()
        (site / 'rahmen' / 'rahmen.html').write_text(
            '<!doctype html><title>x</title><iframe src="../app/" width="900" height="600"></iframe>'
        )
        browser = playwright.chromium.launch(channel='chrome')
        run = Run(browser, serve(site), shots)
        for name, test in TESTS.items():
            run.check(name, test)
        browser.close()
    if run.problems:
        sys.exit('Fehler in der Browser-Konsole:\n' + '\n'.join(run.problems))
    print(f'{run.passed} Abläufe bestanden, Browser-Konsole sauber')


if __name__ == '__main__':
    main()
