// Rahmen der App: Navigation (Leiste unten am Handy, links ab 600 px) und Inhalt.
import { h, icon } from '../ui.js';
import { ROUTES } from '../routes.js';

export function createShell() {
  const item = (route, cls) => h('a', { class: `nav__item ${cls}`, href: `#/${route.id}`, 'data-route': route.id },
    h('span', { class: 'nav__indicator' }, icon(route.id)), route.label);
  const nav = h('nav', { class: 'nav', 'aria-label': 'Hauptnavigation' },
    ROUTES.map((route) => item(route, route.mobile ? '' : 'nav__item--wide')),
    item({ id: 'mehr', label: 'Mehr' }, 'nav__item--compact'));
  const main = h('main', { class: 'content', id: 'main' });
  const skip = h('a', { class: 'skip-link', href: '#main', onclick: (e) => {
    e.preventDefault(); // der Hash gehört der Navigation
    main.querySelector('h1')?.focus();
  } }, 'Zum Inhalt springen');

  return {
    element: h('div', { class: 'app' }, skip, nav, main),
    main,
    select(id) {
      const underMore = !ROUTES.find((route) => route.id === id)?.mobile;
      for (const link of nav.children) {
        const own = link.dataset.route === id;
        if (own) link.setAttribute('aria-current', 'page');
        else if (link.dataset.route === 'mehr' && underMore) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    },
  };
}
