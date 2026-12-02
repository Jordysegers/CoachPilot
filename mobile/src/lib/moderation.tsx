// Melden en blokkeren (vereist door Apple voor door gebruikers geplaatste inhoud).
// Meldingen gaan naar dezelfde collectie "reports" als in de web-app, zodat moderators ze zien.
// Geblokkeerde gebruikers worden lokaal op dit toestel verborgen.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { useAuth } from './auth';
import { addDoc } from './db';

const KEY = 'cp-blocked';
const REASONS = ['Spam', 'Ongepast', 'Dubbele vraag', 'Onjuiste info'];

type Ctx = { blocked: Set<string>; block: (id: string) => void; unblock: (id: string) => void };
const BlockCtx = createContext<Ctx>({ blocked: new Set(), block: () => {}, unblock: () => {} });

export function BlockProvider({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => v && setBlocked(new Set(JSON.parse(v))))
      .catch(() => {});
  }, []);
  const save = (s: Set<string>) => {
    setBlocked(s);
    AsyncStorage.setItem(KEY, JSON.stringify([...s])).catch(() => {});
  };
  return (
    <BlockCtx.Provider
      value={{
        blocked,
        block: (id) => save(new Set([...blocked, id])),
        unblock: (id) => save(new Set([...blocked].filter((x) => x !== id))),
      }}
    >
      {children}
    </BlockCtx.Provider>
  );
}

export const useBlocks = () => useContext(BlockCtx);

function sheet(title: string, options: string[], destructive: number[], cb: (i: number) => void) {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options, 'Annuleer'], cancelButtonIndex: options.length, destructiveButtonIndex: destructive },
      (i) => i < options.length && cb(i),
    );
  } else {
    Alert.alert(title, undefined, [...options.map((o, i) => ({ text: o, onPress: () => cb(i) })), { text: 'Annuleer', style: 'cancel' }]);
  }
}

export type ReportTarget = {
  author: string;
  excerpt: string;
  postId?: string | null;
  postTitle?: string;
  replyId?: string | null;
  hangout?: boolean;
  newsId?: string;
  reviewId?: string;
};

/** Menu "…" bij een bericht: melden, gebruiker blokkeren, of (eigen/moderator) verwijderen. */
export function useContentMenu() {
  const { uid, nameOf } = useAuth();
  const { block } = useBlocks();

  return (target: ReportTarget, onDelete?: () => void) => {
    if (!uid) return router.push('/login');
    const mine = target.author === uid;
    const opts: { label: string; run: () => void; destructive?: boolean }[] = [];
    if (!mine) {
      opts.push({
        label: 'Melden',
        run: () =>
          sheet('Waarom meld je dit?', REASONS, [], async (i) => {
            try {
              await addDoc('reports', {
                postId: target.postId ?? null,
                postTitle: target.postTitle ?? (target.hangout ? 'Hangout' : ''),
                replyId: target.replyId ?? null,
                newsId: target.newsId ?? null,
                reviewId: target.reviewId ?? null,
                hangout: !!target.hangout,
                reason: REASONS[i],
                by: uid,
                author: target.author,
                excerpt: target.excerpt.slice(0, 140),
                createdAt: Date.now(),
              });
              Alert.alert('Bedankt', 'Een moderator kijkt ernaar.');
            } catch {
              Alert.alert('Melden lukte niet', 'Probeer het later opnieuw.');
            }
          }),
      });
      opts.push({
        label: `${nameOf(target.author)} blokkeren`,
        destructive: true,
        run: () =>
          Alert.alert(`${nameOf(target.author)} blokkeren?`, 'Je ziet geen berichten meer van deze persoon. Ongedaan maken kan via Account.', [
            { text: 'Annuleer', style: 'cancel' },
            { text: 'Blokkeer', style: 'destructive', onPress: () => block(target.author) },
          ]),
      });
    }
    if (onDelete) opts.push({ label: 'Verwijderen', destructive: true, run: onDelete });
    if (!opts.length) return;
    sheet(
      '',
      opts.map((o) => o.label),
      opts.map((o, i) => (o.destructive ? i : -1)).filter((i) => i >= 0),
      (i) => opts[i].run(),
    );
  };
}
