// Moderatie-acties, gelijk aan de web-app (banUser, setEditor, setPro, reviewSub, approveSub …).
import { notify } from './notify';
import { deleteDoc, getDoc, setDoc, updateDoc, useCollection } from './db';

export type Submission = {
  id: string;
  kind: 'new' | 'edit' | 'photo' | 'company' | 'news' | 'newspost' | string;
  parking?: string | null;
  parkingName?: string;
  data?: any;
  note?: string;
  photos?: string[];
  by: string;
  createdAt: number;
  status: 'pending' | 'approved' | 'rejected';
};

export type Report = {
  id: string;
  postId?: string | null;
  postTitle?: string;
  replyId?: string | null;
  newsId?: string | null;
  reviewId?: string | null;
  hangout?: boolean;
  reason: string;
  by: string;
  author: string;
  excerpt?: string;
  createdAt: number;
};

export const SUB_KIND: Record<string, string> = {
  company: 'Nieuw bedrijf',
  new: 'Nieuwe parking',
  photo: 'Foto’s',
  news: 'Nieuwstip',
  newspost: 'Nieuwsbericht',
  wiki: 'Verbetering naslag',
};
export const subKind = (s: Submission) => SUB_KIND[s.kind] || 'Wijziging';

export const FIELD_NL: Record<string, string> = {
  address: 'Adres',
  name: 'Naam',
  price: 'Tarief',
  spots: 'Plekken',
  maxh: 'Max. duur',
  svc: 'Voorzieningen',
  note: 'Tarief en opmerkingen',
  hours: 'Openingstijden',
  phone: 'Telefoon',
};

export async function banUser(me: string, id: string, on: boolean, info: { username?: string; name?: string } = {}) {
  if (on) await setDoc('bans/' + id, { by: me, at: Date.now(), username: info.username || '', name: info.name || '' });
  else await deleteDoc('bans/' + id);
}

export async function setEditor(me: string, id: string, on: boolean) {
  if (on) await setDoc('editors/' + id, { by: me, at: Date.now() });
  else await deleteDoc('editors/' + id);
}

export async function setPro(me: string, id: string, on: boolean) {
  if (on) await setDoc('pro/' + id, { plan: 'manual', until: 0, by: me, at: Date.now() });
  else await deleteDoc('pro/' + id);
}

export async function dismissReport(id: string) {
  await deleteDoc('reports/' + id);
}

export async function reviewSub(me: string, s: Submission, status: 'approved' | 'rejected') {
  await updateDoc('submissions/' + s.id, { status, reviewedBy: me, reviewedAt: Date.now() });
  notify(me, [{ to: s.by, type: status, title: s.parkingName, parking: s.parking ?? null }]).catch(() => {});
}

/** Parking-inzending live zetten: nieuwe parking of wijziging op een bestaande. */
export async function approveParkingSub(me: string, s: Submission, basePhotos: string[] = []) {
  let id: string;
  let doc: any;
  if (s.kind === 'new') {
    id = 'u' + Date.now().toString(36);
    doc = { ...s.data, isNew: true, photos: s.photos || [], addedBy: s.by, addedAt: Date.now() };
  } else {
    id = s.parking!;
    const { id: _i, ...cur } = ((await getDoc('parkings/' + id)) || {}) as any;
    doc = { ...cur, ...(s.data || {}) };
    if ((s.photos || []).length) doc.photos = [...(cur.photos || basePhotos), ...(s.photos || [])];
  }
  await setDoc('parkings/' + id, doc);
  await reviewSub(me, s, 'approved');
}

export async function publishNewsSub(me: string, s: Submission) {
  const d = s.data || {};
  await setDoc('news/n' + Date.now().toString(36), { ...d, author: s.by, createdAt: Date.now(), approvedBy: me });
  await reviewSub(me, s, 'approved');
}

/** Permanente sluiting bevestigen: de parking gaat dicht op de kaart. */
export async function approveClosure(pid: string, c: any) {
  const { id: _i, ...cur } = ((await getDoc('parkings/' + pid)) || {}) as any;
  await setDoc('parkings/' + pid, {
    ...cur,
    closed: true,
    closedReason: [c.reason, c.note].filter(Boolean).join(' – '),
    closedAt: c.at || Date.now(),
    closedBy: c.by || '',
  });
  // Bijwerken, niet upserten: de melding is van iemand anders (zie docs_update-policy).
  await updateDoc('closures/' + pid, { approved: true });
}

export async function rejectClosure(pid: string) {
  await deleteDoc('closures/' + pid);
}

/** Openstaande actiepunten; ook gebruikt voor het getal in Account. */
export function useModQueue() {
  const { docs: subs, loading: l1 } = useCollection<Submission>('submissions');
  const { docs: reports, loading: l2 } = useCollection<Report>('reports', { orderBy: 'createdAt', dir: 'asc' });
  const { docs: closures, loading: l3 } = useCollection<any>('closures');
  const pending = subs.filter((s) => s.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
  const perm = closures.filter((c) => c && c.type === 'perm' && !c.approved && c.state !== 'open');
  return { pending, reports, perm, count: pending.length + reports.length + perm.length, loading: l1 || l2 || l3 };
}


/* ---------- parkings: insturen, direct opslaan (moderator), sluitingen ---------- */
export type ParkingForm = {
  name: string;
  address: string;
  city: string;
  country: string;
  price: string;
  spots: number;
  maxh: string;
  note: string;
  hours: string;
  phone: string;
  svc: string[];
};

/** Moderator: wijziging of nieuwe parking direct live zetten. */
export async function saveParkingDoc(id: string, patch: object) {
  const { id: _i, ...cur } = ((await getDoc('parkings/' + id)) || {}) as any;
  await setDoc('parkings/' + id, { ...cur, ...patch });
}

export async function saveClosure(pid: string, data: object) {
  await setDoc('closures/' + pid, data);
}

/** Iemand meldt dat de plek weer open is (iedereen mag een melding bijwerken). */
export async function reopenClosure(me: string, pid: string) {
  await updateDoc('closures/' + pid, { state: 'open', openedBy: me, openedAt: Date.now() });
}
