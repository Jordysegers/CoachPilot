// Naslag: basisartikelen uit de app, aangevuld en overschreven door de collectie "wiki".
import { useMemo } from 'react';
import { WIKI_CATS, WIKI_SEED, type WikiArticle } from '../data/wiki';
import { useCollection } from './db';

export function useWiki() {
  const { docs, loading } = useCollection<WikiArticle>('wiki');
  return useMemo(() => {
    const m = new Map<string, WikiArticle>(WIKI_SEED.map((a) => [a.id, a]));
    docs.forEach((d) => m.set(d.id, { ...(m.get(d.id) || {}), ...d, id: d.id }));
    const articles = [...m.values()].filter((a) => !a.deleted && a.title).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title, 'nl'));
    return { articles, cats: WIKI_CATS, byId: (id: string) => articles.find((a) => a.id === id), loading };
  }, [docs, loading]);
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function searchWiki(list: WikiArticle[], q: string) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list
    .map((a) => {
      const t = norm(a.title), s = norm(a.summary + ' ' + a.body);
      const score = words.reduce((n, w) => n + (t.includes(w) ? 3 : s.includes(w) ? 1 : -99), 0);
      return { a, score };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((x) => x.a);
}

export const slug = (s: string) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'artikel';
