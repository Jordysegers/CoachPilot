// Mijn meldingen (live), met het aantal ongelezen voor het belletje.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './auth';
import { deleteDoc, liveIds, updateDoc, useCollection, type WithId } from './db';
import type { Notif } from './notify';

type Ctx = { list: WithId<Notif>[]; unread: number; unreadDm: number; markRead: (l: WithId<Notif>[]) => Promise<void> };
const NCtx = createContext<Ctx>({ list: [], unread: 0, unreadDm: 0, markRead: async () => {} });

export function NotifsProvider({ children }: { children: ReactNode }) {
  const { uid } = useAuth();
  const { docs } = useCollection<Notif>(uid ? 'notifications' : null, { where: uid ? [['to', uid]] : [], orderBy: 'createdAt', dir: 'desc', limit: 200 });
  // Meldingen over een vraag of nieuwsbericht dat niet meer bestaat: weg uit de lijst en uit de database.
  const [gone, setGone] = useState<Set<string>>(new Set());
  const checked = useRef(new Set<string>());
  useEffect(() => {
    const todo = (k: 'postId' | 'newsId') => [...new Set(docs.map((n) => (n as any)[k] as string | undefined).filter((x): x is string => !!x && !checked.current.has(k + x)))];
    const posts = todo('postId');
    const news = todo('newsId');
    if (!posts.length && !news.length) return;
    (async () => {
      try {
        const [lp, ln] = await Promise.all([posts.length ? liveIds('posts', posts) : new Set<string>(), news.length ? liveIds('news', news) : new Set<string>()]);
        posts.forEach((x) => checked.current.add('postId' + x));
        news.forEach((x) => checked.current.add('newsId' + x));
        const dead = docs.filter((n) => (n.postId && posts.includes(n.postId) && !lp.has(n.postId)) || ((n as any).newsId && news.includes((n as any).newsId) && !ln.has((n as any).newsId)));
        if (!dead.length) return;
        setGone((g) => new Set([...g, ...dead.map((n) => n.id)]));
        for (const n of dead) deleteDoc('notifications/' + n.id).catch(() => {});
      } catch {}
    })();
  }, [docs]);

  const value = useMemo<Ctx>(() => {
    const shown = docs.filter((n) => !gone.has(n.id));
    return {
      list: shown,
      unread: shown.filter((n) => !n.read && n.type !== 'dm').length,
      unreadDm: shown.filter((n) => !n.read && n.type === 'dm').length,
      async markRead(l) {
        for (const n of l) if (!n.read) await updateDoc('notifications/' + n.id, { read: true }).catch(() => {});
      },
    };
  }, [docs, gone]);
  return <NCtx.Provider value={value}>{children}</NCtx.Provider>;
}

export const useNotifs = () => useContext(NCtx);

export function notifText(n: Notif, who: string) {
  const t = n.title ? '“' + n.title + '”' : '';
  return (
    (
      {
        friendreq: who + ' wil vrienden met je worden',
        friendok: who + ' heeft je vriendschapsverzoek geaccepteerd',
        dm: who + ' stuurde je een bericht',
        mention: who + ' noemde je in ' + t,
        ncomment: who + ' reageerde op je nieuwsbericht ' + t,
        nreply: who + ' antwoordde op je reactie bij ' + t,
        reply: who + ' reageerde op je vraag ' + t,
        rreply: who + ' antwoordde op je reactie in ' + t,
        like: who + ' vond je bericht nuttig in ' + t,
        renamed: 'Een moderator heeft je profielnaam of gebruikersnaam aangepast (' + (n.title || '') + ')',
        approved: 'Je inzending voor ' + (n.title || 'een parking') + ' is goedgekeurd en staat live',
        rejected: 'Je inzending voor ' + (n.title || 'een parking') + ' is afgewezen',
      } as Record<string, string>
    )[n.type] || who + ' deed iets in ' + t
  );
}
