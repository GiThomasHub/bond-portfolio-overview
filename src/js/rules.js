// Prüfregeln für Formulare. Rückgabe: Fehlertext oder null. Supabase prüft dieselben Regeln nochmals.
export const PASSWORD_MIN = 12;
const PASSWORD_MAX_BYTES = 72; // Obergrenze von bcrypt bei Supabase Auth

export function checkEmail(value) {
  const email = value.trim();
  if (!email) return 'Gib deine E-Mail-Adresse ein.';
  return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email) ? null : 'Die E-Mail-Adresse braucht ein @ und eine Endung, zum Beispiel name@firma.ch.';
}

export const checkFilledPassword = (value) => (value ? null : 'Gib dein Passwort ein.');

export function checkNewPassword(value) {
  if (!value) return 'Wähle ein Passwort.';
  if ([...value].length < PASSWORD_MIN) return `Nimm mindestens ${PASSWORD_MIN} Zeichen, zum Beispiel vier zufällige Wörter.`;
  if (new TextEncoder().encode(value).length > PASSWORD_MAX_BYTES) return `Nimm höchstens ${PASSWORD_MAX_BYTES} Zeichen.`;
  return null;
}
