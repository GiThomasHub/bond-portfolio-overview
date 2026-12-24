// Alles vor der App: anmelden, Einladung annehmen, Passwort wählen, Hinweise bei Problemen.
import { h, s, APP_NAME } from '../ui.js';
import { createForm } from '../form.js';
import { checkEmail, checkFilledPassword, checkNewPassword, PASSWORD_MIN } from '../rules.js';

// Renditekurve mit Bonds darauf: das Motiv der App
const curve = () => s('svg', { class: 'auth__curve', viewBox: '0 0 400 180', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' },
  s('path', { class: 'auth__grid', d: 'M0 40H400M0 90H400M0 140H400' }),
  s('path', { class: 'auth__line', d: 'M8 160C60 92 140 62 392 44' }),
  [[44, 128], [96, 70], [150, 88], [214, 56], [276, 64], [338, 34]].map(([cx, cy]) => s('circle', { class: 'auth__dot', cx, cy, r: 7 })));

const layout = (...content) => h('div', { class: 'auth' },
  h('div', { class: 'auth__brand' },
    h('p', { class: 'auth__name' }, APP_NAME),
    curve()),
  h('main', { class: 'auth__main', id: 'main' }, h('div', { class: 'auth__box' }, content)));

const note = (text) => text && h('p', { class: 'note', role: 'status' }, text);
const textButton = (label, onclick) => h('button', { class: 'btn btn--text', type: 'button', onclick }, label);

const newPasswordField = {
  id: 'new-password', label: 'Neues Passwort', type: 'password', autocomplete: 'new-password',
  hint: `Mindestens ${PASSWORD_MIN} Zeichen, zum Beispiel vier zufällige Wörter`, check: checkNewPassword, showToggle: true,
};

export const loginView = ({ api, message, email = '', onDone, onLink }) => {
  const form = createForm({
    label: 'Anmelden', submitLabel: 'Anmelden', busyLabel: 'Wird angemeldet …',
    fields: [
      { id: 'email', label: 'E-Mail-Adresse', type: 'email', autocomplete: 'username', check: checkEmail, value: email },
      { id: 'password', label: 'Passwort', type: 'password', autocomplete: 'current-password', check: checkFilledPassword, showToggle: true },
    ],
    onSubmit: async (values) => {
      await api.signIn(values.email.trim(), values.password);
      await onDone();
    },
  });
  return layout(
    h('h1', null, 'Anmelden'),
    h('p', { class: 'lead' }, 'Zugang gibt es nur auf Einladung.'),
    note(message),
    form,
    h('div', { class: 'auth__alt' },
      h('h2', null, 'Passwort vergessen?'),
      h('p', null, 'Melde dich mit einem Link per E-Mail an und wähle danach unter «Konto» ein neues.'),
      textButton('Anmelde-Link anfordern', () => onLink(form.elements.email.value))));
};

export const linkView = ({ api, email, redirectTo, onSent, onBack }) => layout(
  h('h1', null, 'Anmelde-Link anfordern'),
  h('p', { class: 'lead' }, 'Du bekommst eine E-Mail mit einem Link, der einmal funktioniert.'),
  createForm({
    label: 'Anmelde-Link anfordern', submitLabel: 'Link senden', busyLabel: 'Wird gesendet …',
    fields: [{ id: 'email', label: 'E-Mail-Adresse', type: 'email', autocomplete: 'email', check: checkEmail, value: email }],
    onSubmit: async (values) => {
      const address = values.email.trim();
      await api.sendLink(address, redirectTo);
      onSent(address);
    },
    after: textButton('Zurück zur Anmeldung', onBack),
  }));

// Bewusst gleich für eingeladene und fremde Adressen
export const linkSentView = ({ email, onBack }) => layout(
  h('h1', null, 'Sieh im Posteingang nach'),
  h('p', { class: 'lead' }, 'Ist ', h('strong', null, email), ' freigeschaltet, kommt in den nächsten Minuten eine E-Mail mit dem Link.'),
  h('p', null, 'Nichts angekommen? Prüfe den Spam-Ordner. Hast du deine Einladung noch nicht angenommen, brauchst du zuerst eine neue Einladung.'),
  h('div', { class: 'actions' }, h('button', { class: 'btn btn--outlined', type: 'button', onclick: onBack }, 'Zurück zur Anmeldung')));

export const confirmView = ({ api, link, onDone, onBack }) => {
  const invite = link.type === 'invite';
  const title = invite ? 'Einladung annehmen' : 'Mit dem Link anmelden';
  return layout(
    h('h1', null, title),
    h('p', { class: 'lead' }, invite
      ? 'Damit bestätigst du deine E-Mail-Adresse. Danach wählst du ein Passwort.'
      : 'Der Link funktioniert einmal. Du bleibst angemeldet, bis du diesen Tab schliesst.'),
    createForm({
      label: title, fields: [], submitLabel: invite ? 'Einladung annehmen' : 'Jetzt anmelden', busyLabel: 'Wird geprüft …',
      onSubmit: async () => {
        await api.confirmLink(link);
        await onDone();
      },
      after: textButton('Zur Anmeldung', onBack),
    }));
};

export const firstPasswordView = ({ api, onDone }) => layout(
  h('h1', null, 'Passwort wählen'),
  h('p', { class: 'lead' }, 'Deine Adresse ', h('strong', null, api.user.email), ' ist bestätigt.'),
  createForm({
    label: 'Passwort wählen', submitLabel: 'Passwort speichern', busyLabel: 'Wird gespeichert …',
    fields: [newPasswordField],
    onSubmit: async (values) => {
      await api.setPassword(values['new-password']);
      await onDone();
    },
  }));

// Hinweis ohne Formular: actions = [[Beschriftung, Funktion], …], die erste ist die Hauptaktion
export const noticeView = ({ title, text, actions = [] }) => layout(
  h('h1', null, title),
  h('p', { class: 'lead' }, text),
  h('div', { class: 'actions' }, actions.map(([label, onclick], i) =>
    h('button', { class: `btn ${i ? 'btn--text' : 'btn--filled'}`, type: 'button', onclick }, label))));

export { newPasswordField };
