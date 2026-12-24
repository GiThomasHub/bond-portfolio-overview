// Liest E-Mail-Links von Supabase aus dem Hash der Adresse.
//
// Zwei Formen:
//   #/bestaetigen?token_hash=…&type=invite   eigene E-Mail-Vorlagen (supabase/templates). Der Link wird erst mit
//                                            einem Klick eingelöst; Prüfsysteme wie Safe Links verbrauchen ihn nicht.
//   #access_token=…&refresh_token=…          Standardvorlagen von Supabase. Der Link ist beim Öffnen schon eingelöst.
const TYPES = new Set(['invite', 'email', 'magiclink', 'recovery']);

export function parseAuthLink(hash) {
  const raw = String(hash ?? '').replace(/^#\/?/, '');

  const own = /^bestaetigen(?:\?(.*))?$/.exec(raw);
  if (own) {
    const params = new URLSearchParams(own[1] ?? '');
    const tokenHash = params.get('token_hash') ?? '';
    const type = params.get('type') ?? '';
    return /^[\w-]{10,200}$/.test(tokenHash) && TYPES.has(type)
      ? { kind: 'confirm', tokenHash, type }
      : { kind: 'error', code: 'otp_expired' };
  }

  if (!/(?:^|&)(?:access_token|error|error_code)=/.test(raw)) return null;
  const params = new URLSearchParams(raw);
  if (!params.get('access_token')) return { kind: 'error', code: params.get('error_code') ?? 'unknown' };
  return {
    kind: 'session',
    type: params.get('type') ?? '',
    session: {
      access_token: params.get('access_token'),
      refresh_token: params.get('refresh_token'),
      expires_in: params.get('expires_in'),
    },
  };
}
