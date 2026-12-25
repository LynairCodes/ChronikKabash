// Verbindung zu Supabase (Projekt „Chroniken von Kabash“).
// Der „publishable“ Key darf öffentlich sein – die Zugriffsrechte in schema.sql
// sorgen dafür, dass ohne Anmeldung nur gelesen werden kann.
// NIEMALS den service_role/secret Key hier eintragen.
// Beide Werte leer lassen = lokaler Demo-Modus (Daten nur im eigenen Browser).
window.KABASH_CONFIG = {
  supabaseUrl: "https://gpilfwaqvzsgmpmtfxbz.supabase.co",
  supabaseAnonKey: "sb_publishable_TiF50Q5_S2Gr-QfUQdn-gw_KhRSyPby"
};
