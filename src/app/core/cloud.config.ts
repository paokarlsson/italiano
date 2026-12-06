/**
 * Inloggningen med Google, för att spara framstegen i läsarens egen Drive. Klient-ID:t är
 * inte hemligt — det syns ändå i en statisk sida — men det ska vara låst till sidans adress i
 * Google Cloud Console. Se «Google» i README för hur det tas fram.
 *
 * Tomt klient-ID stänger av inloggningen; resten av appen fungerar som vanligt.
 */
export const CLOUD = {
  /** OAuth-klientens ID. */
  clientId: '362862021691-l0icf27ituqm8uvb9i4bc5fs296l0ie3.apps.googleusercontent.com',
};
