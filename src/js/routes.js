// Seiten der App. id = Adresse (#/id) und Symbol. mobile: steht am Handy direkt in der Leiste, der Rest unter «Mehr».
export const ROUTES = [
  {
    id: 'hub', label: 'Hub', mobile: true, title: 'Was heute zählt',
    lead: 'Ratingänderungen, Kursbewegungen und Verfälle auf einen Blick',
    empty: { title: 'Noch keine Portfolios', text: 'Sobald eine Bondliste und ein Portfolio hochgeladen sind, steht hier zuoberst, was Aufmerksamkeit braucht.', link: ['daten', 'Zu den Daten'] },
  },
  {
    id: 'bonds', label: 'Bonds', mobile: true, title: 'Bonds filtern',
    lead: 'Alle Titel der Bondliste nach deinen Kriterien',
    empty: { title: 'Noch keine Bondliste', text: 'Nach dem ersten Upload filterst du hier nach Kurs, Kursbewegung, Rendite, Duration, Rating und Verfall.', link: ['daten', 'Zu den Daten'] },
  },
  {
    id: 'vergleich', label: 'Vergleich', title: 'Günstig oder teuer?',
    lead: 'Jeder Titel gegen vergleichbare Bonds, den Marktindex und die eigene Historie',
    empty: { title: 'Noch nichts zu vergleichen', text: 'Für den Vergleich braucht es eine Bondliste und Kurse von Bloomberg.', link: ['daten', 'Zu den Daten'] },
  },
  {
    id: 'portfolios', label: 'Portfolios', mobile: true, title: 'Portfolios',
    lead: 'Alle im Team sehen alle Portfolios',
    empty: { title: 'Noch keine Portfolios', text: 'Portfolios erscheinen hier unter einem Kürzel wie P-001. Kundennamen werden nicht gespeichert.', link: ['daten', 'Zu den Daten'] },
  },
  {
    id: 'maerkte', label: 'Märkte', mobile: true, title: 'Zinsen, Notenbanken, Spreads',
    lead: 'Das Umfeld, gegen das jeder Bond beurteilt wird',
    empty: { title: 'Noch keine Marktdaten', text: 'Kurven und Spreads kommen von deinem Bloomberg Terminal und bleiben auf deinem PC.' },
  },
  {
    id: 'daten', label: 'Daten', title: 'Daten',
    lead: 'Bondliste, Portfolios und Stand der Kurse',
    empty: { title: 'Noch nichts hochgeladen', text: 'Der Upload für Excel und CSV kommt mit der nächsten Version.' },
  },
  { id: 'konto', label: 'Konto', title: 'Konto' },
];

const EXTRA = [{ id: 'mehr', label: 'Mehr', title: 'Mehr' }];

export const findRoute = (hash) => {
  const id = /^#\/([a-z]+)/.exec(hash ?? '')?.[1];
  return [...ROUTES, ...EXTRA].find((route) => route.id === id) ?? null;
};
