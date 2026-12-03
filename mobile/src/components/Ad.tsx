// Advertentieplek (afbeelding met link). Pro-gebruikers zien niets; beheerders zien een beheerknop.
// Code-advertenties (Google AdSense) werken alleen op de website, niet in de app.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useSettings, type Ad } from '../lib/settings';
import { C, R, T } from '../lib/theme';
import { Icon } from './ui';

const picked: Record<string, { id: string; at: number }> = {};

export function AdSlot({ slot, idx = 0 }: { slot: 'parking' | 'community' | 'categorie' | 'nieuws'; idx?: number }) {
  const { uid, isMod, isProId } = useAuth();
  const { ads, adSettings } = useSettings();
  const key = slot + '#' + idx;
  const ad = useMemo(() => {
    let list = ads.filter((a) => a.active && a.kind !== 'code' && a.image && /^https?:/.test(a.image) && (!a.slots?.length || a.slots.includes(slot)));
    if (!list.length) return null;
    if (adSettings.mode === 'prio') {
      const top = Math.max(...list.map((a) => +(a.prio || 0)));
      list = list.filter((a) => +(a.prio || 0) === top);
    }
    const prev = picked[key];
    const keep = prev && Date.now() - prev.at < 120000 && list.find((a) => a.id === prev.id);
    const a: Ad = keep || list[Math.floor(Math.random() * list.length)];
    picked[key] = { id: a.id, at: Date.now() };
    return a;
  }, [ads, adSettings.mode, key, slot]);

  if (uid && isProId(uid) && !isMod) return null;
  if (!ad) {
    if (!isMod || !adSettings.placeholder) return null;
    return (
      <Pressable onPress={() => router.push('/mod/ads')} style={[st.box, st.empty]} accessibilityRole="button">
        <Text style={T.meta}>Advertentieplek · {slot}</Text>
        <Text style={[T.smallM, { color: C.accentText }]}>Advertentie plaatsen</Text>
        <Text style={T.meta}>Alleen zichtbaar voor beheerders</Text>
      </Pressable>
    );
  }
  return (
    <View style={st.box}>
      <Text style={[T.meta, st.label]}>Advertentie</Text>
      <Pressable onPress={() => ad.link && Linking.openURL(ad.link)} disabled={!ad.link} accessibilityRole={ad.link ? 'link' : undefined} accessibilityLabel={ad.title}>
        <Image source={{ uri: ad.image }} style={st.img} contentFit="cover" />
      </Pressable>
      {isMod ? (
        <Pressable onPress={() => router.push({ pathname: '/mod/ad', params: { id: ad.id } })} style={st.foot} accessibilityRole="button">
          <Icon name="settings-outline" size={14} />
          <Text style={T.meta}>Beheer deze advertentie</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => router.push('/pro')} style={st.foot} accessibilityRole="button">
          <Text style={T.meta}>Geen advertenties? Word Pro</Text>
        </Pressable>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: C.card, borderRadius: R.card, overflow: 'hidden' },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, backgroundColor: 'transparent' },
  label: { paddingHorizontal: 12, paddingVertical: 6 },
  img: { width: '100%', aspectRatio: 4, backgroundColor: C.raised },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 36 },
});
