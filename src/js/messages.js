// Fehlercodes von Supabase Auth → was die Person tun kann. Codes: supabase.com/docs/guides/auth/debugging/error-codes
const TEXT = {
  invalid_credentials: 'E-Mail-Adresse oder Passwort stimmt nicht. Prüfe beides oder lass dir einen Anmelde-Link schicken.',
  email_not_confirmed: 'Diese Adresse ist noch nicht bestätigt. Öffne zuerst den Link in deiner Einladung.',
  otp_expired: 'Dieser Link ist abgelaufen oder wurde schon benutzt. War es deine Einladung, lass dich nochmals einladen. Sonst fordere einen neuen Anmelde-Link an.',
  over_email_send_rate_limit: 'Gerade wurde schon eine E-Mail verschickt. Sieh im Posteingang nach oder versuche es in ein paar Minuten nochmals.',
  over_request_rate_limit: 'Zu viele Versuche in kurzer Zeit. Warte ein paar Minuten und versuche es nochmals.',
  email_address_not_authorized: 'Der E-Mail-Versand ist noch nicht für alle eingerichtet. Melde dich mit dem Passwort an.',
  weak_password: 'Dieses Passwort lässt sich zu leicht erraten. Nimm ein längeres, zum Beispiel vier zufällige Wörter.',
  same_password: 'Das ist dein bisheriges Passwort. Wähle ein anderes.',
  reauthentication_needed: 'Deine Anmeldung ist zu lange her. Melde dich ab und neu an, dann kannst du das Passwort ändern.',
  user_banned: 'Dieser Zugang ist gesperrt. Wende dich an die Person, die das Tool betreut.',
  network: 'Keine Verbindung. Prüfe dein Netz und versuche es nochmals.',
  unknown: 'Das hat nicht geklappt. Versuche es in ein paar Minuten nochmals.',
};

export const messageFor = (error) => TEXT[error?.code] ?? TEXT.unknown;
