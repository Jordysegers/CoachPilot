// Mijn meldingen (live), met het aantal ongelezen voor het belletje.
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from './auth';
import { updateDoc, useCollection, type WithId } from './db';
import type { Notif } from './notify';

type Ctx = { list: WithId<Notif>[]; unread: number; unreadDm: number; markRead: (l: WithId<Notif>[]) => Promise<void> };
const NCtx = createContext<Ctx>({ list: [], unread: 0, unreadDm: 0, markRead: async () => {} });

export function NotifsProvider({ children }: { children: ReactNode }) {
  const { uid } = useAuth();
  const { docs } = useCollection<Notif>(uid ? 'notifications' : null, { where: uid ? [['to', uid]] : [], orderBy: 'createdAt', dir: 'desc', limit: 200 });
  const value = useMemo<Ctx>(
    () => ({
      list: docs,
      unread: docs.filter((n) => !n.read && n.type !== 'dm').length,
      unreadDm: docs.filter((n) => !n.read && n.type === 'dm').length,
      async markRead(l) {
        for (const n of l) if (!n.read) await updateDoc('notifications/' + n.id, { read: true }).catch(() => {});
      },
    }),
    [docs],
  );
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
