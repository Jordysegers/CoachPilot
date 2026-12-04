// Beperkte HTML (van de editor in de app en op de website) omzetten naar dezelfde boom als BBCode.
import type { BBNode } from './bbcode';

const MAP: Record<string, string> = { strong: 'b', b: 'b', em: 'i', i: 'i', u: 'u', s: 's', strike: 's', del: 's', a: 'url', code: 'code', blockquote: 'quote', ul: 'list', ol: 'olist', li: 'li', cite: 'cite' };
const BLOCK = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4']);
const VOID = new Set(['br', 'img', 'hr', 'input', 'meta']);

const ent = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');

type N = { tag: string; arg?: string; kids: BBNode[] };

export function htmlToNodes(html: string): BBNode[] {
  const root: N = { tag: '', kids: [] };
  const stack: N[] = [root];
  const push = (n: BBNode) => {
    const kids = stack[stack.length - 1].kids;
    if (typeof n === 'string') {
      if (!n) return;
      if (typeof kids[kids.length - 1] === 'string') kids[kids.length - 1] += n;
      else kids.push(n);
    } else kids.push(n);
  };
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  for (const m of (html || '').matchAll(re)) {
    if (m[4] !== undefined) {
      push(ent(m[4]));
      continue;
    }
    const close = !!m[1];
    const name = m[2].toLowerCase();
    if (name === 'br') {
      push('\n');
      continue;
    }
    if (VOID.has(name)) continue;
    const tag = MAP[name] || (BLOCK.has(name) ? 'block' : 'span');
    if (!close) {
      const href = tag === 'url' ? /href\s*=\s*"([^"]*)"/i.exec(m[3])?.[1] : undefined;
      const n: N = { tag, arg: href ? ent(href) : undefined, kids: [] };
      push(n);
      stack.push(n);
    } else {
      const at = stack.map((s) => s.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
    }
  }
  return flatten(root.kids);
}

// Blokken (div, p) worden hun inhoud met een regelovergang erachter; losse spans verdwijnen.
function flatten(nodes: BBNode[]): BBNode[] {
  const out: BBNode[] = [];
  const add = (n: BBNode) => {
    if (typeof n === 'string' && typeof out[out.length - 1] === 'string') out[out.length - 1] += n;
    else out.push(n);
  };
  nodes.forEach((n, i) => {
    if (typeof n === 'string') return add(n);
    if (n.tag === 'span') return flatten(n.kids).forEach(add);
    if (n.tag === 'block') {
      const prev = out[out.length - 1];
      if (typeof prev === 'string' && prev && !prev.endsWith('\n')) add('\n');
      flatten(n.kids).forEach(add);
      if (i < nodes.length - 1) add('\n');
      return;
    }
    add({ ...n, kids: flatten(n.kids) });
  });
  return out;
}
