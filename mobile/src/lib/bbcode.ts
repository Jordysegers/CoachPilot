// BBCode in reacties: [b] [i] [u] [s] [url] [url=…] [quote] [quote=naam] [code].
// Ontleden tot een boom voor de app, en omzetten naar HTML voor de website.
export type BBNode = string | { tag: string; arg?: string; kids: BBNode[] };

const TAGS = ['b', 'i', 'u', 's', 'url', 'quote', 'code'];
const RE = /\[(\/?)(b|i|u|s|url|quote|code)(?:=([^\]]{1,300}))?\]/gi;

export const hasBB = (s: string) => /\[(b|i|u|s|url|quote|code)(=[^\]]*)?\][\s\S]*?\[\/\1\]/i.test(s || '');

export function parseBB(src: string): BBNode[] {
  const root: { tag: string; arg?: string; kids: BBNode[] } = { tag: '', kids: [] };
  const stack = [root];
  let last = 0;
  const push = (n: BBNode) => {
    const kids = stack[stack.length - 1].kids;
    if (typeof n === 'string' && typeof kids[kids.length - 1] === 'string') kids[kids.length - 1] += n;
    else if (n !== '') kids.push(n);
  };
  for (const m of src.matchAll(RE)) {
    const [raw, close, name, arg] = m;
    const tag = name.toLowerCase();
    const i = m.index || 0;
    const top = stack[stack.length - 1];
    // Binnen [code] telt alles als tekst, behalve de afsluitende tag.
    if (top.tag === 'code' && !(close && tag === 'code')) continue;
    push(src.slice(last, i));
    last = i + raw.length;
    if (!close) {
      const n = { tag, arg: arg?.trim(), kids: [] as BBNode[] };
      push(n);
      stack.push(n);
    } else {
      const at = stack.map((s) => s.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      else push(raw);
    }
  }
  push(src.slice(last));
  // Niet afgesloten tags: laat ze als gewone tekst staan.
  const flat = (nodes: BBNode[]): BBNode[] => nodes;
  return flat(root.kids);
}

export const safeUrl = (u?: string) => {
  const t = (u || '').trim();
  if (/^https?:\/\//i.test(t)) return t;
  if (/^www\./i.test(t)) return 'https://' + t;
  return null;
};

export const plainOf = (n: BBNode): string => (typeof n === 'string' ? n : n.kids.map(plainOf).join(''));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML voor de website: zelfde opmaak als in de app. */
export function bbToHtml(src: string): string {
  const html = (nodes: BBNode[]): string =>
    nodes
      .map((n) => {
        if (typeof n === 'string') return esc(n).replace(/\n/g, '<br>');
        const inner = html(n.kids);
        switch (n.tag) {
          case 'b':
            return `<strong>${inner}</strong>`;
          case 'i':
            return `<em>${inner}</em>`;
          case 'u':
            return `<u>${inner}</u>`;
          case 's':
            return `<s>${inner}</s>`;
          case 'code':
            return `<code>${inner}</code>`;
          case 'quote':
            return `<blockquote>${n.arg ? `<cite>${esc(n.arg)}</cite>` : ''}${inner}</blockquote>`;
          case 'url': {
            const u = safeUrl(n.arg || plainOf(n));
            return u ? `<a href="${esc(u)}" target="_blank" rel="noopener nofollow">${inner}</a>` : inner;
          }
        }
        return inner;
      })
      .join('');
  return html(parseBB(src));
}

/** Tekst zonder tags, voor voorbeelden in lijsten en meldingen. */
export const stripBB = (s: string) => s.replace(RE, '');
export { TAGS as BB_TAGS };
