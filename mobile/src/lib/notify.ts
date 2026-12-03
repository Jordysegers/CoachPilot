// Meldingen voor anderen (collectie "notifications"), plus een push via /api/push van de website.
import { API_BASE } from './config';
import { addDoc } from './db';
import { supabase } from './supabase';

export type Notif = {
  to: string;
  type: 'mention' | 'reply' | 'rreply' | 'ncomment' | 'nreply' | 'like' | 'dm' | 'friendreq' | 'friendok' | 'approved' | 'rejected' | 'renamed' | string;
  from?: string;
  title?: string;
  postId?: string;
  replyId?: string | null;
  newsId?: string;
  chatId?: string;
  parking?: string | null;
  createdAt?: number;
  read?: boolean;
};

export type Mention = { id: string; name: string };

/** Eén melding per ontvanger, nooit naar jezelf (zelfde regels als notify() in de web-app). */
export async function notify(me: string | null, list: (Notif | null | false | undefined)[]) {
  if (!me) return;
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const n of list) {
    if (!n || !n.to || n.to === me || seen.has(n.to)) continue;
    seen.add(n.to);
    try {
      ids.push(await addDoc('notifications', { ...n, from: me, createdAt: Date.now(), read: false }));
    } catch {}
  }
  if (ids.length) sendPush({ ids }).catch(() => {});
}

export async function sendPush(payload: object) {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) return null;
  const r = await fetch(API_BASE + '/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
    body: JSON.stringify(payload),
  });
  return r.json().catch(() => null);
}

/** Alleen de vermeldingen die nog echt in de tekst staan. */
export const keptMentions = (text: string, ms: Mention[]) => ms.filter((m, i) => text.includes('@' + m.name) && ms.findIndex((x) => x.id === m.id) === i);
