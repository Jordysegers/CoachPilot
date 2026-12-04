// Vrienden en privéberichten (collecties "friends" en "chats", zelfde opzet als de web-app).
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from './auth';
import { addDoc, deleteDoc, setDoc, updateDoc, useCollection } from './db';
import { notify } from './notify';

export type Friend = { users: string[]; from: string; to: string; status: 'pending' | 'accepted'; at: number; acceptedAt?: number };
export type Chat = { users: string[]; lastAt: number; lastText: string; lastBy: string; unread?: Record<string, boolean>; unreadN?: Record<string, number> };
export type FriendState = 'none' | 'sent' | 'received' | 'friends';

export const pairId = (a: string, b: string) => [a, b].sort().join('~');

type Ctx = {
  stateOf: (id: string) => FriendState;
  friends: string[];
  requests: (Friend & { id: string })[];
  chats: (Chat & { id: string })[];
  unreadOf: (c?: Chat) => number;
  unreadChats: number;
  add: (id: string) => Promise<void>;
  accept: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  send: (to: string, text: string, photos: string[]) => Promise<void>;
  markRead: (to: string) => Promise<void>;
};

const SCtx = createContext<Ctx | null>(null);

export function SocialProvider({ children }: { children: ReactNode }) {
  const { uid, nameOf } = useAuth();
  const { docs: fr } = useCollection<Friend>(uid ? 'friends' : null);
  const { docs: ch } = useCollection<Chat>(uid ? 'chats' : null);

  const value = useMemo<Ctx>(() => {
    const me = uid || '';
    const mine = fr.filter((f) => (f.users || []).includes(me));
    const byId = Object.fromEntries(mine.map((f) => [f.id, f]));
    const chats = ch.filter((c) => (c.users || []).includes(me)).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
    const unreadOf = (c?: Chat) => (!c || !c.unread || !c.unread[me] ? 0 : Math.max(1, c.unreadN?.[me] || 1));
    const stateOf = (id: string): FriendState => {
      const f = byId[pairId(me, id)];
      if (!f) return 'none';
      if (f.status === 'accepted') return 'friends';
      return f.from === me ? 'sent' : 'received';
    };
    return {
      stateOf,
      friends: mine.filter((f) => f.status === 'accepted').map((f) => f.users.find((u) => u !== me)!).filter(Boolean),
      requests: mine.filter((f) => f.status === 'pending' && f.to === me),
      chats,
      unreadOf,
      unreadChats: chats.reduce((a, c) => a + unreadOf(c), 0),
      async add(id) {
        if (!me || id === me) return;
        await setDoc('friends/' + pairId(me, id), { users: [me, id].sort(), from: me, to: id, status: 'pending', at: Date.now() });
        notify(me, [{ to: id, type: 'friendreq', title: nameOf(me) }]);
      },
      async accept(id) {
        await updateDoc('friends/' + pairId(me, id), { status: 'accepted', acceptedAt: Date.now() });
        notify(me, [{ to: id, type: 'friendok', title: nameOf(me) }]);
      },
      async remove(id) {
        await deleteDoc('friends/' + pairId(me, id));
      },
      async send(to, text, photos) {
        const pid = pairId(me, to);
        const prev = chats.find((c) => c.id === pid);
        const prevN = prev?.unreadN?.[to] || 0;
        const m = { text, photos, author: me, createdAt: Date.now() };
        // Bericht en gesprek tegelijk opslaan; het bericht staat dankzij addDoc al direct in beeld.
        await Promise.all([
          addDoc(`chats/${pid}/messages`, m),
          setDoc('chats/' + pid, {
          users: [me, to].sort(),
          lastAt: m.createdAt,
          lastText: text ? text.slice(0, 120) : 'Foto',
          lastBy: me,
          unread: { [to]: true, [me]: false },
          unreadN: { [to]: prevN + 1, [me]: 0 },
          }),
        ]);
        notify(me, [{ to, type: 'dm', chatId: pid, title: text ? text.slice(0, 80) : 'Foto' }]);
      },
      async markRead(to) {
        const pid = pairId(me, to);
        const c = chats.find((x) => x.id === pid);
        if (!c || !c.unread?.[me]) return;
        await updateDoc('chats/' + pid, { unread: { ...(c.unread || {}), [me]: false }, unreadN: { ...(c.unreadN || {}), [me]: 0 } }).catch(() => {});
      },
    };
  }, [fr, ch, uid, nameOf]);

  return <SCtx.Provider value={value}>{children}</SCtx.Provider>;
}

export function useSocial() {
  const v = useContext(SCtx);
  if (!v) throw new Error('useSocial buiten SocialProvider');
  return v;
}
