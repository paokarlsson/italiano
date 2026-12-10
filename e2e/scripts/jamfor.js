/**
 * Jämför två körningar steg för steg: en mot den publicerade sidan och en mot ett nytt bygge.
 * Varje skärmdump ställs bredvid sin motsvarighet, med en tredje bild där det som skiljer är
 * rött, och en siffra för hur stor del av bilden som ändrats. Skriver `jamforelse/index.html`.
 *
 *   node scripts/jamfor.js <gammal mapp> <ny mapp> [utmapp]
 *
 * Mapparna är sådana som testerna skriver (`E2E_SHOTS_DIR`): en mapp per enhet, en per test.
 * Bilderna jämförs i en webbläsare utan fönster, så Playwrights Chromium måste gå att starta.
 */
const { readdir, readFile, writeFile, mkdir, rm } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('@playwright/test');

/** Test som har bytt namn mellan körningarna: gammalt mappnamn → nytt. */
const RENAMED = {
  '01-forsta-motet--den-kunnigas-niva-star-kvar-efter-forsta-texten':
    '01-forsta-motet--den-kunnigas-steg-star-kvar-efter-forsta-texten',
  '06-adresser-och-server--en-flik-som-inte-oppnats-med-nat-gar-inte-att-oppna-offline':
    '06-adresser-och-server--en-flik-som-inte-oppnats-med-nat-gar-att-oppna-offline',
};
/** Under så här stor andel ändrade bildpunkter räknas en bild som oförändrad. */
const SAME = 0.001;

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

async function dirs(dir) {
  try {
    return (await readdir(dir, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

/** Stegen i en testmapp: skärmbilden (inte hela sidan) och mätningens rubrik och not. */
async function steps(dir) {
  let files = [];
  try {
    files = await readdir(dir);
  } catch {
    return new Map();
  }
  const out = new Map();
  for (const f of files.filter((f) => f.endsWith('.png') && !f.endsWith('-hel.png')).sort()) {
    const key = f.replace(/^\d+-/, '').replace(/\.png$/, '');
    let meta = {};
    try {
      meta = JSON.parse(await readFile(path.join(dir, f.replace(/\.png$/, '.json')), 'utf8'));
    } catch {
      /* ingen mätning */
    }
    out.set(key, {
      file: f,
      title: meta.name ?? key,
      note: meta.note ?? '',
      aria: typeof meta.aria === 'string' ? meta.aria : '',
    });
  }
  return out;
}

/** Jämför två bilder i webbläsaren: andel ändrade punkter, och en bild med ändringarna i rött. */
async function compare(page, a, b) {
  const [da, db] = await Promise.all([readFile(a), readFile(b)]);
  return page.evaluate(
    async ([sa, sb]) => {
      const load = (src) =>
        new Promise((ok, fail) => {
          const img = new Image();
          img.onload = () => ok(img);
          img.onerror = fail;
          img.src = src;
        });
      const [ia, ib] = await Promise.all([load(sa), load(sb)]);
      const w = Math.max(ia.width, ib.width);
      const h = Math.max(ia.height, ib.height);
      const pix = (img) => {
        const c = new OffscreenCanvas(w, h);
        const x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, w, h);
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, w, h).data;
      };
      const pa = pix(ia);
      const pb = pix(ib);
      const out = new OffscreenCanvas(w, h);
      const ox = out.getContext('2d');
      const od = ox.createImageData(w, h);
      let changed = 0;
      for (let i = 0; i < pa.length; i += 4) {
        const d =
          Math.abs(pa[i] - pb[i]) +
          Math.abs(pa[i + 1] - pb[i + 1]) +
          Math.abs(pa[i + 2] - pb[i + 2]);
        // Den nya bilden blekt, och det som skiljer i rött.
        const g = (pb[i] + pb[i + 1] + pb[i + 2]) / 3;
        const pale = 200 + g * 0.2;
        if (d > 30) {
          changed++;
          od.data[i] = 220;
          od.data[i + 1] = 30;
          od.data[i + 2] = 30;
        } else {
          od.data[i] = od.data[i + 1] = od.data[i + 2] = pale;
        }
        od.data[i + 3] = 255;
      }
      ox.putImageData(od, 0, 0);
      const blob = await out.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) {
        bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      return { share: changed / (w * h), png: btoa(bin), sameSize: ia.height === ib.height };
    },
    [
      `data:image/png;base64,${da.toString('base64')}`,
      `data:image/png;base64,${db.toString('base64')}`,
    ],
  );
}

async function main() {
  const [oldDir, newDir, outArg] = process.argv.slice(2);
  if (!oldDir || !newDir) {
    console.error('Användning: node scripts/jamfor.js <gammal mapp> <ny mapp> [utmapp]');
    process.exit(1);
  }
  const outDir = path.resolve(outArg ?? path.join(__dirname, '..', 'jamforelse'));
  const rel = (p) => path.relative(outDir, p).split(path.sep).join('/');
  await rm(path.join(outDir, 'diff'), { recursive: true, force: true });
  await mkdir(path.join(outDir, 'diff'), { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');

  const devices = [...new Set([...(await dirs(oldDir)), ...(await dirs(newDir))])];
  const report = [];
  for (const device of devices) {
    const oldTests = await dirs(path.join(oldDir, device));
    const newTests = await dirs(path.join(newDir, device));
    const pairs = new Map();
    for (const t of oldTests) pairs.set(RENAMED[t] ?? t, { old: t, new: null });
    for (const t of newTests) pairs.set(t, { ...(pairs.get(t) ?? { old: null }), new: t });
    for (const [name, p] of [...pairs].sort(([a], [b]) => a.localeCompare(b))) {
      const os = p.old ? await steps(path.join(oldDir, device, p.old)) : new Map();
      const ns = p.new ? await steps(path.join(newDir, device, p.new)) : new Map();
      const keys = [...new Set([...ns.keys(), ...os.keys()])];
      // Stegens ordning: den nya körningens, och gamla steg som saknas där sist.
      keys.sort((a, b) => {
        const ia = ns.has(a) ? [...ns.keys()].indexOf(a) : 1000 + [...os.keys()].indexOf(a);
        const ib = ns.has(b) ? [...ns.keys()].indexOf(b) : 1000 + [...os.keys()].indexOf(b);
        return ia - ib;
      });
      const rows = [];
      for (const key of keys) {
        const o = os.get(key);
        const n = ns.get(key);
        const row = {
          key,
          title: (n ?? o).title,
          noteOld: o?.note ?? '',
          noteNew: n?.note ?? '',
          old: o && rel(path.join(oldDir, device, p.old, o.file)),
          new: n && rel(path.join(newDir, device, p.new, n.file)),
          status: !o ? 'ny' : !n ? 'borta' : 'samma',
          share: 0,
          diff: null,
          text: o && n ? textDiff(o.aria, n.aria) : { gone: [], added: [] },
        };
        if (o && n) {
          const r = await compare(
            page,
            path.join(oldDir, device, p.old, o.file),
            path.join(newDir, device, p.new, n.file),
          );
          row.share = r.share;
          if (r.share >= SAME) {
            row.status = 'andrad';
            const file = `diff/${device}--${name}--${key}.png`;
            await writeFile(path.join(outDir, file), Buffer.from(r.png, 'base64'));
            row.diff = file;
          }
        }
        rows.push(row);
      }
      report.push({ device, name, renamed: p.old && p.new && p.old !== p.new, rows });
    }
  }
  await browser.close();
  await writeFile(path.join(outDir, 'index.html'), html(report));
  await writeFile(path.join(outDir, 'jamforelse.json'), JSON.stringify(report, null, 2));
  const all = report.flatMap((t) => t.rows);
  const count = (s) => all.filter((r) => r.status === s).length;
  console.log(
    `${path.join(outDir, 'index.html')}: ${count('andrad')} ändrade, ${count('ny')} nya, ` +
      `${count('borta')} borta, ${count('samma')} oförändrade`,
  );
}

/** Raderna i sidans text (tillgänglighetsträdet) som försvann och som kom till. */
function textDiff(a, b) {
  const clean = (s) =>
    s
      .split('\n')
      .map((l) => l.replace(/^\s*-\s*/, '').trim())
      .filter((l) => l && l !== 'img' && !/^\/url:/.test(l));
  const la = clean(a);
  const lb = clean(b);
  const sa = new Set(la);
  const sb = new Set(lb);
  return {
    gone: [...new Set(la.filter((l) => !sb.has(l)))],
    added: [...new Set(lb.filter((l) => !sa.has(l)))],
  };
}

const LABEL = { andrad: 'Ändrad', ny: 'Ny', borta: 'Borta', samma: 'Oförändrad' };

function html(report) {
  const devices = [...new Set(report.map((t) => t.device))];
  const all = report.flatMap((t) => t.rows.map((r) => ({ ...r, device: t.device, test: t.name })));
  const count = (d, s) => all.filter((r) => r.device === d && r.status === s).length;
  const testTitle = (name) => {
    const [area, rest] = name.split('--');
    return `${area.replace(/^\d+-/, '').replace(/-/g, ' ')} · ${(rest ?? '').replace(/-/g, ' ')}`;
  };
  const img = (src, alt) =>
    src
      ? `<a href="${esc(src)}" target="_blank"><img loading="lazy" src="${esc(src)}" alt="${esc(alt)}"></a>`
      : '<div class="none">—</div>';
  const sections = report
    .map((t) => {
      const changed = t.rows.filter((r) => r.status !== 'samma').length;
      return `<section class="test" data-device="${esc(t.device)}" data-changed="${changed}">
  <h2>${esc(testTitle(t.name))}${t.renamed ? ' <span class="tag">bytt namn</span>' : ''}
    <span class="sum">${changed ? `${changed} av ${t.rows.length} steg skiljer` : 'inga skillnader'}</span></h2>
  ${t.rows
    .map(
      (r) => `<div class="step" data-status="${r.status}">
    <h3><span class="badge ${r.status}">${LABEL[r.status]}${r.status === 'andrad' ? ` · ${(r.share * 100).toFixed(1)} %` : ''}</span> ${esc(r.title)}</h3>
    <div class="cols">
      <figure><figcaption>Före (publicerad)</figcaption>${img(r.old, 'före')}${r.noteOld ? `<p>${esc(r.noteOld)}</p>` : ''}</figure>
      <figure><figcaption>Efter (lokalt bygge)</figcaption>${img(r.new, 'efter')}${r.noteNew ? `<p>${esc(r.noteNew)}</p>` : ''}</figure>
      <figure><figcaption>Skillnad</figcaption>${r.diff ? img(r.diff, 'skillnad') : `<div class="none">${r.status === 'samma' ? 'Ingen' : '—'}</div>`}</figure>
    </div>
    ${
      r.text.gone.length || r.text.added.length
        ? `<details class="text"${r.status === 'andrad' ? ' open' : ''}><summary>Texten på sidan: ${r.text.gone.length} rader borta, ${r.text.added.length} nya</summary>
      <ul>${r.text.gone.map((l) => `<li class="gone">− ${esc(l)}</li>`).join('')}${r.text.added.map((l) => `<li class="added">+ ${esc(l)}</li>`).join('')}</ul></details>`
        : ''
    }
  </div>`,
    )
    .join('\n')}
</section>`;
    })
    .join('\n');
  const stats = devices
    .map(
      (d) =>
        `<li><b>${esc(d)}</b>: ${count(d, 'andrad')} ändrade, ${count(d, 'ny')} nya, ${count(d, 'borta')} borta, ${count(d, 'samma')} oförändrade</li>`,
    )
    .join('');
  return `<!doctype html>
<html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Före och efter · Italiano</title>
<style>
  body { font: 15px/1.45 system-ui, sans-serif; margin: 0; background: #f4f1ea; color: #221f18; }
  header { position: sticky; top: 0; z-index: 2; background: #fff; border-bottom: 1px solid #ddd; padding: 12px 20px; }
  h1 { margin: 0 0 6px; font-size: 20px; }
  header ul { margin: 4px 0 8px; padding-left: 18px; }
  .controls { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
  main { padding: 12px 20px 60px; }
  .test { background: #fff; border-radius: 12px; padding: 14px 16px; margin: 16px 0; }
  .test h2 { font-size: 17px; margin: 0 0 8px; text-transform: none; }
  .sum { font-weight: 400; font-size: 13px; color: #6b6458; margin-left: 8px; }
  .tag { font-size: 12px; background: #eee; border-radius: 6px; padding: 1px 6px; }
  .step { border-top: 1px solid #eee; padding: 10px 0; }
  .step h3 { font-size: 14px; margin: 0 0 8px; font-weight: 600; }
  .cols { display: grid; grid-template-columns: repeat(3, minmax(0, 300px)); gap: 14px; }
  figure { margin: 0; }
  figcaption { font-size: 12px; color: #6b6458; margin-bottom: 4px; }
  figure img { width: 100%; border: 1px solid #ddd; border-radius: 6px; display: block; }
  figure p { font-size: 12px; color: #6b6458; margin: 4px 0 0; }
  .none { height: 120px; display: grid; place-items: center; color: #999; border: 1px dashed #ccc; border-radius: 6px; }
  .text { margin-top: 8px; font-size: 13px; max-width: 930px; }
  .text summary { cursor: pointer; color: #6b6458; }
  .text ul { list-style: none; padding: 0; margin: 6px 0 0; font-family: ui-monospace, monospace; font-size: 12px; }
  .text li { padding: 1px 6px; border-radius: 3px; margin: 1px 0; white-space: pre-wrap; }
  .text li.gone { background: #fbe3dc; color: #8a3010; }
  .text li.added { background: #dcf0de; color: #1d5a2c; }
  .badge { font-size: 12px; border-radius: 6px; padding: 2px 7px; margin-right: 6px; }
  .badge.andrad { background: #f6d9c9; color: #8a3010; }
  .badge.ny { background: #d6ecd9; color: #1d5a2c; }
  .badge.borta { background: #e6e2da; color: #5a5448; }
  .badge.samma { background: #eee; color: #777; }
  body.only-changed .step[data-status="samma"] { display: none; }
  body.only-changed .test[data-changed="0"] { display: none; }
  .test.hidden { display: none; }
</style></head>
<body class="only-changed">
<header>
  <h1>Före och efter</h1>
  <div>Varje steg i e2e-testerna: den publicerade sidan till vänster, det lokala bygget i mitten, och till höger det som skiljer, i rött.</div>
  <ul>${stats}</ul>
  <div class="controls">
    <label>Enhet <select id="device">${devices.map((d) => `<option>${esc(d)}</option>`).join('')}</select></label>
    <label><input type="checkbox" id="changed" checked> Bara det som skiljer</label>
  </div>
</header>
<main>
${sections}
</main>
<script>
  const sel = document.getElementById('device');
  const show = () => document.querySelectorAll('.test').forEach((t) => t.classList.toggle('hidden', t.dataset.device !== sel.value));
  sel.addEventListener('change', show);
  document.getElementById('changed').addEventListener('change', (e) => document.body.classList.toggle('only-changed', e.target.checked));
  show();
</script>
</body></html>`;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
