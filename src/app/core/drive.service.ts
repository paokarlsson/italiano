import { computed, inject, Injectable, signal } from '@angular/core';
import { CLOUD } from './cloud.config';
import { StorageService } from './storage.service';

const OWN_FOLDER_KEY = 'it_companion_own_folder_v1';
const GIS = 'https://accounts.google.com/gsi/client';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
/** Appen ser bara filer den själv har skapat. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
/** Mappen i läsarens egen Drive där exporterna hamnar. Den delas inte med någon. */
const OWN_FOLDER_NAME = 'Italiano Companion – export';
/** Framstegen i läsarens egen Drive: en fil, som skrivs över varje gång. */
const PROGRESS_NAME = 'italiano-framsteg.json';
const JSON_MIME = 'application/json';

/** En sparad fil med framsteg, och när den sparades. */
export interface SavedProgress {
  text: string;
  modified: Date;
}

/** Ett fel med en förklaring som går att visa. */
export class DriveError extends Error {}

interface TokenResponse {
  access_token?: string;
  expires_in?: string | number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(override?: { prompt?: string }): void;
}

/** Det av Google Identity Services som används här. */
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: TokenResponse) => void;
        error_callback?: (error: { type?: string }) => void;
      }): TokenClient;
    };
  };
}

/**
 * Läsarens egen Google Drive, för framstegen. Läsaren loggar in med Google i webbläsaren och
 * får en token som gäller i ungefär en timme. Med scopet drive.file ser appen bara filer den
 * själv har skapat. Ingen hemlighet ligger i koden.
 */
@Injectable({ providedIn: 'root' })
export class DriveService {
  private readonly storage = inject(StorageService);

  private client: TokenClient | null = null;
  private loading: Promise<void> | null = null;
  private waiting: { resolve: () => void; reject: (e: Error) => void } | null = null;
  private token = '';
  private readonly expires = signal(0);

  /** Sant när inloggning går att erbjuda — ett klient-ID är inlagt. */
  readonly canConnect = !!CLOUD.clientId;
  /** Sant medan en token gäller. */
  readonly connected = computed(() => this.expires() > Date.now());
  /**
   * Laddar Googles inloggning i förväg. Anropas när sidan med knappen öppnas, så att själva
   * tryckningen kan öppna popupen direkt — annars kan webbläsaren blockera den.
   */
  prepare(): Promise<void> {
    if (!this.canConnect) return Promise.reject(new DriveError('Inget klient-ID är inlagt.'));
    this.loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS;
      script.async = true;
      script.onload = () => {
        const gis = (window as unknown as { google?: Gis }).google;
        if (!gis) return reject(new DriveError('Googles inloggning gick inte att ladda.'));
        this.client = gis.accounts.oauth2.initTokenClient({
          client_id: CLOUD.clientId,
          scope: SCOPE,
          callback: (response) => this.onToken(response),
          error_callback: (error) =>
            this.settle(
              new DriveError(
                error.type === 'popup_closed'
                  ? 'Inloggningen stängdes.'
                  : 'Inloggningen gick inte att öppna. Tillåt popupfönster och försök igen.',
              ),
            ),
        });
        resolve();
      };
      script.onerror = () => {
        this.loading = null;
        reject(new DriveError('Googles inloggning gick inte att ladda.'));
      };
      document.head.appendChild(script);
    });
    return this.loading;
  }

  /** Loggar in och hämtar en token. Ska anropas direkt ur en tryckning. */
  async connect(): Promise<void> {
    if (!this.client) await this.prepare();
    return new Promise<void>((resolve, reject) => {
      this.waiting = { resolve, reject };
      this.client!.requestAccessToken();
    });
  }

  /**
   * Sparar framstegen i läsarens egen Drive. Filen skrivs över, så det finns alltid bara en.
   * Med scopet drive.file hittar appen bara filer den själv har skapat — på vilken enhet som
   * helst, med samma Google-konto. Kräver inloggning.
   */
  async saveProgress(text: string): Promise<void> {
    const existing = await this.findProgress();
    if (existing) {
      await this.write(`${UPLOAD}/${encodeURIComponent(existing.id)}?uploadType=media`, {
        method: 'PATCH',
        headers: { 'Content-Type': JSON_MIME },
        body: text,
      });
      return;
    }
    const folder = await this.ownFolder();
    const boundary = `itpk${Math.random().toString(36).slice(2)}`;
    await this.write(`${UPLOAD}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
        JSON.stringify({ name: PROGRESS_NAME, parents: [folder], mimeType: JSON_MIME }),
        `\r\n--${boundary}\r\nContent-Type: ${JSON_MIME}\r\n\r\n`,
        text,
        `\r\n--${boundary}--`,
      ].join(''),
    });
  }

  /** De senast sparade framstegen, eller null om inga finns. Kräver inloggning. */
  async loadProgress(): Promise<SavedProgress | null> {
    const file = await this.findProgress();
    if (!file) return null;
    const res = await this.write(`${FILES}/${encodeURIComponent(file.id)}?alt=media`, {});
    return { text: await res.text(), modified: new Date(file.modifiedTime) };
  }

  /** Den senast ändrade framstegsfilen appen har skapat i läsarens Drive. */
  private async findProgress(): Promise<{ id: string; modifiedTime: string } | null> {
    const params = new URLSearchParams({
      q: `name = '${PROGRESS_NAME}' and trashed = false`,
      fields: 'files(id, modifiedTime)',
      orderBy: 'modifiedTime desc',
      pageSize: '1',
    });
    const res = await this.write(`${FILES}?${params}`, {});
    const { files } = (await res.json()) as { files?: { id: string; modifiedTime: string }[] };
    return files?.[0] ?? null;
  }

  /** Den privata exportmappen — den sparade om den finns kvar, annars en ny. */
  private async ownFolder(): Promise<string> {
    const saved = await this.storage.get(OWN_FOLDER_KEY);
    if (saved) {
      try {
        const res = await this.write(`${FILES}/${encodeURIComponent(saved)}?fields=id,trashed`, {});
        const meta = (await res.json()) as { trashed?: boolean };
        if (!meta.trashed) return saved;
      } catch (e) {
        // Mappen är borta, eller tillhör ett annat Google-konto — då görs en ny.
        if (!(e instanceof DriveError) || !this.connected()) throw e;
      }
    }
    const created = await this.write(`${FILES}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: OWN_FOLDER_NAME, mimeType: FOLDER_MIME }),
    });
    const { id } = (await created.json()) as { id: string };
    void this.storage.set(OWN_FOLDER_KEY, id);
    return id;
  }

  private onToken(response: TokenResponse): void {
    if (response.error || !response.access_token) {
      this.settle(new DriveError('Google gav ingen åtkomst.'));
      return;
    }
    this.token = response.access_token;
    // En minut tillgodo, så att en token inte går ut mitt i en uppladdning.
    this.expires.set(Date.now() + (Number(response.expires_in) || 3600) * 1000 - 60_000);
    this.settle();
  }

  private settle(error?: Error): void {
    const waiting = this.waiting;
    this.waiting = null;
    if (error) waiting?.reject(error);
    else waiting?.resolve();
  }

  private write(url: string, init: RequestInit): Promise<Response> {
    if (!this.connected()) throw new DriveError('Logga in med Google först.');
    return this.send(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), ...this.bearer() },
    });
  }

  private bearer(): Record<string, string> {
    return { Authorization: `Bearer ${this.token}` };
  }

  private async send(url: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(url, init);
    } catch {
      throw new DriveError('Kom inte fram till Google Drive. Kontrollera uppkopplingen.');
    }
    if (res.ok) return res;
    if (res.status === 401) {
      this.expires.set(0);
      throw new DriveError('Inloggningen har gått ut. Logga in igen.');
    }
    if (res.status === 404) {
      throw new DriveError('Filen finns inte i Google Drive.');
    }
    if (res.status === 403 || res.status === 429) {
      throw new DriveError('Google Drive sa nej — fel behörighet, eller för många anrop just nu.');
    }
    throw new DriveError(`Google Drive svarade med ett fel (${res.status}).`);
  }
}
