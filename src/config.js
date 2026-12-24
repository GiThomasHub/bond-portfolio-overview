// Öffentliche Konfiguration. Der Publishable Key ist für den Browser bestimmt, den Schutz übernehmen die
// Zugriffsregeln in der Datenbank. Nie einen Secret Key (sb_secret_…) oder service_role-Key eintragen.
// Setzen mit: node scripts/configure.mjs <Project-URL> <Publishable Key>   (passt auch die CSP in index.html an)
export const CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_REPLACE_ME',
};

export const isConfigured = (c = CONFIG) =>
  !c.SUPABASE_URL.includes('YOUR-PROJECT-REF') && !c.SUPABASE_PUBLISHABLE_KEY.includes('REPLACE_ME');
