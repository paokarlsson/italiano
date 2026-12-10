/**
 * Mätningarna bredvid varje skärmdump. Funktionen körs i sidan (`page.evaluate`), så allt
 * den behöver ligger inuti den — inga importer, inga hjälpfunktioner utanför.
 *
 * Gränserna:
 * - tryckyta under 44 × 44 CSS-pixlar (Apples riktlinje) och under 24 × 24 (WCAG 2.2, 2.5.8).
 *   Ord i löpande text (`display: inline`) är undantagna i WCAG men räknas ändå, märkta.
 * - kontrast under 4,5:1 för vanlig text och 3:1 för stor (24 px, eller 18,66 px fet). Den
 *   räknas mot närmaste ogenomskinliga bakgrundsfärg och hoppar över text på bilder och
 *   övertoningar — den är ungefärlig.
 */
export interface Target {
  label: string;
  tag: string;
  w: number;
  h: number;
  x: number;
  y: number;
  inline: boolean;
}

export interface Metrics {
  viewport: { width: number; height: number };
  /** Sidans höjd i antal skärmar. */
  screens: number;
  /** Sant när sidan går att dra i sidled. */
  overflowX: boolean;
  /** Element som sticker ut över skärmkanten utan att ligga i en rullbar rad. */
  outside: { what: string; left: number; right: number }[];
  targets: { total: number; under44: Target[]; under24: Target[] };
  text: { minPx: number; under14: { text: string; px: number }[] };
  contrast: { text: string; ratio: number; need: number; color: string; bg: string }[];
  /** Fasta och klistrade lager — flikraden, bladet — och hur stor del av skärmen de tar. */
  fixed: { what: string; top: number; height: number; share: number }[];
  headings: string[];
  imagesWithoutAlt: string[];
  lang: string;
}

export function collectMetrics(): Metrics {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clean = (s: string | null | undefined, n = 60) =>
    (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  const isVisible = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    for (let a: Element | null = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) {
        return false;
      }
    }
    return true;
  };

  const describe = (el: Element): string => {
    const name =
      el.getAttribute('aria-label') ||
      (el as HTMLElement).innerText ||
      el.getAttribute('title') ||
      el.getAttribute('alt') ||
      '';
    const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} «${clean(name, 40)}»`;
  };

  // Tryckytor
  const interactive = [
    ...document.querySelectorAll(
      'a[href], button, [role=button], [role=link], [role=tab], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => isVisible(el) && !(el as HTMLButtonElement).disabled);
  const targets: Target[] = interactive.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      label: describe(el),
      tag: el.tagName.toLowerCase(),
      w: Math.round(r.width),
      h: Math.round(r.height),
      x: Math.round(r.left),
      y: Math.round(r.top + window.scrollY),
      inline: getComputedStyle(el).display === 'inline',
    };
  });

  // Överspill i sidled
  const scrollsX = (el: Element): boolean => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const o = getComputedStyle(a).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
    }
    return false;
  };
  const outside = [...document.body.querySelectorAll('*')]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > vw + 1 || r.left < -1) && isVisible(el) && !scrollsX(el);
    })
    .slice(0, 12)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { what: describe(el), left: Math.round(r.left), right: Math.round(r.right) };
    });

  // Text: storlek och kontrast
  type Rgba = { r: number; g: number; b: number; a: number };
  const parse = (c: string): Rgba | null => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r, g, b, a };
  };
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (c: Rgba) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  const blend = (fg: Rgba, bg: Rgba): Rgba => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const background = (el: Element): Rgba | null => {
    for (let a: Element | null = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.backgroundImage !== 'none') return null;
      const c = parse(cs.backgroundColor);
      if (c && c.a >= 0.95) return c;
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  };
  const hex = (c: Rgba) =>
    '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  const under14: Metrics['text']['under14'] = [];
  const contrast: Metrics['contrast'] = [];
  let minPx = Infinity;
  const seen = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = clean(node.textContent, 50);
    const el = node.parentElement;
    if (!text || !el || !isVisible(el)) continue;
    const cs = getComputedStyle(el);
    const px = parseFloat(cs.fontSize);
    minPx = Math.min(minPx, px);
    if (px < 14 && under14.length < 20) under14.push({ text, px });
    const fg = parse(cs.color);
    const bg = background(el);
    if (!fg || !bg) continue;
    const solid = blend(fg, bg);
    const [hi, lo] = [lum(solid), lum(bg)].sort((a, b) => b - a);
    const ratio = Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
    const bold = Number(cs.fontWeight) >= 700;
    const need = px >= 24 || (bold && px >= 18.66) ? 3 : 4.5;
    const key = `${hex(solid)}/${hex(bg)}/${need}`;
    if (ratio < need && !seen.has(key)) {
      seen.add(key);
      contrast.push({ text, ratio, need, color: hex(solid), bg: hex(bg) });
    }
  }

  // Fasta lager
  const fixed = [...document.body.querySelectorAll('*')]
    .filter((el) => {
      const p = getComputedStyle(el).position;
      return (p === 'fixed' || p === 'sticky') && isVisible(el);
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      const height = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      return {
        what: describe(el),
        top: Math.round(r.top),
        height: Math.round(height),
        share: Math.round((height / vh) * 100) / 100,
      };
    })
    .filter((f) => f.height > 0);

  return {
    viewport: { width: vw, height: vh },
    screens: Math.round((document.documentElement.scrollHeight / vh) * 10) / 10,
    overflowX: document.documentElement.scrollWidth > vw + 1,
    outside,
    targets: {
      total: targets.length,
      under44: targets.filter((t) => t.w < 44 || t.h < 44),
      under24: targets.filter((t) => t.w < 24 || t.h < 24),
    },
    text: { minPx: minPx === Infinity ? 0 : minPx, under14 },
    contrast,
    fixed,
    headings: [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .filter(isVisible)
      .map((h) => `${h.tagName.toLowerCase()} ${clean((h as HTMLElement).innerText)}`),
    imagesWithoutAlt: [...document.querySelectorAll('img:not([alt])')].map((img) =>
      clean((img as HTMLImageElement).src, 80),
    ),
    lang: document.documentElement.lang,
  };
}
