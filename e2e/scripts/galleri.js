/**
 * Galleriet över en körning: `screenshots/index.html`, med varje steg i varje test och en
 * kolumn per enhet, och under varje bild det mätningen hittade. Det skriver också
 * `screenshots/sammanstallning.json` — alla mätningar i en fil.
 *
 * Körs av sig självt efter testerna, och går att köra för sig:
 *
 *   node scripts/galleri.js [mappen med skärmdumpar]
 */
const { readdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

async function readRecords(dir) {
  const records = [];
  let projects = [];
  try {
    projects = (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory());
  } catch {
    return records;
  }
  for (const project of projects) {
    const projectDir = path.join(dir, project.name);
    for (const test of await readdir(projectDir, { withFileTypes: true })) {
      if (!test.isDirectory()) continue;
      const testDir = path.join(projectDir, test.name);
      for (const file of (await readdir(testDir)).filter((f) => f.endsWith('.json')).sort()) {
        const record = JSON.parse(await readFile(path.join(testDir, file), 'utf8'));
        record.dir = `${project.name}/${test.name}`;
        records.push(record);
      }
    }
  }
  return records;
}

function badges(r) {
  const m = r.metrics;
  const out = [];
  const small = m.targets.under44.filter((t) => !t.inline).length;
  const tiny = m.targets.under24.filter((t) => !t.inline).length;
  if (r.artifact) out.push(['bad', 'spärrat anrop före bilden']);
  if (m.overflowX) out.push(['bad', 'sidan går att dra i sidled']);
  if (m.outside.length) out.push(['warn', `${m.outside.length} utanför kanten`]);
  if (tiny) out.push(['bad', `${tiny} tryckytor < 24 px`]);
  if (small) out.push(['warn', `${small} tryckytor < 44 px`]);
  if (m.contrast.length) out.push(['warn', `${m.contrast.length} svag kontrast`]);
  if (m.text.under14.length) out.push(['info', `minsta text ${m.text.minPx} px`]);
  for (const f of m.fixed.filter((f) => f.share >= 0.2)) {
    out.push(['info', `${f.what.split(' ')[0]} täcker ${Math.round(f.share * 100)} %`]);
  }
  if (r.consoleSinceLast.length) out.push(['warn', `${r.consoleSinceLast.length} i konsolen`]);
  const http = r.httpErrorsSinceLast.map((e) => e.status).join(', ');
  if (http) out.push(['warn', `HTTP ${http}`]);
  out.push(['info', `${m.screens} skärmar`]);
  return out.map(([kind, text]) => `<span class="b ${kind}">${esc(text)}</span>`).join('');
}

function details(r) {
  const m = r.metrics;
  const list = (items, fmt) =>
    items.length ? `<ul>${items.map((i) => `<li>${esc(fmt(i))}</li>`).join('')}</ul>` : '–';
  return `<details><summary>Mätningen</summary>
    <p><b>Adress</b> ${esc(r.url)}</p>
    <p><b>Rubriker</b> ${list(m.headings, (h) => h)}</p>
    <p><b>Tryckytor under 44 px</b> ${list(m.targets.under44, (t) => `${t.label} — ${t.w}×${t.h}${t.inline ? ' (ord i texten)' : ''}`)}</p>
    <p><b>Kontrast</b> ${list(m.contrast, (c) => `«${c.text}» ${c.ratio}:1 (kräver ${c.need}) ${c.color} på ${c.bg}`)}</p>
    <p><b>Text under 14 px</b> ${list(m.text.under14, (t) => `«${t.text}» ${t.px}px`)}</p>
    <p><b>Fasta lager</b> ${list(m.fixed, (f) => `${f.what}: ${f.height}px (${Math.round(f.share * 100)} %)`)}</p>
    <p><b>Utanför kanten</b> ${list(m.outside, (o) => `${o.what} ${o.left}–${o.right}`)}</p>
    <p><b>Konsolen</b> ${list(r.consoleSinceLast, (c) => c)}</p>
    <p><b>HTTP-fel</b> ${list(r.httpErrorsSinceLast, (e) => `${e.status} ${e.method} ${e.url}`)}</p>
    <p><b>Spärrat</b> ${list(r.blocked, (b) => `${b.kind}: ${b.method} ${b.url}`)}</p>
    <p><b>Tillgänglighetsträdet</b></p><pre>${esc(r.aria)}</pre>
  </details>`;
}

async function buildGallery(dir) {
  const records = await readRecords(dir);
  if (!records.length) return null;
  let run = {};
  try {
    run = JSON.parse(await readFile(path.join(dir, 'korning.json'), 'utf8'));
  } catch {
    /* körningen saknar uppgifter — galleriet går att bygga ändå */
  }

  const projects = [...new Set(records.map((r) => r.project))].sort();
  const tests = new Map();
  for (const r of records) {
    const key = `${r.file}::${r.test}`;
    if (!tests.has(key)) tests.set(key, { file: r.file, test: r.test, steps: new Map() });
    const steps = tests.get(key).steps;
    const stepKey = `${String(r.step).padStart(2, '0')} ${r.name}`;
    if (!steps.has(stepKey)) steps.set(stepKey, {});
    steps.get(stepKey)[r.project] = r;
  }

  const sections = [...tests.values()]
    .sort((a, b) => a.file.localeCompare(b.file))
    .map((t) => {
      const rows = [...t.steps.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([step, byProject]) => {
          const note = Object.values(byProject).find((r) => r.note)?.note;
          const cells = projects
            .map((p) => {
              const r = byProject[p];
              if (!r) return '<td class="none">–</td>';
              const img = `${r.dir}/${r.image}`;
              const full = r.fullImage ? `${r.dir}/${r.fullImage}` : img;
              return `<td><a href="${esc(full)}" target="_blank"><img loading="lazy" src="${esc(img)}" alt="${esc(r.name)}, ${esc(p)}"></a>
                <div class="badges">${badges(r)}</div>${details(r)}</td>`;
            })
            .join('');
          return `<tr><th scope="row"><b>${esc(step)}</b>${note ? `<p>${esc(note)}</p>` : ''}</th>${cells}</tr>`;
        })
        .join('');
      return `<section><h2>${esc(t.file)} — ${esc(t.test)}</h2>
        <table><thead><tr><th></th>${projects.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody></table></section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="sv"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Italiano · E2E-galleri</title>
<style>
  body { font: 15px/1.45 system-ui, sans-serif; margin: 24px; color: #221f18; background: #f6f1e3; }
  h1 { margin: 0 0 4px; } .meta { color: #6b6355; margin: 0 0 24px; }
  section { margin: 0 0 40px; } h2 { font-size: 18px; border-bottom: 1px solid #c9c0a9; padding-bottom: 6px; }
  table { border-collapse: collapse; } th, td { vertical-align: top; padding: 8px; text-align: left; }
  th[scope=row] { width: 180px; font-weight: normal; } th[scope=row] p { color: #6b6355; font-size: 13px; }
  td img { width: 260px; border: 1px solid #c9c0a9; border-radius: 8px; display: block; }
  td { width: 280px; }
  .badges { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; max-width: 260px; }
  .b { font-size: 12px; padding: 1px 6px; border-radius: 10px; background: #e0d7c0; }
  .b.bad { background: #a83e29; color: #fff; } .b.warn { background: #eed3a0; }
  details { font-size: 12px; max-width: 260px; } details pre { white-space: pre-wrap; font-size: 11px; }
  details ul { margin: 2px 0 6px 16px; padding: 0; }
</style></head><body>
<h1>Italiano · E2E-galleri</h1>
<p class="meta">${esc(run.baseURL ?? '')} · bygget ${esc(run.build ?? '?')} · ${esc(run.started ?? '')} · ${records.length} bilder.
Klicka på en bild för hela sidan. Märkena: rött = troligt fel, gult = värt en titt.</p>
${sections}
</body></html>`;

  const file = path.join(dir, 'index.html');
  await writeFile(file, html);
  const summary = records.map(({ aria, ...rest }) => rest);
  await writeFile(
    path.join(dir, 'sammanstallning.json'),
    JSON.stringify({ run, records: summary }, null, 2),
  );
  return file;
}

module.exports = { buildGallery };

if (require.main === module) {
  const dir = path.resolve(process.argv[2] ?? path.join(__dirname, '..', 'screenshots'));
  buildGallery(dir).then((file) => console.log(file ?? `Inga skärmdumpar i ${dir}`));
}
