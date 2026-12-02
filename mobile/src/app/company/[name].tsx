// Bedrijfspagina: logo, wie er werkt en vanaf welke standplaats.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CompanyLogo } from '../../components/Company';
import { Avatar, Button, Card, Icon, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { hostOf, plural } from '../../lib/domain';
import { useCompanies } from '../../lib/companies';
import { C, R, T } from '../../lib/theme';

export default function CompanyPage() {
  const { name: raw } = useLocalSearchParams<{ name: string }>();
  const { get, membersOf } = useCompanies();
  const { profiles, isMod } = useAuth();
  const co = get(raw);
  const name = co?.name || raw || '';
  const members = membersOf(name).sort((a, b) => (profiles[a]?.name || '').localeCompare(profiles[b]?.name || '', 'nl'));
  const bases = [...new Set(members.map((id) => profiles[id]?.base).filter(Boolean))];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: '' }} />
      <Card style={{ gap: 16 }}>
        <CompanyLogo name={name} size={56} wide={!!co?.logo} />
        <View style={{ gap: 4 }}>
          <Text style={T.h2}>{name}</Text>
          <Text style={T.small}>
            {[co?.city, members.length ? plural(members.length, 'collega', 'collega’s') + ' op Coachpilot' : null].filter(Boolean).join(' · ') || 'Touringcarbedrijf'}
          </Text>
        </View>
        {!!co?.about && <Text style={T.body}>{co.about}</Text>}
        {!!co?.website && (
          <Pressable onPress={() => Linking.openURL(co.website!)} style={({ pressed }) => [st.link, pressed && { opacity: 0.6 }]} accessibilityRole="link">
            <Icon name="globe-outline" size={16} />
            <Text style={[T.smallM, { color: C.accentText, flex: 1 }]} numberOfLines={1}>{hostOf(co.website)}</Text>
            <Icon name="open-outline" size={16} />
          </Pressable>
        )}
        {bases.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {bases.map((b) => (
              <Tag key={b} text={b!} />
            ))}
          </View>
        )}
        {isMod && (
          <Button
            title="Bedrijf bewerken"
            kind="soft"
            icon="create-outline"
            small
            onPress={() => router.push({ pathname: '/mod/company', params: { name } })}
          />
        )}
      </Card>

      <Text style={[T.h3, { marginTop: 8 }]}>Medewerkers</Text>
      <Card style={{ paddingVertical: 4 }}>
        {members.map((id, i) => {
          const p = profiles[id];
          return (
            <Pressable
              key={id}
              onPress={() => router.push(`/user/${id}`)}
              style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Avatar id={id} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={T.bodyM} numberOfLines={1}>{p?.name || 'Chauffeur'}</Text>
                <Text style={T.meta} numberOfLines={1}>{[p?.role, p?.base].filter(Boolean).join(' · ')}</Text>
              </View>
              <Icon name="chevron-forward" size={16} />
            </Pressable>
          );
        })}
        {!members.length && <Text style={[T.small, { paddingVertical: 12 }]}>Nog niemand van dit bedrijf op Coachpilot</Text>}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.control, paddingHorizontal: 12, minHeight: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
