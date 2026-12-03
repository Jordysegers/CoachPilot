// Advertenties beheren (beheerders): instellingen en de lijst met advertenties.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Card, Chip, Empty, Icon } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDoc } from '../../lib/db';
import { useSettings } from '../../lib/settings';
import { C, R, T } from '../../lib/theme';

export const AD_SLOTS: [string, string][] = [
  ['parking', 'Parkeerplek (kaart)'],
  ['community', 'Community'],
  ['categorie', 'Categoriepagina'],
  ['nieuws', 'Nieuws'],
];

export default function ModAds() {
  const { isMod } = useAuth();
  const { ads, adSettings } = useSettings();
  if (!isMod) return null;
  const save = (p: object) => setDoc('settings/ads', { ...adSettings, ...p }).catch(() => Alert.alert('Opslaan lukte niet'));
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const list = [...ads].sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (+(b.prio || 0)) - (+(a.prio || 0)) || (b.createdAt || 0) - (a.createdAt || 0));

  return (
    <ScrollView keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      <Text style={T.small}>Pro-gebruikers zien geen advertenties. Als beheerder zie je ze wel, met een knop om ze te beheren.</Text>
      <Button small title="Nieuwe advertentie" icon="add" onPress={() => router.push('/mod/ad')} style={{ alignSelf: 'flex-start' }} />
      <Card style={{ gap: 12 }}>
        <Text style={T.bodyM}>Als er meerdere advertenties op één plek passen</Text>
        <View style={st.wrap}>
          <Chip label="Rouleren" on={adSettings.mode === 'rotate'} onPress={() => save({ mode: 'rotate' })} />
          <Chip label="Hoogste prioriteit" on={adSettings.mode === 'prio'} onPress={() => save({ mode: 'prio' })} />
        </View>
        <Text style={T.meta}>{adSettings.mode === 'rotate' ? 'Alle actieve advertenties wisselen elkaar af.' : 'Alleen de advertenties met de hoogste prioriteit worden getoond.'}</Text>
        <View style={st.row}>
          <Text style={[T.body, { flex: 1 }]}>Lege plek tonen als er geen advertentie is</Text>
          <Switch value={!!adSettings.placeholder} onValueChange={(v) => save({ placeholder: v })} trackColor={{ true: C.accent }} />
        </View>
        <Text style={T.meta}>In de app ziet alleen een beheerder die lege plek.</Text>
        <Text style={T.bodyM}>Hoe vaak in lijsten</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {[3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => (
            <Chip key={n} label={`Elke ${n}`} on={every === n} onPress={() => save({ every: n })} />
          ))}
        </ScrollView>
      </Card>

      <Text style={T.h3}>{ads.length === 1 ? '1 advertentie' : `${ads.length} advertenties`}</Text>
      {!ads.length && <Empty icon="megaphone-outline" text="Nog geen advertenties. Voeg er een toe met een afbeelding." />}
      {list.map((a) => {
        const where = !a.slots?.length ? 'Overal' : a.slots.map((k) => AD_SLOTS.find((x) => x[0] === k)?.[1] || k).join(', ');
        return (
          <Pressable key={a.id} onPress={() => router.push({ pathname: '/mod/ad', params: { id: a.id } })} style={({ pressed }) => [st.ad, !a.active && { opacity: 0.55 }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            {a.kind === 'code' || !a.image ? (
              <View style={[st.thumb, { alignItems: 'center', justifyContent: 'center' }]}>
                <Icon name="code-slash-outline" />
              </View>
            ) : (
              <Image source={{ uri: a.image }} style={st.thumb} contentFit="cover" />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={T.bodyM} numberOfLines={1}>{a.title || 'Advertentie'}</Text>
              <Text style={T.meta} numberOfLines={2}>
                {[a.active ? 'Aan' : 'Uit', a.kind === 'code' ? 'Code, alleen op de website' : 'Afbeelding', where, 'prio ' + (a.prio || 1)].join(' · ')}
              </Text>
            </View>
            <Icon name="chevron-forward" size={16} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ad: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.card, padding: 12 },
  thumb: { width: 72, height: 40, borderRadius: R.tag, backgroundColor: C.raised },
});
