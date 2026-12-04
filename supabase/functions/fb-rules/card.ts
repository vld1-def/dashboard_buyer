/* ═══════════ TELEGRAM CARDS: THE PICTURE UNDER AN ALERT ═══════════

   Three cards, agreed with the user on mockups (2026-12-04):
     stop — what was switched off: a header in the action's colour, one
            row per ad with its numbers, the bad number in red;
     cut  — a budget cut: big «$50 → $35», below it which ad and why;
     sum  — many things at once: one summary picture instead of ten.

   This file only BUILDS the tree (plain objects satori understands, no
   JSX, no imports), so it can be tested in Node with the same code the
   function runs. Rendering to PNG lives in index.ts (cardPng).

   No emoji inside the picture: the fonts are Inter only, and an emoji
   would come out as an empty box. Signs used here (· — › …) are in
   Inter's Latin part; arrows are drawn. */

export type Pill = { t: string; bad?: boolean };
export type StopRow = { name: string; sub: string; spend: string; pills: Pill[] };
export type CardStop = { kind: 'stop'; dry: boolean; failed: number; rule: string; sub: string;
                         rows: StopRow[]; more: number; when: string };
export type CardCut = { kind: 'cut'; dry: boolean; rule: string; sub: string; label: string;
                        from: string; to: string; via: string; bad: string; k1: string; k2: string;
                        more: number; error: string; when: string };
export type CardSum = { kind: 'sum'; title: string; sub: string;
                        kpi: { v: string; l: string; c: string }[];
                        rows: { a: string; b: string; c: string }[]; more: number; when: string };
export type Card = CardStop | CardCut | CardSum;

type Node = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };
type Kid = Node | string | null | false | undefined;

function el(style: Record<string, unknown>, ...kids: Kid[]): Node {
  const list = kids.filter(k => k !== null && k !== false && k !== undefined && k !== '') as (Node | string)[];
  return { type: 'div', props: { style: { display: 'flex', ...style },
    children: list.length === 1 ? list[0] : list } };
}
/* An arrow drawn, not typed: «→» is not in the Latin subset of Inter
   and came out as a box. */
function arrow(color: string, size: number): Node {
  return { type: 'svg', props: { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    children: [{ type: 'path', props: { d: 'M4 12h15' } }, { type: 'path', props: { d: 'M13 6l6 6-6 6' } }] } } as unknown as Node;
}
function down(color: string, size: number): Node {
  return { type: 'svg', props: { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    children: [{ type: 'path', props: { d: 'M12 4v15' } }, { type: 'path', props: { d: 'M6 13l6 6 6-6' } }] } } as unknown as Node;
}
const txt = (s: string, style: Record<string, unknown> = {}): Node => el(style, String(s));

export const CARD_W = 560;
const C = { bg: '#0b0b0f', foot: '#0e0e13', line: 'rgba(255,255,255,0.06)', mute: '#8a8a95',
            dim: '#71717a', text: '#e9e9ec', white: '#ffffff', red: '#fca5a5', redBg: 'rgba(239,68,68,0.16)',
            amb: '#fbbf24', ambBg: 'rgba(245,158,11,0.18)', pill: 'rgba(255,255,255,0.06)' };

/* Long names are cut from the START: geo and IDs live at the end. */
export function cut(s: string, n: number): string {
  const v = String(s || '').trim();
  return v.length > n ? '…' + v.slice(-(n - 1)) : v;
}

function foot(left: string, right: string): Node {
  return el({ justifyContent: 'space-between', padding: '12px 22px', background: C.foot,
              color: C.dim, fontSize: 12, fontWeight: 600 }, txt(left), txt(right));
}

function frame(...kids: Kid[]): Node {
  return el({ flexDirection: 'column', width: CARD_W, background: C.bg, color: C.text,
              fontFamily: 'Inter, InterCyr' }, ...kids);
}

function stopCard(c: CardStop): Node {
  const tag = c.dry ? 'WOULD STOP · ' + (c.rows.length + c.more) + ' (REPORT ONLY)'
    : 'STOPPED · ' + (c.rows.length + c.more - c.failed) + (c.rows.length + c.more === 1 ? ' AD' : ' ADS')
      + (c.failed ? ' · ' + c.failed + ' FAILED' : '');
  return frame(
    el({ flexDirection: 'column', padding: '20px 22px 16px',
         backgroundImage: c.dry ? 'linear-gradient(135deg, #1d2433, #0b0d14 70%)'
                                : 'linear-gradient(135deg, #3b1d1d, #16080a 70%)',
         borderBottom: '1px solid ' + C.line },
      el({},
        txt(tag, { padding: '5px 10px', borderRadius: 7, fontSize: 11, fontWeight: 900, letterSpacing: 1.4,
                   background: c.dry ? 'rgba(148,163,184,0.18)' : C.redBg, color: c.dry ? '#cbd5e1' : C.red })),
      txt(cut(c.rule, 40), { marginTop: 12, fontSize: 23, fontWeight: 900, color: C.white }),
      txt(cut(c.sub, 70), { marginTop: 3, fontSize: 13, fontWeight: 600, color: '#a1a1aa' })),
    ...c.rows.map(r => el({ flexDirection: 'column', padding: '13px 22px', borderBottom: '1px solid ' + C.line },
      el({ justifyContent: 'space-between', alignItems: 'flex-start' },
        el({ flexDirection: 'column', maxWidth: 380 },
          txt(cut(r.name, 34), { fontSize: 16, fontWeight: 800, color: C.white }),
          txt(cut(r.sub, 52), { marginTop: 2, fontSize: 12, fontWeight: 600, color: C.mute })),
        el({ flexDirection: 'column', alignItems: 'flex-end' },
          txt(r.spend, { fontSize: 17, fontWeight: 900, color: C.white }),
          txt('spent', { fontSize: 11, fontWeight: 600, color: C.mute }))),
      el({ flexWrap: 'wrap', marginTop: 7 },
        ...r.pills.map(p => txt(p.t, { padding: '4px 9px', marginRight: 6, marginTop: 4, borderRadius: 7,
          fontSize: 12, fontWeight: 700, background: p.bad ? C.redBg : C.pill, color: p.bad ? C.red : '#d4d4d8' }))))),
    c.more ? txt('+ ' + c.more + ' more', { padding: '11px 22px', fontSize: 13, fontWeight: 700, color: C.mute,
                                            borderBottom: '1px solid ' + C.line }) : null,
    foot('CRM Rules · auto', c.when));
}

function cutCard(c: CardCut): Node {
  const bad = !!c.error;
  return frame(
    el({ alignItems: 'center', padding: '20px 22px',
         backgroundImage: 'linear-gradient(135deg, #3a2a0b, #120d05 70%)' },
      el({ width: 48, height: 48, borderRadius: 14, background: C.ambBg, alignItems: 'center',
           justifyContent: 'center', marginRight: 14 }, down(C.amb, 26)),
      el({ flexDirection: 'column' },
        txt((c.dry ? 'Would cut ' : bad ? 'Cut failed ' : 'Budget cut ') + c.label,
            { fontSize: 21, fontWeight: 900, color: C.white }),
        txt(cut(c.rule + ' · ' + c.sub, 62), { marginTop: 3, fontSize: 12.5, fontWeight: 600, color: '#d4b98a' }))),
    el({ alignItems: 'center', justifyContent: 'center', padding: '24px 22px 20px' },
      el({ flexDirection: 'column', alignItems: 'center' },
        txt(c.from, { fontSize: 36, fontWeight: 900, color: C.dim, textDecoration: 'line-through' }),
        txt('WAS', { fontSize: 11, fontWeight: 700, color: C.mute, letterSpacing: 1.2 })),
      el({ margin: '0 22px 16px' }, arrow(C.amb, 30)),
      el({ flexDirection: 'column', alignItems: 'center' },
        txt(c.to, { fontSize: 36, fontWeight: 900, color: bad ? C.red : C.white }),
        txt(c.dry ? 'WOULD BE / DAY' : 'NOW / DAY', { fontSize: 11, fontWeight: 700, color: C.mute, letterSpacing: 1.2 }))),
    el({ flexDirection: 'column', margin: '0 22px 18px', padding: '12px 14px', borderRadius: 12,
         background: 'rgba(255,255,255,0.04)' },
      el({ justifyContent: 'space-between' },
        txt(cut(c.via, 30), { fontSize: 14, fontWeight: 800, color: C.white }),
        txt(cut(c.bad, 30), { fontSize: 14, fontWeight: 800, color: C.red })),
      el({ justifyContent: 'space-between', marginTop: 5 },
        txt(c.k1, { fontSize: 12, fontWeight: 600, color: C.mute }),
        txt(c.k2, { fontSize: 12, fontWeight: 600, color: C.mute })),
      c.more ? txt('+ ' + c.more + ' more bad ad(s) under the same budget',
                   { marginTop: 6, fontSize: 12, fontWeight: 600, color: C.mute }) : null,
      bad ? txt(cut(c.error, 70), { marginTop: 6, fontSize: 12, fontWeight: 700, color: C.red }) : null),
    foot('CRM Rules · auto', c.when));
}

function sumCard(c: CardSum): Node {
  return frame(
    el({ flexDirection: 'column', padding: '20px 22px 14px' },
      txt(c.title, { fontSize: 21, fontWeight: 900, color: C.white }),
      txt(c.sub, { marginTop: 3, fontSize: 12.5, fontWeight: 600, color: C.mute })),
    el({ padding: '0 22px 16px' },
      ...c.kpi.map((k, i) => el({ flexDirection: 'column', flexGrow: 1, flexBasis: 0, padding: '11px 13px',
          borderRadius: 12, background: 'rgba(255,255,255,0.04)', marginLeft: i ? 8 : 0 },
        txt(k.v, { fontSize: 23, fontWeight: 900, color: k.c || C.white }),
        txt(k.l, { fontSize: 10, fontWeight: 800, letterSpacing: 1.2, color: C.mute })))),
    ...c.rows.map(r => el({ padding: '10px 22px', borderTop: '1px solid ' + C.line, alignItems: 'center' },
      txt(cut(r.a, 30), { width: 220, fontSize: 13, fontWeight: 800, color: C.white }),
      txt(cut(r.b, 26), { flexGrow: 1, fontSize: 12.5, fontWeight: 600, color: '#d4d4d8' }),
      txt(r.c, { fontSize: 12.5, fontWeight: 700, color: '#d4d4d8' }))),  // r.c: «$85 › $60», no arrow glyph
    c.more ? txt('+ ' + c.more + ' more', { padding: '10px 22px', borderTop: '1px solid ' + C.line,
                                            fontSize: 12.5, fontWeight: 700, color: C.mute }) : null,
    foot('CRM Rules · auto', c.when));
}

export function cardTree(c: Card): Node {
  return c.kind === 'stop' ? stopCard(c) : c.kind === 'cut' ? cutCard(c) : sumCard(c);
}

/* Fonts the card needs (Inter woff from the npm CDN). Latin and
   Cyrillic are separate files: names of ads are often Ukrainian. */
export const CARD_FONTS: { url: string; weight: number; name: string }[] = [600, 700, 800, 900].flatMap(w => [
  { url: 'inter-latin-' + w + '-normal.woff', weight: w, name: 'Inter' },
  { url: 'inter-cyrillic-' + w + '-normal.woff', weight: w, name: 'InterCyr' }]);
