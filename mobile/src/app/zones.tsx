// Milieuzones als lijst: per stad of jouw bus erin mag. Tik op een zone om hem op de kaart te zien.
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/ui';
import { euroLabel, useBus } from '../lib/bus';
import { loadZones, S100_FINE, useNdw, zoneEnds, zoneFuture, zoneOk, type Zone } from '../lib/ndw';
import { C, R, T } from '../lib/theme';

const d = (s?: string) => (s ? new Date(s).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export default function Zones() {
  const { bus } = useBus();
  const zones = useNdw(true, loadZones);
  const list = (zones.data || []).slice().sort((a, b) => a.town.localeCompare(b.town, 'nl') || Number(zoneFuture(a)) - Number(zoneFuture(b)));
  const show = (z: Zone) => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate({ pathname: '/kaart', params: { zone: z.id } });
  };
  const heavy = !(bus && bus.t > 0 && bus.t <= 7.5);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 24 }}>
      <View style={{ gap: 8 }}>
        <Text style={T.small}>
          {bus?.euro != null ? `Voor jouw bus: ${euroLabel(bus.euro)}` : 'Vul je euroklasse in bij Mijn bus, dan zie je per zone of je erin mag'}
        </Text>
        {bus?.euro == null && (
          <Pressable onPress={() => router.push('/bus')} style={({ pressed }) => [st.busBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            <Icon name="bus" size={16} color={C.white} />
            <Text style={[T.smallM, { color: C.white }]}>Mijn bus invullen</Text>
          </Pressable>
        )}
      </View>

      <View style={st.group}>
        {!zones.data ? (
          <View style={[st.row, { justifyContent: 'center' }]}>
            {zones.err ? <Text style={T.small}>Laden lukte niet</Text> : <ActivityIndicator color={C.muted} />}
          </View>
        ) : (
          list.map((z, i) => {
            const ok = zoneOk(z, bus);
            const fut = zoneFuture(z);
            const ends = zoneEnds(z);
            return (
              <Pressable key={z.id} onPress={() => show(z)} style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
                <View style={[st.dot, { backgroundColor: ok === false ? C.danger : ok ? C.ok : C.muted }]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.bodyM}>{z.town}</Text>
                  <Text style={T.meta} numberOfLines={2}>
                    {[`Diesel vanaf Euro ${z.min}`, fut ? 'vanaf ' + d(z.from) : '', ends ? 't/m ' + d(ends) : ''].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text style={[T.smallM, { color: ok === false ? C.danger : ok ? C.ok : C.ink2 }]}>{ok === false ? 'Niet in' : ok ? 'Mag in' : ''}</Text>
                <Icon name="chevron-forward" size={16} />
              </Pressable>
            );
          })
        )}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={T.label}>Andere regels voor bussen</Text>
        <View style={st.group}>
          <Pressable
            onPress={() => {
              if (router.canDismiss()) router.dismissAll();
              router.navigate({ pathname: '/kaart', params: { zone: 's100' } });
            }}
            style={({ pressed }) => [st.row, pressed && { backgroundColor: C.raised }]}
            accessibilityRole="button"
          >
            <View style={[st.dot, { backgroundColor: heavy ? C.danger : C.ok }]} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={T.bodyM}>Amsterdam, binnen de S100</Text>
              <Text style={T.meta}>Geen bussen boven 7,5 ton · boete {S100_FINE}</Text>
            </View>
            <Icon name="chevron-forward" size={16} />
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  group: { backgroundColor: C.card, borderRadius: R.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  dot: { width: 10, height: 10, borderRadius: 5 },
  busBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: R.control, backgroundColor: C.accent },
});
