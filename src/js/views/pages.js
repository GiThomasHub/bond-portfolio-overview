// Inhalte der Seiten. Bis zum Upload zeigen die Fachseiten, was hier stehen wird und was dafür fehlt.
import { h, icon } from '../ui.js';
import { createForm } from '../form.js';
import { ROUTES } from '../routes.js';
import { newPasswordField } from './auth.js';

const head = (route) => h('header', { class: 'page-head' },
  h('h1', null, route.title),
  route.lead && h('p', { class: 'lead' }, route.lead));

export const emptyPage = (route) => h('div', { class: 'page' }, head(route),
  h('section', { class: 'card empty' },
    icon(route.id, 'icon empty__icon'),
    h('h2', null, route.empty.title),
    h('p', null, route.empty.text),
    route.empty.link && h('a', { class: 'btn btn--tonal', href: `#/${route.empty.link[0]}` }, route.empty.link[1])));

export const morePage = (route) => h('div', { class: 'page' }, head(route),
  h('ul', { class: 'card link-list' }, ROUTES.filter((r) => !r.mobile).map((r) =>
    h('li', null, h('a', { href: `#/${r.id}` }, icon(r.id), h('span', null, r.label), icon('weiter'))))));

export function accountPage(route, { api, team, version, onSignOut }) {
  const done = h('p', { class: 'note', role: 'status' });
  const passwordForm = createForm({
    label: 'Passwort ändern', fields: [newPasswordField], submitLabel: 'Passwort ändern', busyLabel: 'Wird geändert …',
    onSubmit: async (values, { form }) => {
      done.textContent = '';
      await api.setPassword(values['new-password']);
      form.reset();
      form.elements['new-password'].type = 'password';
      done.textContent = 'Passwort geändert. Andere Geräte sind jetzt abgemeldet.';
    },
  });
  return h('div', { class: 'page' }, head(route),
    h('section', { class: 'card' },
      h('h2', null, 'Angemeldet'),
      h('p', null, 'Du bist als ', h('strong', null, api.user.email), ' angemeldet. Die Anmeldung endet, wenn du diesen Tab schliesst.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn--outlined', type: 'button', onclick: onSignOut }, 'Abmelden'))),
    h('section', { class: 'card' },
      h('h2', null, 'Passwort ändern'),
      passwordForm, done),
    h('section', { class: 'card' },
      h('h2', null, `Team (${team.length})`),
      h('p', null, 'Alle hier sehen alle Portfolios. Neue Personen kommen nur per Einladung dazu.'),
      h('ul', { class: 'people' }, team.map((person) => h('li', null, person.email, person.user_id === api.user.id && h('span', { class: 'tag' }, 'du'))))),
    version && h('p', { class: 'version' }, version));
}
