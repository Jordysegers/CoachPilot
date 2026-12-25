import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
// Zelfde opslagmodel als de web-app: één tabel `docs` met (path, coll, id, data).
// Paden zoals "posts/abc" of "posts/abc/replies/xyz".
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';

const T = 'docs';

export type WithId<D> = D & { id: string };

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const split = (path: string): [string, string] => {
  const i = path.lastIndexOf('/');
  return [path.slice(0, i), path.slice(i + 1)];
};

export class DbError extends Error {
  code: string;
  constructor(message: string, code = 'db_error') {
    super(message);
    this.code = code;
  }
}
const err = (e: any) => new DbError((e && e.message) || 'Databasefout', (e && e.code) || 'db_error');

/* ---- luisteraars: na een eigen schrijfactie direct opnieuw ophalen ---- */
const watchers = new Map<string, Set<() => void>>();
const fire = (coll: string) => watchers.get(coll)?.forEach((f) => f());

export async function getDoc<D = any>(path: string): Promise<WithId<D> | null> {
  const [, id] = split(path);
  const { data, error } = await supabase.from(T).select('id,data').eq('path', path).maybeSingle();
  if (error) throw err(error);
  return data ? ({ id, ...(data.data as D) } as WithId<D>) : null;
}

/** Welke van deze ids bestaan nog (en zijn niet verwijderd) in een collectie? */
export async function liveIds(coll: string, ids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from(T).select('id,data->deleted').eq('coll', coll).in('id', ids.slice(i, i + 100));
    if (error) throw err(error);
    for (const r of data as any[]) if (!r.deleted) out.add(r.id);
  }
  return out;
}

export async function setDoc(path: string, data: object) {
  const [coll, id] = split(path);
  const { error } = await supabase
    .from(T)
    .upsert({ path, coll, id, data, updated_at: new Date().toISOString() });
  if (error) throw err(error);
  fire(coll);
}

export async function updateDoc(path: string, patch: object) {
  const [coll] = split(path);
  const { data: cur, error: e1 } = await supabase.from(T).select('data').eq('path', path).maybeSingle();
  if (e1) throw err(e1);
  if (!cur) throw new DbError('Niet gevonden', 'not_found');
  const { error } = await supabase
    .from(T)
    .update({ data: { ...(cur.data as object), ...patch }, updated_at: new Date().toISOString() })
    .eq('path', path);
  if (error) throw err(error);
  fire(coll);
}

export async function deleteDoc(path: string) {
  const [coll] = split(path);
  const { data, error } = await supabase.from(T).delete().eq('path', path).select('path');
  if (error) throw err(error);
  if (!data || !data.length) throw new DbError('Je hebt geen rechten om dit te verwijderen', 'permission-denied');
  fire(coll);
}

/* ---- direct tonen: een nieuw document staat meteen in de lijst, nog voor de database antwoordt ---- */
const injectors = new Map<string, Set<(d: any) => void>>();

export async function addDoc(coll: string, data: object): Promise<string> {
  const id = newId();
  injectors.get(coll)?.forEach((f) => f({ id, ...data }));
  try {
    // Gewone insert (geen upsert): bij een upsert moet je de rij ook mogen lezen, en een melding
    // voor een ander of een rapport mag je niet lezen. Dan weigerde de database hem stil.
    const { error } = await supabase.from(T).insert({ path: coll + '/' + id, coll, id, data, updated_at: new Date().toISOString() });
    if (error) throw err(error);
    fire(coll);
  } catch (e) {
    fire(coll); // haalt de lijst opnieuw op, zodat het mislukte bericht weer verdwijnt
    throw e;
  }
  return id;
}

export type Query = {
  orderBy?: string;
  dir?: 'asc' | 'desc';
  limit?: number;
  where?: [string, string | number | boolean][];
};

export async function getCollection<D = any>(coll: string, q: Query = {}): Promise<WithId<D>[]> {
  let r = supabase.from(T).select('id,data').eq('coll', coll);
  for (const [f, v] of q.where || []) r = r.eq('data->>' + f, String(v));
  if (q.orderBy) r = r.order('data->' + q.orderBy, { ascending: q.dir !== 'desc', nullsFirst: false });
  const { data, error } = await r.limit(q.limit ?? 1000);
  if (error) throw err(error);
  return (data || []).map((x: any) => ({ id: x.id, ...(x.data as D) }));
}

/**
 * Live collectie: haalt op, luistert naar Supabase realtime voor deze collectie,
 * en haalt opnieuw op als de app weer op de voorgrond komt.
 */
export function useCollection<D = any>(coll: string | null, q: Query = {}) {
  const [docs, setDocs] = useState<WithId<D>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refetch = useCallback(async () => {
    if (!coll) return;
    try {
      const rows = await getCollection<D>(coll, JSON.parse(key));
      setDocs(rows);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Laden lukte niet');
    } finally {
      setLoading(false);
    }
  }, [coll, key]);

  useEffect(() => {
    if (!coll) {
      setDocs([]);
      setLoading(false);
      return;
    }
    let alive = true;
    const run = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => alive && refetch(), 120);
    };
    if (!watchers.has(coll)) watchers.set(coll, new Set());
    watchers.get(coll)!.add(run);
    const qq: Query = JSON.parse(key);
    const inject = (d: any) => {
      if (qq.where?.length) return;
      setDocs((prev) => {
        if (prev.some((x) => x.id === d.id)) return prev;
        const l = [d, ...prev];
        if (qq.orderBy) {
          const f = qq.orderBy;
          l.sort((a: any, b: any) => (qq.dir === 'desc' ? (b[f] ?? 0) - (a[f] ?? 0) : (a[f] ?? 0) - (b[f] ?? 0)));
        }
        return l;
      });
    };
    if (!injectors.has(coll)) injectors.set(coll, new Set());
    injectors.get(coll)!.add(inject);
    run();

    const chan = supabase
      .channel('docs-' + coll + '-' + newId())
      .on('postgres_changes', { event: '*', schema: 'public', table: T, filter: `coll=eq.${coll}` }, run)
      .subscribe();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    const poll = setInterval(run, 30000);

    return () => {
      alive = false;
      watchers.get(coll)?.delete(run);
      injectors.get(coll)?.delete(inject);
      supabase.removeChannel(chan);
      sub.remove();
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [coll, refetch, key]);

  return { docs, loading, error, refetch };
}

/** Eén live document. */
export function useDoc<D = any>(path: string | null) {
  const coll = path ? split(path)[0] : null;
  const id = path ? split(path)[1] : null;
  const { docs, loading, error, refetch } = useCollection<D>(coll);
  return { doc: docs.find((d) => d.id === id) || null, loading, error, refetch };
}

/** Foto uploaden naar Supabase Storage (bucket "uploads", map = eigen user-id). */
/** Verkleint een foto voor upload: sneller versturen en sneller laden. */
async function shrink(uri: string, max: number): Promise<string | null> {
  try {
    const ctx = ImageManipulator.manipulate(uri);
    const probe = await ctx.renderAsync();
    const { width, height } = probe;
    if (Math.max(width, height) > max) ctx.resize(width >= height ? { width: max } : { height: max });
    const img = await ctx.renderAsync();
    const r = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    return r.uri;
  } catch {
    return null;
  }
}

export async function uploadImage(uri: string, mime = 'image/jpeg', max = 1600): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) throw new DbError('Niet ingelogd', 'not_granted');
  const small = await shrink(uri, max);
  if (small) {
    uri = small;
    mime = 'image/jpeg';
  }
  const ext = (mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const path = `${uid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from('uploads').upload(path, body, { contentType: mime, upsert: false });
  if (error) throw new DbError(error.message, 'upload_failed');
  return supabase.storage.from('uploads').getPublicUrl(path).data.publicUrl;
}

/**
 * Zoeken in de database: titels en teksten van vragen, antwoorden en nieuws.
 * Elk woord moet voorkomen (in titel of tekst). Geeft ruwe documenten met hun pad terug.
 */
export async function searchDocs(q: string): Promise<{ path: string; coll: string; id: string; data: any }[]> {
  const words = q
    .toLowerCase()
    .replace(/[%_,().*"\\]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 5);
  if (!words.length) return [];
  const fields = ['title', 'body', 'text'];
  const build = (r: any) => {
    for (const w of words) r = r.or(fields.map((f) => `data->>${f}.ilike.*${w}*`).join(','));
    return r;
  };
  const [a, b] = await Promise.all([
    build(supabase.from(T).select('path,coll,id,data').in('coll', ['posts', 'news'])).limit(60),
    build(supabase.from(T).select('path,coll,id,data').like('coll', 'posts/%/replies')).limit(60),
  ]);
  if (a.error) throw err(a.error);
  return [...(a.data || []), ...(b.data || [])];
}
