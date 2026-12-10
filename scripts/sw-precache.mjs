// Skriver in byggets egna filer i service workerns förcache och ger cachen ett namn per
// bygge. Körs vid publiceringen, efter `npm run build`:
//
//   node scripts/sw-precache.mjs dist/italiano/browser <bygge>
//
// Utan det sparar service workern bara de delar av appen som redan har öppnats med nät, och
// ett tryck på en flik som inte har öppnats gör ingenting offline.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, build] = process.argv.slice(2);
if (!dir || !build) {
  console.error('Användning: node scripts/sw-precache.mjs <byggmapp> <bygge>');
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((f) => /\.(js|css)$/.test(f) && f !== 'sw.js')
  .sort();
const path = join(dir, 'sw.js');
const sw = readFileSync(path, 'utf8');
const cache = /const CACHE = '[^']*';/;
if (!cache.test(sw) || !sw.includes('/* BYGGET */')) {
  console.error('sw.js saknar cachenamnet eller markeringen /* BYGGET */.');
  process.exit(1);
}
writeFileSync(
  path,
  sw
    .replace(cache, `const CACHE = 'italiano-${build}';`)
    .replace('/* BYGGET */', files.map((f) => `'${f}',`).join('\n  ')),
);
console.log(`sw.js: ${files.length} filer i förcachen, cachen heter italiano-${build}.`);
