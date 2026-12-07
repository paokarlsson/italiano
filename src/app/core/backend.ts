/**
 * Appens server: en liten Cloudflare-worker som håller nycklarna till Claude, ElevenLabs och
 * Gemini, så att läsaren inte behöver några egna.
 *
 * Det är samma worker som The Driver använder (repot `apps-backend`). Appen bygger
 * sina anrop precis som förut och skickar dem dit i stället för till Anthropic, ElevenLabs och
 * Google; workern lägger på nyckeln och skickar vidare. Prompterna och scheman ligger kvar här.
 *
 * Workern svarar bara sidor på den här appens adress, släpper bara igenom modellerna appen
 * använder, och har en dagsbudget som delas av alla, med en del per besökare. När den är slut
 * svarar den 429 till midnatt (UTC), med `BUDGET_ERROR` som felets sort.
 *
 * Appen har inga egna nycklar. Det som delas mellan läsarna — omslag, texter och böcker som
 * någon har publicerat — ligger också där (`shared.service.ts`).
 *
 * Tom adress stänger av servern. Då går det inte att skriva texter, läsa in ljud eller rita
 * omslag; det som redan finns går att använda.
 */
export const BACKEND_URL: string = 'https://the-driver-voice.passanger-voice.workers.dev';

/** Namnet workern känner appen under: det avgör tak, budget och var ljudet lagras. */
const APP = 'italiano';

const route = (service: string): string => (BACKEND_URL ? `${BACKEND_URL}/${service}/${APP}` : '');

/** Dit Anthropics SDK pekas om. SDK:t lägger själv på `/v1/messages`. Tom utan server. */
export const CLAUDE_URL = route('claude');
/** Dit anropen till ElevenLabs går — samma sökvägar som hos ElevenLabs. Tom utan server. */
export const VOICE_URL = route('tts');
/** Dit anropen till Gemini går, i stället för `…/v1beta` hos Google. Tom utan server. */
export const GEMINI_URL = BACKEND_URL ? `${route('gemini')}/v1beta` : '';
/**
 * Det som delas mellan alla läsare: `${FILES_URL}/covers/<bok>`, `${FILES_URL}/texts/<id>` och
 * `${FILES_URL}/books/<id>`, och listorna `${FILES_URL}/texts` och `${FILES_URL}/books`.
 * Tom utan server.
 */
export const FILES_URL = route('files');

/**
 * Det som står i nyckelns ställe när anropen till Claude går via servern. SDK:t kräver en
 * nyckel för att alls skicka något; workern kastar den och lägger på den riktiga.
 */
export const VIA_BACKEND = 'via-backend';

/** Vad workern kallar felet när dagsbudgeten är slut. */
export const BUDGET_ERROR = 'budget_error';

/**
 * Vad appen säger när budgeten är slut. Workern säger «your share» när det är besökarens del av
 * dagens budget som är slut, och annars är det appens hela dagsbudget. `what` står efter
 * «dagsbudget», till exempel « för ljud».
 */
export function budgetMessage(serverMessage: string, what = ''): string {
  return /your share/i.test(serverMessage)
    ? 'Din del av dagens budget är slut. Den öppnar igen vid midnatt (UTC).'
    : `Appens dagsbudget${what} är slut. Den öppnar igen vid midnatt (UTC).`;
}
