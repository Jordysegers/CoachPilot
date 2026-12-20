// Mijn bussen: chauffeurs rijden vaak meerdere bussen per week. Tik de bus aan die je nu rijdt;
// kaart, route en milieuzones rekenen meteen met die bus.
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Icon } from '../components/ui';
import { busLine, busName, euroLabel, plateFmt, setActiveBus, useBuses, type Bus } from '../lib/bus';
import { loadZones, useNdw, zoneFuture, zoneOk } from '../lib/ndw';
import { C, F, T } from '../lib/theme';

export default function BusList() {
  const { list, active, ready } = useBuses();
  const z = useNdw(list.some((b) => b.euro != null), loadZones);
  const zones = z.data ? z.data.filter((x) => !zoneFuture(x)) : null;

  if (ready && !list.length) {
    return (
      <View style={st.empty}>
        <View style={st.emptyIcon}>
          <Icon name="bus" size={34} color={C.accent} />
        </View>
        <Text style={[T.h2, { textAlign: 'center' }]}>Nog geen bus</Text>
        <Text style={[T.small, { textAlign: 'center' }]}>Vul je kenteken in. Dan rekent de route met je hoogte en gewicht en zie je in welke milieuzones je mag.</Text>
        <Button title="Bus toevoegen" icon="add" onPress={() => router.push('/bus-edit')} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 48 }}>
      <Text style={T.small}>Rij je vandaag een andere bus? Tik hem aan. De kaart, de route en de milieuzones rekenen dan meteen met die bus.</Text>
      <View style={st.group}>
        {list.map((b, i) => (
          <Row key={b.id} b={b} on={b.id === active} last={i === list.length - 1} blocked={zones && b.euro != null ? zones.filter((x) => zoneOk(x, b) === false).length : null} />
        ))}
      </View>
      <Button kind="soft" title="Bus toevoegen" icon="add" onPress={() => router.push('/bus-edit')} />
      <Text style={[T.meta, { textAlign: 'center' }]}>Alleen op dit toestel bewaard.</Text>
    </ScrollView>
  );
}

function Row({ b, on, last, blocked }: { b: Bus; on: boolean; last: boolean; blocked: number | null }) {
  const name = busName(b);
  const plate = b.plate ? plateFmt(b.plate) : '';
  return (
    <View style={[st.row, !last && st.rowLine]}>
      <Pressable
        onPress={() => {
          setActiveBus(b.id!);
          if (router.canGoBack()) router.back();
        }}
        style={({ pressed }) => [st.main, pressed && { opacity: 0.6 }]}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${name}${on ? ', rijd je nu' : ''}`}
      >
        <View style={[st.radio, on && st.radioOn]}>{on && <Icon name="checkmark" size={14} color={C.white} />}</View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[T.h3, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
            {!!plate && plate !== name && (
              <View style={st.plate}>
                <Text style={st.plateTxt}>{plate}</Text>
              </View>
            )}
          </View>
          <Text style={T.meta} numberOfLines={1}>{busLine(b)} · {euroLabel(b.euro)}</Text>
          {blocked != null && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[st.dot, { backgroundColor: blocked ? C.danger : C.ok }]} />
              <Text style={[T.meta, { color: C.ink2 }]}>{blocked ? `${blocked} ${blocked === 1 ? 'milieuzone' : 'milieuzones'} niet in` : 'Mag in alle milieuzones'}</Text>
            </View>
          )}
        </View>
      </Pressable>
      <Pressable onPress={() => router.push({ pathname: '/bus-edit', params: { id: b.id! } })} hitSlop={8} style={({ pressed }) => [st.edit, pressed && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={`${name} wijzigen`}>
        <Text style={st.editTxt}>Wijzig</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  empty: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  group: { backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 8 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: C.accent, borderColor: C.accent },
  plate: { backgroundColor: '#F5C400', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, borderWidth: 1, borderColor: '#101828' },
  plateTxt: { ...F.sb, fontSize: 12, color: '#101828', letterSpacing: 0.5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  edit: { paddingVertical: 8, paddingLeft: 8 },
  editTxt: { ...F.m, fontSize: 15, color: C.accentText },
});
