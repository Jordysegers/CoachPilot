// Wat er in je Home-feed komt. Je kiest zelf meerdere onderdelen; onthouden op dit toestel.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { IconName } from '../components/ui';

export type FeedKind = 'photo' | 'post' | 'news' | 'closure' | 'review';
export const FEED_KINDS: { k: FeedKind; t: string; d: string; ic: IconName }[] = [
  { k: 'photo', t: "Foto's", d: 'Foto’s van je vrienden', ic: 'images-outline' },
  { k: 'post', t: 'Vragen', d: 'Vragen en antwoorden van collega’s', ic: 'chatbubbles-outline' },
  { k: 'news', t: 'Nieuws', d: 'Nieuws voor touringcarchauffeurs', ic: 'newspaper-outline' },
  { k: 'closure', t: 'Sluitingen', d: 'Parkings die dicht zijn of tijdelijk gesloten', ic: 'alert-circle-outline' },
  { k: 'review', t: 'Ervaringen', d: 'Beoordelingen van parkings', ic: 'star-outline' },
];

/** kinds: aangezette onderdelen. hiddenCats: vraagcategorieën die je niet wilt zien. */
export type FeedPrefs = { kinds: FeedKind[]; hiddenCats: string[] };
const KEY = 'cp-feed';
const DEFAULT: FeedPrefs = { kinds: ['photo', 'post', 'news', 'closure', 'review'], hiddenCats: [] };

let value: FeedPrefs = DEFAULT;
const subs = new Set<(v: FeedPrefs) => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (!v) return;
    const p = JSON.parse(v);
    let kinds: FeedKind[] = Array.isArray(p.kinds) ? p.kinds : DEFAULT.kinds;
    // Foto's kwamen later: bij eerder bewaarde keuzes staan ze standaard aan.
    if (!p.v2 && !kinds.includes('photo')) kinds = ['photo', ...kinds];
    value = { kinds, hiddenCats: Array.isArray(p.hiddenCats) ? p.hiddenCats : [] };
    subs.forEach((f) => f(value));
  })
  .catch(() => {});

export function setFeedPrefs(patch: Partial<FeedPrefs>) {
  value = { ...value, ...patch };
  subs.forEach((f) => f(value));
  AsyncStorage.setItem(KEY, JSON.stringify({ ...value, v2: true })).catch(() => {});
}

export function toggleKind(k: FeedKind) {
  const on = value.kinds.includes(k);
  // Altijd minstens één onderdeel aan, anders is de feed leeg.
  if (on && value.kinds.length === 1) return;
  setFeedPrefs({ kinds: on ? value.kinds.filter((x) => x !== k) : [...value.kinds, k] });
}

export function toggleCat(id: string) {
  const off = value.hiddenCats.includes(id);
  setFeedPrefs({ hiddenCats: off ? value.hiddenCats.filter((x) => x !== id) : [...value.hiddenCats, id] });
}

export function useFeedPrefs() {
  const [v, setV] = useState(value);
  useEffect(() => {
    subs.add(setV);
    setV(value);
    return () => void subs.delete(setV);
  }, []);
  return v;
}
