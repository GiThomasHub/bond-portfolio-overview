import { CONFIG, isConfigured } from '../config.js';
import { createApi } from './api.js';
import { parseAuthLink } from './authlink.js';
import { messageFor } from './messages.js';
import { findRoute } from './routes.js';
import { show } from './ui.js';
import { confirmView, firstPasswordView, linkSentView, linkView, loginView, noticeView } from './views/auth.js';
import { accountPage, emptyPage, morePage } from './views/pages.js';
import { createShell } from './views/shell.js';

const root = document.getElementById('app');
const homeUrl = location.origin + location.pathname;
const start = findRoute(location.hash) ? location.hash : '#/hub'; // Seite, die nach dem Anmelden erscheint
let leaveApp = () => {}; // räumt die Navigation auf, solange die App offen ist

const api = createApi({
  url: CONFIG.SUPABASE_URL,
  key: CONFIG.SUPABASE_PUBLISHABLE_KEY,
  storage: sessionStorage,
  onSignedOut: () => showLogin({ message: 'Deine Sitzung ist abgelaufen. Melde dich neu an.' }),
});

const view = (element) => {
  leaveApp();
  show(root, element);
};

function showLogin({ message, email } = {}) {
  view(loginView({ api, message, email, onDone: openApp, onLink: showLink }));
}

function showLink(email) {
  view(linkView({
    api, email, redirectTo: homeUrl,
    onSent: (address) => view(linkSentView({ email: address, onBack: () => showLogin({ email: address }) })),
    onBack: () => showLogin({ email }),
  }));
}

const showFirstPassword = () => view(firstPasswordView({ api, onDone: openApp }));

async function signOut() {
  await api.signOut();
  history.replaceState(null, '', homeUrl);
  showLogin({ message: 'Du bist abgemeldet.' });
}

async function openApp() {
  let team;
  try {
    team = await api.team();
  } catch (error) {
    if (!api.user) return; // Sitzung abgelaufen, die Anmeldung wird schon gezeigt
    view(noticeView({
      title: 'Daten nicht erreichbar', text: messageFor(error),
      actions: [['Nochmals versuchen', openApp], ['Abmelden', signOut]],
    }));
    return;
  }
  if (!team.some((person) => person.user_id === api.user.id)) {
    view(noticeView({
      title: 'Kein Zugang', text: `${api.user.email} gehört nicht zum Team. Lass dich einladen und nimm die Einladung an.`,
      actions: [['Abmelden', signOut]],
    }));
    return;
  }
  if (!findRoute(location.hash)) history.replaceState(null, '', start);
  runApp(team, await readVersion());
}

function runApp(team, version) {
  const shell = createShell();
  const render = () => {
    if (!findRoute(location.hash)) history.replaceState(null, '', '#/hub');
    const route = findRoute(location.hash);
    const page = route.id === 'konto' ? accountPage(route, { api, team, version, onSignOut: signOut })
      : route.id === 'mehr' ? morePage(route)
        : emptyPage(route);
    shell.select(route.id);
    show(shell.main, page);
  };
  leaveApp();
  root.replaceChildren(shell.element);
  window.addEventListener('hashchange', render);
  leaveApp = () => {
    window.removeEventListener('hashchange', render);
    leaveApp = () => {};
  };
  render();
}

// version.json schreibt der Deploy-Workflow; lokal fehlt die Datei
async function readVersion() {
  try {
    const { version, built_at } = await (await fetch('version.json', { cache: 'no-store' })).json();
    return `Version ${version} vom ${new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' }).format(new Date(built_at))}`;
  } catch {
    return '';
  }
}

function boot() {
  // Nie in einem fremden Rahmen anmelden. GitHub Pages kann dafür keinen Header setzen.
  if (window.top !== window.self) {
    view(noticeView({ title: 'Öffne die Seite direkt', text: `In einem eingebetteten Fenster ist die Anmeldung gesperrt. Adresse: ${homeUrl}` }));
    return;
  }
  const link = parseAuthLink(location.hash);
  if (link) history.replaceState(null, '', homeUrl); // Schlüssel sofort aus Adresse und Verlauf entfernen
  if (!isConfigured()) {
    view(noticeView({ title: 'Noch nicht eingerichtet', text: 'Verbinde zuerst ein Supabase-Projekt. Die Schritte stehen in docs/setup.md.' }));
    return;
  }
  if (link?.kind === 'error') {
    showLogin({ message: messageFor(link) });
  } else if (link?.kind === 'confirm') {
    view(confirmView({ api, link, onDone: link.type === 'invite' ? showFirstPassword : openApp, onBack: () => showLogin() }));
  } else if (link?.kind === 'session') {
    try {
      api.adoptSession(link.session);
    } catch (error) {
      showLogin({ message: messageFor(error) });
      return;
    }
    if (link.type === 'invite') showFirstPassword();
    else openApp();
  } else if (api.user) {
    openApp();
  } else {
    showLogin();
  }
}

// E-Mail-Link in einem schon offenen Tab: Der Browser lädt dann nicht neu, sondern ändert nur den Hash.
window.addEventListener('hashchange', () => {
  if (parseAuthLink(location.hash)) location.reload();
});

boot();
