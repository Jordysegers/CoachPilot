// Opmaak in het invoerveld zonder codes: platte tekst plus stukken met een stijl.
// Bij versturen wordt het BBCode, zodat de website en RichText het blijven begrijpen.
export type Tag = 'b' | 'i' | 'u' | 's';
export type Mark = { s: number; e: number; t: Tag };
export const TAGS: Tag[] = ['b', 'i', 'u', 's'];

function clean(ms: Mark[]): Mark[] {
  const out: Mark[] = [];
  for (const t of TAGS) {
    const l = ms.filter((m) => m.t === t && m.e > m.s).sort((a, b) => a.s - b.s);
    for (const m of l) {
      const last = out[out.length - 1];
      if (last && last.t === t && m.s <= last.e) last.e = Math.max(last.e, m.e);
      else out.push({ ...m });
    }
  }
  return out;
}

/** Past de stukken aan na een tekstwijziging; nieuwe tekens krijgen de actieve stijlen. */
export function applyEdit(prev: string, next: string, marks: Mark[], active: Tag[]): Mark[] {
  let p = 0;
  while (p < prev.length && p < next.length && prev[p] === next[p]) p++;
  let suf = 0;
  while (suf < prev.length - p && suf < next.length - p && prev[prev.length - 1 - suf] === next[next.length - 1 - suf]) suf++;
  const oldEnd = prev.length - suf;
  const ins = next.length - suf - p;
  const delta = next.length - prev.length;
  // Een begin schuift mee met wat ervoor getypt wordt; een einde groeit niet vanzelf mee.
  const mapS = (x: number) => (x < p ? x : x >= oldEnd ? x + delta : p + ins);
  const mapE = (x: number) => (x <= p ? x : x >= oldEnd ? x + delta : p);
  const ms = marks.map((m) => ({ ...m, s: mapS(m.s), e: mapE(m.e) }));
  if (ins > 0) for (const t of active) ms.push({ s: p, e: p + ins, t });
  return clean(ms);
}

/** Zet een stijl aan of uit voor een selectie. */
export function toggleRange(marks: Mark[], t: Tag, a: number, b: number): Mark[] {
  const covered = marks.some((m) => m.t === t && m.s <= a && m.e >= b);
  if (!covered) return clean([...marks, { s: a, e: b, t }]);
  const out: Mark[] = [];
  for (const m of marks) {
    if (m.t !== t || m.e <= a || m.s >= b) out.push(m);
    else {
      if (m.s < a) out.push({ s: m.s, e: a, t });
      if (m.e > b) out.push({ s: b, e: m.e, t });
    }
  }
  return clean(out);
}

/** Stukken tekst met hun stijlen, om in het invoerveld te tonen. */
export function segments(text: string, marks: Mark[]) {
  const cuts = new Set([0, text.length]);
  marks.forEach((m) => (cuts.add(m.s), cuts.add(m.e)));
  const pts = [...cuts].filter((x) => x <= text.length).sort((a, b) => a - b);
  const out: { text: string; tags: Tag[] }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (b > a) out.push({ text: text.slice(a, b), tags: TAGS.filter((t) => marks.some((m) => m.t === t && m.s <= a && m.e >= b)) });
  }
  return out;
}

export function toBB(text: string, marks: Mark[]) {
  if (!marks.length) return text;
  return segments(text, marks)
    .map((s) => s.tags.reduce((acc, t) => `[${t}]${acc}[/${t}]`, s.text))
    .join('')
    .replace(/\[\/(b|i|u|s)\]\[\1\]/g, '');
}
