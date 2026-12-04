// Bedrijven: de ingebouwde KNV- en OV-lijst, aangevuld met "companies"-docs uit Supabase
// (zelfde opzet als CO() in de web-app). Profielen koppelen via de bedrijfsnaam.
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import LIST from '../data/companies.json';
import { useAuth } from './auth';
import { addDoc, getCollection, setDoc, useCollection } from './db';

export type Company = {
  name: string;
  city?: string;
  logo?: string;
  website?: string;
  about?: string;
  deleted?: boolean;
  /** Opgegaan in dit bedrijf (na hernoemen of samenvoegen): profielen met de oude naam horen daar bij. */
  mergedInto?: string;
  imported?: boolean;
  source?: 'KNV' | 'OV';
  updatedBy?: string;
  updatedAt?: number;
};

export const ckey = (s?: string | null) => (s || '').trim().toLowerCase();
export const cdocId = (name: string) => ckey(name).replace(/[^a-z0-9_\-.~:@+]/g, '-').slice(0, 80) || 'bedrijf';
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const matches = (hay: string, q: string) => norm(hay).includes(norm(q));
const url = (v?: string) => (!v ? undefined : /^https?:/.test(v) ? v : 'https://' + v);

type Ctx = {
  /** Alle bekende bedrijven op sleutel, inclusief verwijderde (deleted). */
  map: Record<string, Company>;
  /** Kiesbare bedrijven, op naam gesorteerd. */
  names: string[];
  get: (name?: string | null) => Company | undefined;
  approved: (name?: string | null) => boolean;
  membersOf: (name: string) => string[];
  /** Bedrijven die beheerd worden in Supabase (docs). */
  docs: Company[];
  save: (name: string, patch: Partial<Company>) => Promise<void>;
  request: (name: string) => Promise<void>;
  loading: boolean;
};

const CoCtx = createContext<Ctx | null>(null);

export function CompaniesProvider({ children }: { children: ReactNode }) {
  const { uid, me, profiles } = useAuth();
  const { docs, loading } = useCollection<Company>('companies');
  const asked = useRef<string | null>(null);

  const value = useMemo<Ctx>(() => {
    const m: Record<string, Company> = {};
    (LIST.knv as string[][]).forEach(([name, city, logo, website]) => (m[ckey(name)] = { name, city, logo, website: url(website), source: 'KNV' }));
    (LIST.ov as string[][]).forEach(([name, city, website]) => {
      const k = ckey(name);
      if (!m[k]) m[k] = { name, city, website: url(website), source: 'OV' };
    });
    docs.forEach(({ id: _id, ...d }) => {
      if (!d?.name) return;
      const k = ckey(d.name);
      const b = m[k] || ({} as Company);
      const o: Company = { ...b, ...d };
      (['logo', 'city', 'website'] as const).forEach((f) => {
        if (!o[f] && b[f]) o[f] = b[f];
      });
      m[k] = o;
    });
    const names = Object.values(m)
      .filter((c) => !c.deleted)
      .map((c) => c.name)
      .sort((a, b) => a.localeCompare(b, 'nl'));
    // Volg samenvoegingen (maximaal een paar stappen, zodat een kringetje niet blijft hangen).
    const resolve = (n?: string | null) => {
      let k = ckey(n);
      for (let i = 0; i < 5 && m[k]?.deleted && m[k]?.mergedInto; i++) k = ckey(m[k].mergedInto);
      return k;
    };
    const members: Record<string, string[]> = {};
    Object.entries(profiles).forEach(([id, p]) => {
      const k = resolve(p.company);
      if (k) (members[k] = members[k] || []).push(id);
    });

    return {
      map: m,
      names,
      get: (n) => m[resolve(n)],
      approved: (n) => !!m[resolve(n)] && !m[resolve(n)].deleted,
      membersOf: (n) => members[resolve(n)] || [],
      docs: docs.filter((d) => d.name && !d.deleted),
      loading,
      async save(name, patch) {
        const cur = m[ckey(name)] || ({} as Company);
        const doc = { ...cur, ...patch, name: patch.name || cur.name || name, updatedBy: uid || '', updatedAt: Date.now() };
        await setDoc('companies/' + cdocId(doc.name), doc);
      },
      async request(name) {
        name = name.trim();
        if (!name || !uid || (m[ckey(name)] && !m[ckey(name)].deleted)) return;
        const open = await getCollection<{ kind: string; status: string; data?: { name?: string } }>('submissions').catch(() => []);
        if (open.some((s) => s.kind === 'company' && s.status === 'pending' && ckey(s.data?.name) === ckey(name))) return;
        await addDoc('submissions', { kind: 'company', parking: null, parkingName: name, data: { name }, note: '', photos: [], by: uid, createdAt: Date.now(), status: 'pending' });
      },
    };
  }, [docs, profiles, uid, loading]);

  // Net geregistreerd met een bedrijf dat nog niet in de lijst staat: ter beoordeling naar een moderator.
  useEffect(() => {
    const name = me?.company?.trim();
    if (!uid || !name || loading || asked.current === uid) return;
    if (!me?.joinedAt || Date.now() - me.joinedAt > 15 * 60000) return;
    asked.current = uid;
    if (!value.approved(name)) value.request(name).catch(() => {});
  }, [uid, me, loading, value]);

  return <CoCtx.Provider value={value}>{children}</CoCtx.Provider>;
}

export function useCompanies() {
  const v = useContext(CoCtx);
  if (!v) throw new Error('useCompanies buiten CompaniesProvider');
  return v;
}
