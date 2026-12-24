// Schlanker Supabase-Client für Anmeldung und Abfragen, ohne Abhängigkeiten.
const SESSION_KEY = 'bpo.session';
const TIMEOUT_MS = 20_000;
// Supabase kennt die Sitzung nicht mehr (abgemeldet, abgelaufen oder Person gelöscht)
const SESSION_GONE = new Set(['session_not_found', 'session_expired', 'bad_jwt', 'user_not_found', 'refresh_token_not_found', 'refresh_token_already_used']);
// Antworten, die verraten würden, ob eine Adresse eingeladen ist. Die Oberfläche behandelt sie wie Erfolg.
const NOT_INVITED = new Set(['otp_disabled', 'signup_disabled', 'user_not_found']);

export class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

function errorCode(json, status) {
  if (typeof json?.error_code === 'string') return json.error_code;
  if (typeof json?.code === 'string') return json.code;
  return status === 429 ? 'over_request_rate_limit' : 'unknown';
}

export function readUser(jwt) {
  try {
    const bytes = Uint8Array.from(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    return claims.sub ? { id: claims.sub, email: claims.email ?? '' } : null;
  } catch {
    return null;
  }
}

// storage: sessionStorage. Alle GitHub-Pages-Seiten eines Kontos teilen sich eine Origin und damit auch localStorage.
// Mit sessionStorage endet die Anmeldung mit dem Tab, und andere Seiten finden keinen dauerhaft gespeicherten Zugang.
export function createApi({ url, key, storage, fetchFn = (...a) => fetch(...a), now = Date.now, onSignedOut = () => {} }) {
  let session = load();
  let refreshing = null;

  function load() {
    try {
      return JSON.parse(storage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  }

  function store(next) {
    session = next;
    try {
      if (next) storage.setItem(SESSION_KEY, JSON.stringify(next));
      else storage.removeItem(SESSION_KEY);
    } catch { /* Speicher gesperrt: Anmeldung gilt nur bis zum Neuladen */ }
  }

  function begin({ access_token, refresh_token, expires_in }) {
    const user = access_token && refresh_token ? readUser(access_token) : null;
    if (!user) throw new ApiError('unknown', 0);
    store({ access_token, refresh_token, expires_at: now() + (Number(expires_in) || 3600) * 1000, user });
  }

  function drop() {
    if (!session) return;
    store(null);
    onSignedOut();
  }

  async function call(path, { method = 'GET', body, token } = {}) {
    const headers = { apikey: key };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    let response;
    let text;
    try {
      response = await fetchFn(url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) });
      text = await response.text();
    } catch {
      throw new ApiError('network', 0);
    }
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch { /* kein JSON, z. B. Fehlerseite eines Proxys */ }
    if (!response.ok) throw new ApiError(errorCode(json, response.status), response.status);
    return json;
  }

  // Mehrere gleichzeitige Anfragen lösen nur eine Erneuerung aus.
  function refresh() {
    const before = session;
    refreshing ??= call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: before.refresh_token } })
      .then((next) => {
        if (session === before) begin(next); // inzwischen abgemeldet: Antwort verwerfen
      }, (error) => {
        if (error.status >= 400 && error.status < 500 && error.status !== 429 && session === before) drop();
        throw error;
      })
      .finally(() => { refreshing = null; });
    return refreshing;
  }

  async function authed(path, init) {
    if (session && session.expires_at - now() < 60_000) await refresh();
    if (!session) throw new ApiError('signed_out', 401);
    try {
      return await call(path, { ...init, token: session.access_token });
    } catch (error) {
      if (SESSION_GONE.has(error.code)) drop();
      if (error.status !== 401 || !session) throw error;
      await refresh();
      if (!session) throw new ApiError('signed_out', 401);
      return call(path, { ...init, token: session.access_token });
    }
  }

  return {
    get user() { return session?.user ?? null; },

    async signIn(email, password) {
      begin(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
    },

    // create_user: false → nur bereits eingeladene Adressen erhalten eine E-Mail
    async sendLink(email, redirectTo) {
      try {
        await call(`/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', body: { email, create_user: false } });
      } catch (error) {
        if (!NOT_INVITED.has(error.code)) throw error;
      }
    },

    async confirmLink({ tokenHash, type }) {
      begin(await call('/auth/v1/verify', { method: 'POST', body: { token_hash: tokenHash, type } }));
    },

    adoptSession: begin,

    async setPassword(password) {
      await authed('/auth/v1/user', { method: 'PUT', body: { password } });
    },

    async team() {
      return authed('/rest/v1/members?select=user_id,email&order=email');
    },

    async signOut() {
      const token = session?.access_token;
      store(null);
      if (!token) return;
      try {
        await call('/auth/v1/logout?scope=local', { method: 'POST', token });
      } catch { /* offline: lokal ist die Anmeldung trotzdem weg */ }
    },
  };
}
