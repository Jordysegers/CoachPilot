// Alle bedrijven: eerst die met collega's op Coachpilot, daarna de rest van de lijst.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { CompanyLogo } from '../components/Company';
import { Empty, Field, Icon } from '../components/ui';
import { matches, useCompanies } from '../lib/companies';
import { plural } from '../lib/domain';
import { C, T } from '../lib/theme';

export default function Companies() {
  const { names, get, membersOf } = useCompanies();
  const [q, setQ] = useState('');
  const list = useMemo(
    () =>
      names
        .filter((n) => !q.trim() || matches(n + ' ' + (get(n)?.city || ''), q.trim()))
        .map((n) => ({ n, count: membersOf(n).length }))
        .sort((a, b) => b.count - a.count || a.n.localeCompare(b.n, 'nl')),
    [names, q, get, membersOf],
  );

  return (
    <FlatList
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      data={list}
      keyExtractor={(x) => x.n}
      ListHeaderComponent={
        <View style={{ marginBottom: 12 }}>
          <Field value={q} onChangeText={setQ} placeholder={`Zoek bedrijf of plaats (${names.length})`} clearButtonMode="while-editing" autoCorrect={false} />
        </View>
      }
      renderItem={({ item, index }) => {
        const co = get(item.n);
        return (
          <Pressable
            onPress={() => router.push({ pathname: '/company/[name]', params: { name: item.n } })}
            style={({ pressed }) => [st.row, index > 0 && st.sep, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <CompanyLogo name={item.n} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={T.bodyM} numberOfLines={1}>{item.n}</Text>
              <Text style={T.meta} numberOfLines={1}>
                {[co?.city, item.count ? plural(item.count, 'collega', 'collega’s') : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Icon name="chevron-forward" size={16} />
          </Pressable>
        );
      }}
      ListEmptyComponent={<Empty icon="business-outline" text="Geen bedrijf gevonden" />}
    />
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, backgroundColor: C.bg },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
