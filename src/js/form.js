// Formular nach den Regeln aus forms-ux: Prüfung beim Absenden, Fehler am Feld, Zusammenfassung ab zwei Fehlern,
// Taste bleibt immer aktiv, Eingaben bleiben stehen, ein behobener Fehler verschwindet sofort.
import { h, icon, markError } from './ui.js';
import { messageFor } from './messages.js';

function createField({ id, label, type = 'text', autocomplete, hint, check, showToggle = false, value = '' }) {
  const input = h('input', { class: 'field__input', id, name: id, type, autocomplete, required: true, placeholder: ' ', spellcheck: 'false', autocapitalize: 'none' });
  input.value = value;
  const hintEl = h('p', { class: 'field__support', id: `${id}-hint` }, hint);
  const errorEl = h('p', { class: 'field__support field__error', id: `${id}-error`, hidden: true });

  const setError = (text) => {
    errorEl.textContent = text ?? '';
    errorEl.hidden = !text;
    hintEl.hidden = Boolean(text) || !hint;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    const described = text ? errorEl.id : hint ? hintEl.id : null;
    if (described) input.setAttribute('aria-describedby', described);
    else input.removeAttribute('aria-describedby');
  };
  setError(null);

  const toggle = showToggle && h('label', { class: 'choice' },
    h('input', { type: 'checkbox', 'aria-controls': id, onchange: (e) => { input.type = e.target.checked ? 'text' : 'password'; } }),
    'Passwort anzeigen');

  return {
    id, input, setError,
    error: () => check(input.value),
    get invalid() { return input.hasAttribute('aria-invalid'); },
    element: h('div', { class: 'field-group' },
      h('div', { class: 'field' }, input, h('label', { class: 'field__label', for: id }, label), icon('fehler', 'icon field__error-icon'), hintEl, errorEl),
      toggle),
  };
}

// onSubmit(values) wirft bei Problemen einen ApiError; der Text dazu kommt aus messages.js.
export function createForm({ label, fields, submitLabel, busyLabel, onSubmit, after }) {
  const controls = fields.map(createField);
  const alert = h('div', { class: 'error-summary', role: 'alert', tabindex: '-1', hidden: true });
  const submit = h('button', { class: 'btn btn--filled', type: 'submit' }, submitLabel);
  let busy = false;

  function showAlert(...content) {
    alert.replaceChildren(...content);
    alert.hidden = content.length === 0;
  }

  function showErrors(failed) {
    markError(failed.length > 0);
    if (failed.length < 2) return showAlert();
    return showAlert(
      h('p', { class: 'error-summary__title' }, 'Prüfe deine Angaben'),
      h('ul', null, failed.map(({ control, text }) => h('li', null,
        h('a', { href: `#${control.id}`, onclick: (e) => { e.preventDefault(); control.input.focus(); } }, text)))));
  }

  const form = h('form', {
    class: 'form', novalidate: true, method: 'post', 'aria-label': label,
    oninput: (e) => {
      const control = controls.find((c) => c.input === e.target);
      if (!control?.invalid || control.error()) return;
      control.setError(null);
      showErrors(controls.filter((c) => c.invalid).map((c) => ({ control: c, text: c.error() })));
    },
    onsubmit: async (e) => {
      e.preventDefault();
      if (busy) return;
      const failed = controls.map((control) => ({ control, text: control.error() })).filter((f) => f.text);
      controls.forEach((control) => control.setError(failed.find((f) => f.control === control)?.text ?? null));
      showErrors(failed);
      if (failed.length === 1) failed[0].control.input.focus();
      if (failed.length > 1) alert.focus();
      if (failed.length) return;

      busy = true;
      form.setAttribute('aria-busy', 'true');
      submit.textContent = busyLabel;
      try {
        await onSubmit(Object.fromEntries(controls.map((c) => [c.id, c.input.value])), { form, controls });
      } catch (error) {
        if (!form.isConnected) return; // Ansicht hat inzwischen gewechselt, z. B. Sitzung abgelaufen
        markError(true);
        showAlert(h('p', null, messageFor(error)));
        alert.focus();
      } finally {
        busy = false;
        form.removeAttribute('aria-busy');
        submit.textContent = submitLabel;
      }
    },
  }, alert, controls.map((c) => c.element), h('div', { class: 'actions' }, submit, after));

  return form;
}
