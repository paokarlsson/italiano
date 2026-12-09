import { describe, expect, it } from 'vitest';
import appData from '../../../public/data/app-data.json';
import letture from '../../../public/data/letture.json';
import story from '../../../public/data/storie/alba-luca.json';
import valigia from '../../../public/data/storie/valigia-blu.json';
import cane from '../../../public/data/storie/cane-di-nessuno.json';
import bella from '../../../public/data/storie/ciao-bella.json';
import hjalmarBook from '../../../public/data/storie/hjalmar.json';
import tommasoBook from '../../../public/data/storie/tommaso.json';
import andataBook from '../../../public/data/storie/andata.json';
import { LettureData, StoryData, Voice } from '../models/leggi.models';
import { Pillar } from '../models/quiz.models';
import { checkPage, plainText } from './story-check';
import { storyLexicon } from './story';
import { tokenize } from './tokenize';

const data = story as StoryData;
const short = valigia as StoryData;
const dog = cane as StoryData;
const bar = bella as StoryData;
const hjalmar = hjalmarBook as StoryData;
const tommaso = tommasoBook as StoryData;
const andata = andataBook as StoryData;
const base = letture as LettureData;
const pillars = appData as Pillar[];

describe('böckerna som följer med appen', () => {
  it('är fasta texter: ingen kanon att skriva om sidorna efter', () => {
    for (const book of [data, short, dog, bar, hjalmar, tommaso, andata])
      expect(Object.keys(book), book.id).not.toContain('canon');
  });
});

/**
 * Sidplanen ur docs/alba-luca/alba-luca-leggi.md (avsnitt 4 och 5): vem som berättar, på
 * vilken nivå, och vilka repliker som inte får tappas. Sidorna skrivs för hand och mot den
 * här planen — testet fångar det som glider.
 */
const PLAN: Record<string, { voice: Voice; level: number; locked?: string[] }> = {
  'alba-luca-00-1': { voice: 'f', level: 3 },
  'alba-luca-00-2': { voice: 'm', level: 3 },
  'alba-luca-00-3': { voice: 'f', level: 3 },
  'alba-luca-01-1': { voice: 'f', level: 3 },
  'alba-luca-01-2': { voice: 'f', level: 3, locked: ['Sto bene'] },
  'alba-luca-01-3': { voice: 'f', level: 3 },
  'alba-luca-02-1': { voice: 'm', level: 4 },
  'alba-luca-02-2': { voice: 'm', level: 4, locked: ['Che è successo?'] },
  'alba-luca-02-3': { voice: 'm', level: 4 },
  'alba-luca-03-1': { voice: 'm', level: 4 },
  'alba-luca-03-2': {
    voice: 'f',
    level: 4,
    locked: ['Francese?', 'Svedese.', 'Qui il mare non chiede niente.', 'Lo ringrazio.', 'maniman'],
  },
  'alba-luca-03-3': {
    voice: 'm',
    level: 4,
    locked: [
      'Non bevo caffè dopo le sei.',
      'È la cosa meno italiana che ho mai sentito.',
      "Questo spiega l'accento, ma non gli occhi.",
    ],
  },
  'alba-luca-03-4': { voice: 'f', level: 4 },
  'alba-luca-04-1': { voice: 'f', level: 4 },
  'alba-luca-04-2': { voice: 'f', level: 4, locked: ['Non ti ho mai conosciuta davvero.'] },
  'alba-luca-04-3': { voice: 'f', level: 4 },
  'alba-luca-05-1': { voice: 'f', level: 5 },
  'alba-luca-05-2': { voice: 'm', level: 5, locked: ['cantava'] },
  'alba-luca-05-3': { voice: 'f', level: 5, locked: ['Sei sempre presente, ma non ci sei mai.'] },
  'alba-luca-05-4': { voice: 'm', level: 5 },
  'alba-luca-06-1': { voice: 'm', level: 5 },
  'alba-luca-06-2': { voice: 'm', level: 5, locked: ['stanna'] },
  'alba-luca-06-3': { voice: 'm', level: 5 },
  'alba-luca-07-1': { voice: 'f', level: 5 },
  'alba-luca-07-2': { voice: 'm', level: 5, locked: ['In Svezia funzionava.'] },
  'alba-luca-07-3': { voice: 'f', level: 5 },
  'alba-luca-08-1': { voice: 'f', level: 5 },
  'alba-luca-08-2': { voice: 'f', level: 5, locked: ['Ci vediamo domani'] },
  'alba-luca-08-3': { voice: 'f', level: 5, locked: ['Sono solo stanca.', 'Chi è lei?'] },
  'alba-luca-09-1': {
    voice: 'm',
    level: 5,
    locked: ['Come stai?', 'Bene.', "Cosa c'è?", 'Niente.'],
  },
  'alba-luca-09-2': { voice: 'm', level: 5, locked: ['Devi darle tempo.'] },
  'alba-luca-10-1': { voice: 'f', level: 5 },
  'alba-luca-10-2': { voice: 'm', level: 5 },
  'alba-luca-10-3': {
    voice: 'f',
    level: 5,
    locked: [
      'Tre settimane, e non hai detto una parola?',
      'Non dovevo chiedere.',
      'Dovevi vedere.',
    ],
  },
  'alba-luca-10-4': { voice: 'm', level: 5 },
  'alba-luca-11-1': { voice: 'f', level: 5, locked: ['Chi resta non si ferma. Torna.'] },
  'alba-luca-11-2': { voice: 'f', level: 5 },
  'alba-luca-11-3': {
    voice: 'f',
    level: 5,
    locked: ['Non sono brava in questo.', 'Ma voglio imparare.', 'Con te.'],
  },
  'alba-luca-12-1': { voice: 'm', level: 5 },
  'alba-luca-12-2': { voice: 'm', level: 5 },
  'alba-luca-13-1': { voice: 'm', level: 5, locked: ['Non siamo quelli di settembre.'] },
  'alba-luca-13-2': { voice: 'm', level: 5 },
  'alba-luca-13-3': {
    voice: 'f',
    level: 5,
    locked: [
      'La dimentico il lunedì.',
      'Lo so.',
      'Ho ancora paura.',
      'Ma non di te.',
      'Di perderti.',
      'Sto bene',
    ],
  },
  'alba-luca-14-1': { voice: 'f', level: 5 },
  'alba-luca-14-2': {
    voice: 'm',
    level: 5,
    locked: ['Posso dire che ti amo, ma stasera è meglio così.', 'Sei qui.'],
  },
};

const pages = data.chapters.flatMap((c) => c.pages);
const songs = data.chapters.flatMap((c) => c.songs);

describe('Alba & Luca', () => {
  it('följer sidplanen: id, berättare, nivå och låsta repliker', () => {
    for (const page of pages) {
      const plan = PLAN[page.id];
      expect(plan, `${page.id} finns inte i sidplanen`).toBeTruthy();
      expect(page.narrator, `${page.id}: berättare`).toBe(plan.voice);
      expect(page.level, `${page.id}: nivå`).toBe(plan.level);
      expect(page.locked ?? [], `${page.id}: låsta repliker`).toEqual(
        expect.arrayContaining(plan.locked ?? []),
      );
      expect(page.id, `${page.id}: kapitel och sida`).toBe(
        `alba-luca-${String(page.chapter).padStart(2, '0')}-${page.part}`,
      );
    }
  });

  it('har sidorna i ordning, utan luckor', () => {
    data.chapters.forEach((chapter, i) => {
      expect(chapter.n, 'kapitlen i ordning').toBe(i);
      chapter.pages.forEach((page, j) => {
        expect(page.chapter).toBe(chapter.n);
        expect(page.part).toBe(j + 1);
      });
      if (chapter.n > 0)
        expect(chapter.songs.length, `kapitel ${chapter.n}: låt`).toBeGreaterThan(0);
    });
    const ids = [...pages, ...songs].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('låter ingen säga «ti amo» — utom Lucas tanke på sista sidan', () => {
    for (const page of pages) {
      const text = plainText(page.sentences.map((s) => s.it).join(' '));
      if (page.id !== 'alba-luca-14-2') expect(text, page.id).not.toContain(' ti amo ');
    }
  });
});

describe.each([
  { name: 'Alba & Luca', data },
  { name: 'La valigia blu', data: short },
  { name: 'Il cane di nessuno', data: dog },
  { name: 'Ciao, bella!', data: bar },
  { name: 'Io sono qui', data: hjalmar },
  { name: 'Il treno delle nove', data: tommaso },
  { name: 'Andata', data: andata },
])('$name', ({ data }) => {
  const pages = data.chapters.flatMap((c) => c.pages);
  const songs = data.chapters.flatMap((c) => c.songs);
  const names = new Set([...base.names, ...data.names]);
  const lexiconOf = (page: (typeof pages)[number]) => storyLexicon(base.lexicon, data, page);

  it('håller längd, nivå, låsta repliker och frågans form på varje sida', () => {
    const problems = pages.flatMap((page) => checkPage(page).map((p) => `${page.id}: ${p}`));
    expect(problems).toEqual([]);
  });

  it('har ett uppslag för varje ord som inte är ett egennamn', () => {
    const unknown = pages.flatMap((page) =>
      page.sentences.flatMap((s) =>
        tokenize(s.it, lexiconOf(page))
          .filter((tok) => !tok.key && !names.has(tok.text.toLocaleLowerCase('it')))
          .map((tok) => `${page.id}: ${tok.text}`),
      ),
    );
    expect(unknown).toEqual([]);
  });

  it('har inga poster i berättelsens ordlista som ingen sida använder', () => {
    const used = new Set(
      pages.flatMap((page) =>
        page.sentences.flatMap((s) => tokenize(s.it, lexiconOf(page)).map((t) => t.key)),
      ),
    );
    const unused = [
      ...Object.keys(data.lexicon),
      ...pages.flatMap((p) => Object.keys(p.lexicon ?? {})),
    ].filter((key) => !used.has(key));
    expect(unused).toEqual([]);
  });

  it('pekar bara på pelare och mazzi som finns', () => {
    const pillarIds = new Set(pillars.map((p) => p.pillarId));
    const deckIds = new Set(pillars.flatMap((p) => p.decks.map((d) => d.deckId)));
    const entries = [
      ...Object.entries(data.lexicon),
      ...pages.flatMap((p) => Object.entries(p.lexicon ?? {})),
    ];
    for (const [key, entry] of entries) {
      expect(pillarIds.has(entry.p), `${key}: pelare ${entry.p}`).toBe(true);
      expect(entry.sv, `${key}: betydelse`).toBeTruthy();
      if (entry.deck) expect(deckIds.has(entry.deck), `${key}: mazzo ${entry.deck}`).toBe(true);
    }
  });

  it('har en scen och svenska överallt', () => {
    for (const page of pages) {
      expect(page.scene, page.id).toBeTruthy();
      expect(page.sv, page.id).toBeTruthy();
      expect(page.nota, page.id).toBeTruthy();
    }
  });

  it('har låtsidor med rader på båda språken', () => {
    for (const song of songs) {
      expect(song.lines.length, song.id).toBeGreaterThan(0);
      for (const line of song.lines) {
        expect(line.it.trim(), song.id).toBeTruthy();
        expect(line.sv.trim(), `${song.id}: ${line.it}`).toBeTruthy();
      }
      if (song.spotify) expect(song.spotify).toMatch(/^https:\/\/open\.spotify\.com\/track\//);
      if (song.cantabile)
        expect(song.cantabile).toMatch(
          /^https:\/\/paokarlsson\.github\.io\/cantabile\/\?lat=[a-z0-9-]+$/,
        );
    }
  });
});

describe.each([
  { name: 'La valigia blu', story: short },
  { name: 'Il cane di nessuno', story: dog },
  { name: 'Ciao, bella!', story: bar },
])('$name i grundkursen', ({ story: short }) => {
  const pages = short.chapters.flatMap((c) => c.pages);

  it('föreslås tidigt i grundkursen och ligger på de två första nivåerna', () => {
    expect(short.course).toBe(true);
    for (const page of pages) expect([1, 2], page.id).toContain(page.level);
    const levels = pages.map((p) => p.level);
    expect(levels, 'nivån stiger aldrig tillbaka').toEqual([...levels].sort());
    expect(levels).toContain(1);
  });

  it('har sidorna i ordning, utan luckor', () => {
    short.chapters.forEach((chapter, i) => {
      expect(chapter.n).toBe(i + 1);
      chapter.pages.forEach((page, j) => {
        expect(page.id).toBe(`${short.id}-${String(chapter.n).padStart(2, '0')}-${j + 1}`);
        expect(page.chapter).toBe(chapter.n);
        expect(page.part).toBe(j + 1);
      });
    });
  });

  it('varierar vilket svar som är rätt', () => {
    expect(new Set(pages.map((p) => p.question.answer)).size).toBe(3);
  });
});

/**
 * Albumets låtar i albumordning: kapitlen heter som låtarna och följer skivan. Se
 * docs/hjalmar/hjalmar-plan.md.
 */
const ALBUM_1 = [
  ['buonasera-citta', 'Buonasera città'],
  ['che-cosa-fai', 'Che cosa fai'],
  ['ancora-qui', 'Ancora qui'],
  ['telefono-muto', 'Telefono muto'],
  ['non-parlo', 'Non parlo'],
  ['buongiorno', 'Buongiorno'],
  ['casa-mia', 'Casa mia'],
  ['lei-non-e-qui', 'Lei non è qui'],
  ['la-bambina-e-la-mela', 'La bambina e la mela'],
  ['questo-giorno', 'Questo giorno'],
  ['bar-vuoto', 'Bar vuoto'],
  ['voi-non-capite', 'Voi non capite'],
];

describe('Io sono qui', () => {
  const pages = hjalmar.chapters.flatMap((c) => c.pages);

  it('följer albumet: ett kapitel per låt, i albumordning, med låttiteln som rubrik', () => {
    hjalmar.chapters.forEach((chapter, i) => {
      const [lat, title] = ALBUM_1[i];
      expect(chapter.n).toBe(i + 1);
      expect(chapter.title).toBe(title);
      expect(chapter.songs.map((s) => s.title)).toEqual([title]);
      expect(chapter.songs[0].cantabile).toBe(
        `https://paokarlsson.github.io/cantabile/?lat=${lat}`,
      );
      expect(chapter.songs[0].spotify).toBeTruthy();
    });
  });

  it('har sidorna i ordning, utan luckor', () => {
    for (const chapter of hjalmar.chapters) {
      chapter.pages.forEach((page, j) => {
        expect(page.id).toBe(`hjalmar-${String(chapter.n).padStart(2, '0')}-${j + 1}`);
        expect(page.chapter).toBe(chapter.n);
        expect(page.part).toBe(j + 1);
      });
    }
  });

  it('stiger från nivå 1 till 3 och går aldrig tillbaka', () => {
    const levels = pages.map((p) => p.level);
    expect(levels[0]).toBe(1);
    for (const n of levels) expect([1, 2, 3]).toContain(n);
    expect(levels, 'nivån stiger aldrig tillbaka').toEqual([...levels].sort());
  });

  it('varierar vilket svar som är rätt', () => {
    expect(new Set(pages.map((p) => p.question.answer)).size).toBe(3);
  });
});

/** Pop per ogni momento 2 i albumordning — se docs/lontano-2/plan.md. */
const ALBUM_2 = [
  ['tavolo-blu', 'Tavolo blu'],
  ['pizza-e-pane', 'Pizza e pane'],
  ['la-notte-va-via', 'La notte va via'],
  ['quindici', 'Quindici'],
  ['al-ristorante', 'Al ristorante'],
  ['treni-nella-notte', 'Treni nella notte'],
  ['caffe-in-stazione', 'Caffè in stazione'],
  ['vecchia-maglietta-blu', 'Vecchia maglietta blu'],
  ['come-quella-sera', 'Come quella sera'],
  ['luci-sopra-me', 'Luci sopra me'],
  ['amico-tuo', 'Amico tuo'],
  ['treno-delle-nove', 'Treno delle nove'],
  ['due-luci-nella-notte', 'Due luci nella notte'],
];

describe('Il treno delle nove', () => {
  const pages = tommaso.chapters.flatMap((c) => c.pages);

  it('följer albumet: ett kapitel per låt, i albumordning, med låttiteln som rubrik', () => {
    expect(tommaso.chapters.map((c) => c.title)).toEqual(ALBUM_2.map(([, title]) => title));
    tommaso.chapters.forEach((chapter, i) => {
      const [lat, title] = ALBUM_2[i];
      expect(chapter.n).toBe(i + 1);
      expect(chapter.songs.map((s) => s.title)).toEqual([title]);
      expect(chapter.songs[0].cantabile).toBe(
        `https://paokarlsson.github.io/cantabile/?lat=${lat}`,
      );
      expect(chapter.songs[0].spotify).toBeTruthy();
    });
  });

  it('har sidorna i ordning, utan luckor', () => {
    for (const chapter of tommaso.chapters) {
      chapter.pages.forEach((page, j) => {
        expect(page.id).toBe(`tommaso-${String(chapter.n).padStart(2, '0')}-${j + 1}`);
        expect(page.chapter).toBe(chapter.n);
        expect(page.part).toBe(j + 1);
      });
    }
  });

  it('stiger från nivå 2 till 4 och går aldrig tillbaka', () => {
    const levels = pages.map((p) => p.level);
    expect(levels[0]).toBe(2);
    expect(levels.at(-1)).toBe(4);
    for (const n of levels) expect([2, 3, 4]).toContain(n);
    expect(levels, 'nivån stiger aldrig tillbaka').toEqual([...levels].sort());
  });

  it('varierar vilket svar som är rätt', () => {
    expect(new Set(pages.map((p) => p.question.answer)).size).toBe(3);
  });
});

/**
 * Andata i albumordning, med berättaren för varje kapitel — se docs/andata/plan.md. Varje
 * kapitel berättas av en av de fem vännerna, vald efter låten.
 */
const ANDATA: [string, string, Voice][] = [
  ['cinque', 'Cinque', 'f'],
  ['a1', 'A1', 'm'],
  ['quello-che-non-ho-detto-a-mia-madre', 'Quello che non ho detto a mia madre', 'm'],
  ['stazione-23-40', 'Stazione 23:40', 'f'],
  ['marco', 'Marco', 'm'],
  ['periferia', 'Periferia', 'f'],
  ['niente-da-fare', 'Niente da fare', 'm'],
  ['festa-dario', 'Festa Dario', 'm'],
  ['giulia-non-risponde', 'Giulia non risponde', 'f'],
  ['mezzogiorno', 'Mezzogiorno', 'f'],
  ['la-cosa-che-hai-detto', 'La cosa che hai detto', 'm'],
  ['da-soli', 'Da soli', 'm'],
  ['bottiglia-dacqua', "Bottiglia d'acqua", 'm'],
  ['spiaggia-libera', 'Spiaggia libera', 'm'],
  ['tre-di-notte', 'Tre di notte', 'm'],
  ['quanto-manca', 'Quanto manca', 'f'],
  ['cose-che-non-torneranno', 'Cose che non torneranno', 'm'],
  ['foto-sfocate', 'Foto sfocate', 'f'],
  ['ritorno', 'Ritorno', 'f'],
  ['siamo-tornati', 'Siamo tornati', 'm'],
];

describe('Andata', () => {
  const pages = andata.chapters.flatMap((c) => c.pages);

  it('följer albumet: ett kapitel per låt, i albumordning, med låttiteln som rubrik', () => {
    expect(andata.chapters).toHaveLength(ANDATA.length);
    andata.chapters.forEach((chapter, i) => {
      const [lat, title, voice] = ANDATA[i];
      expect(chapter.n).toBe(i + 1);
      expect(chapter.title).toBe(title);
      expect(chapter.songs.map((s) => s.title)).toEqual([title]);
      expect(chapter.songs[0].cantabile).toBe(
        `https://paokarlsson.github.io/cantabile/?lat=${lat}`,
      );
      expect(chapter.songs[0].spotify).toBeTruthy();
      for (const page of chapter.pages) expect(page.narrator, page.id).toBe(voice);
    });
  });

  it('har sidorna i ordning, utan luckor', () => {
    for (const chapter of andata.chapters) {
      chapter.pages.forEach((page, j) => {
        expect(page.id).toBe(`andata-${String(chapter.n).padStart(2, '0')}-${j + 1}`);
        expect(page.chapter).toBe(chapter.n);
        expect(page.part).toBe(j + 1);
      });
    }
  });

  it('stiger från nivå 3 till 5 och går aldrig tillbaka', () => {
    const levels = pages.map((p) => p.level);
    expect(levels[0]).toBe(3);
    expect(levels.at(-1)).toBe(5);
    for (const n of levels) expect([3, 4, 5]).toContain(n);
    expect(levels, 'nivån stiger aldrig tillbaka').toEqual([...levels].sort());
  });

  it('varierar vilket svar som är rätt', () => {
    expect(new Set(pages.map((p) => p.question.answer)).size).toBe(3);
  });
});
