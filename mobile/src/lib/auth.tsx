// Inloggen, registreren en het eigen profiel – zelfde flow als liveLogin() in de web-app.
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getDoc, setDoc, useCollection } from './db';
import { cleanU, ROLES, UNAME_RE, type Profile } from './domain';
import { supabase } from './supabase';

type Ctx = {
  ready: boolean;
  session: Session | null;
  uid: string | null;
  me: Profile | null;
  isMod: boolean;
  isBanned: boolean;
  /** Rollen van anderen: beheerders, geblokkeerden, redacteuren, Pro. */
  isModId: (id?: string | null) => boolean;
  isBannedId: (id?: string | null) => boolean;
  isEditorId: (id?: string | null) => boolean;
  isProId: (id?: string | null) => boolean;
  bans: Record<string, { at?: number; by?: string; username?: string; name?: string }>;
  profiles: Record<string, Profile>;
  nameOf: (id?: string | null) => string;
  signIn: (email: string, pw: string) => Promise<string | null>;
  signUp: (f: { email: string; pw: string; name: string; username: string; role: string; company: string }) => Promise<string | null | 'check'>;
  resetPassword: (email: string) => Promise<string | null>;
  saveProfile: (p: Partial<Profile>) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export function authErrNL(e: { message?: string } | null) {
  const m = String(e?.message || '');
  if (/invalid login/i.test(m)) return 'E-mailadres of wachtwoord klopt niet.';
  if (/email not confirmed/i.test(m)) return 'Bevestig eerst je e-mailadres via de link in je mail.';
  if (/already registered/i.test(m)) return 'Er is al een account met dit e-mailadres. Log in.';
  if (/password/i.test(m) && /6/.test(m)) return 'Kies een wachtwoord van minimaal 6 tekens.';
  if (/rate limit|too many/i.test(m)) return 'Te veel pogingen. Probeer het over een paar minuten opnieuw.';
  if (/network|fetch/i.test(m)) return 'Geen verbinding. Controleer je internet.';
  return m || 'Er ging iets mis.';
}

export function unameError(u: string, taken: Record<string, string>, myId: string | null) {
  if (!u) return 'Kies een gebruikersnaam.';
  if (!UNAME_RE.test(u)) return 'Gebruikersnaam: 3–20 tekens, alleen kleine letters, cijfers en _.';
  if (taken[u] && taken[u] !== myId) return 'Deze gebruikersnaam is al bezet.';
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [mods, setMods] = useState<Set<string>>(new Set());
  const uid = session?.user.id ?? null;

  const { docs: profileDocs, refetch: refetchProfiles } = useCollection<Profile>('profiles');
  const { docs: banDocs } = useCollection('bans');
  const { docs: editorDocs } = useCollection('editors');
  const { docs: proDocs } = useCollection<{ until?: number }>('pro');
  const { docs: unameDocs } = useCollection<{ accountId: string }>('usernames');

  const profiles = useMemo(() => {
    const m: Record<string, Profile> = {};
    profileDocs.forEach(({ id, ...p }) => (m[id] = p));
    return m;
  }, [profileDocs]);
  const taken = useMemo(() => {
    const m: Record<string, string> = {};
    unameDocs.forEach((d) => (m[d.id] = d.accountId));
    return m;
  }, [unameDocs]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => setSession(s));
    supabase
      .from('moderators')
      .select('user_id')
      .then(({ data: rows }) => setMods(new Set((rows || []).map((r: any) => r.user_id))));
    return () => data.subscription.unsubscribe();
  }, []);

  // Eerste login: profiel aanmaken uit de gegevens van de registratie.
  useEffect(() => {
    if (!session) return;
    const user = session.user;
    (async () => {
      const existing = await getDoc<Profile>('profiles/' + user.id).catch(() => null);
      if (existing) return;
      const m = (user.user_metadata || {}) as Record<string, string>;
      const p: Profile = {
        name: m.name || String(user.email || '').split('@')[0],
        username: '',
        role: m.role || ROLES[0],
        company: m.company || '',
        base: '',
        since: '',
        bio: '',
        joinedAt: Date.now(),
        accountId: user.id,
      };
      const u = cleanU(m.username);
      if (u && UNAME_RE.test(u)) {
        try {
          await setDoc('usernames/' + u, { accountId: user.id, at: Date.now() });
          p.username = u;
        } catch {}
      }
      await setDoc('profiles/' + user.id, p).catch(() => {});
      refetchProfiles();
    })();
  }, [session, refetchProfiles]);

  const value: Ctx = {
    ready,
    session,
    uid,
    me: uid ? profiles[uid] || null : null,
    isMod: !!uid && mods.has(uid),
    isBanned: !!uid && banDocs.some((b) => b.id === uid),
    isModId: (id) => !!id && mods.has(id),
    isBannedId: (id) => !!id && banDocs.some((b) => b.id === id),
    isEditorId: (id) => !!id && (mods.has(id) || editorDocs.some((d) => d.id === id)),
    isProId: (id) => !!id && (mods.has(id) || proDocs.some((d) => d.id === id && (!d.until || d.until > Date.now()))),
    bans: Object.fromEntries(banDocs.map(({ id, ...b }) => [id, b])),
    profiles,
    nameOf: (id) => (id && profiles[id]?.name) || 'Chauffeur',

    async signIn(email, pw) {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw });
      return error ? authErrNL(error) : null;
    },

    async signUp({ email, pw, name, username, role, company }) {
      const u = cleanU(username);
      if (!name.trim()) return 'Vul je naam in.';
      const ue = unameError(u, taken, null);
      if (ue) return ue;
      if (pw.length < 6) return 'Kies een wachtwoord van minimaal 6 tekens.';
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password: pw,
        options: { data: { name: name.trim(), username: u, role, company: company.trim() } },
      });
      if (error) return authErrNL(error);
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length)
        return 'Er is al een account met dit e-mailadres. Log in.';
      if (!data.session) return 'check';
      return null;
    },

    async resetPassword(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: 'https://coachpilot-steel.vercel.app/',
      });
      return error ? authErrNL(error) : null;
    },

    async saveProfile(patch) {
      if (!uid) return;
      const cur = profiles[uid] || ({ name: '' } as Profile);
      const next: Profile = { ...cur, ...patch, accountId: uid };
      const oldU = cur.username || '';
      const newU = cleanU(next.username);
      if (newU !== oldU) {
        const ue = unameError(newU, taken, uid);
        if (ue) throw new Error(ue);
        await setDoc('usernames/' + newU, { accountId: uid, at: Date.now() });
        next.username = newU;
      }
      await setDoc('profiles/' + uid, next);
    },

    async signOut() {
      await supabase.auth.signOut();
    },
  };

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const v = useContext(AuthCtx);
  if (!v) throw new Error('useAuth buiten AuthProvider');
  return v;
}
