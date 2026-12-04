/**
 * Appens server: en liten Cloudflare-worker som håller nycklarna till Claude, ElevenLabs och
 * Gemini, så att läsaren inte behöver några egna.
 *
 * Det är samma worker som The Driver använder (`worker/` i repot `the-driver`). Appen bygger
 * sina anrop precis som förut och skickar dem dit i stället för till Anthropic, ElevenLabs och
 * Google; workern lägger på nyckeln och skickar vidare. Prompterna och scheman ligger kvar här.
 *
 * Workern svarar bara sidor på den här appens adress, släpper bara igenom modellerna appen
 * använder, och har en dagsbudget som delas av alla. När den är slut svarar den 429 till
 * midnatt (UTC), med `BUDGET_ERROR` som felets sort.
 *
 * Den som har lagt in en egen nyckel under Inställningar går förbi servern för just den
 * tjänsten: då går anropen direkt, som innan servern fanns.
 *
 * Tom adress stänger av servern. Då krävs egna nycklar, som förut.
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
 * Det som står i nyckelns ställe när anropen till Claude går via servern. SDK:t kräver en
 * nyckel för att alls skicka något; workern kastar den och lägger på den riktiga.
 */
export const VIA_BACKEND = 'via-backend';

/** Vad workern kallar felet när dagsbudgeten är slut. */
export const BUDGET_ERROR = 'budget_error';
