// Openbaar profiel van een collega, met beheeracties voor moderators.
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CompanyLink } from '../../components/Company';
import { FriendButtons } from '../../components/FriendButtons';
import { Badges } from '../../components/Badges';
import { Banner } from '../../components/Banner';
import { Avatar, Button, Card, Icon, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/db';
import { ago, type Post } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { banUser, setEditor, setPro } from '../../lib/modActions';
import { C, T } from '../../lib/theme';

export default function UserPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, profiles, isMod, isModId, isBannedId, isEditorId, isProId } = useAuth();
  const { blocked, block, unblock } = useBlocks();
  const { docs: posts } = useCollection<Post>('posts', { where: [['author', id]], orderBy: 'lastAt', dir: 'desc', limit: 50 });
  const [busy, setBusy] = useState<string | null>(null);
  const p = profiles[id];
  const self = id === uid;
  const theyMod = isModId(id);
  const banned = isBannedId(id);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } catch {
      Alert.alert('Opslaan lukte niet', 'Controleer je verbinding en probeer het opnieuw.');
    } finally {
      setBusy(null);
    }
  }

  function confirmBan() {
    Alert.alert(`${p?.name || 'Deze gebruiker'} blokkeren?`, 'Diegene kan dan niets meer plaatsen in de app en op de website.', [
      { text: 'Annuleer', style: 'cancel' },
      { text: 'Blokkeer', style: 'destructive', onPress: () => run('ban', () => banUser(uid!, id, true, p || {})) },
    ]);
  }

  const facts = [
    p?.base && ['Standplaats', p.base],
    p?.since && ['Rijdt sinds', p.since],
    p?.joinedAt && ['Lid sinds', new Date(p.joinedAt).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })],
  ].filter(Boolean) as [string, string][];
  const list = posts.filter((x) => !x.deleted && x.type !== 'photo');
  const pics = posts.filter((x) => !x.deleted && x.type === 'photo' && x.photos?.length).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: '' }} />
      <View style={{ marginTop: -16, marginHorizontal: -16 }}>
        <Banner id={id} height={128} />
      </View>
      <Card style={{ gap: 12, marginTop: -56 }}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Avatar id={id} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={T.h2} numberOfLines={2}>{p?.name || 'Chauffeur'}</Text>
            {!!p?.username && <Text style={T.small}>@{p.username}</Text>}
            <Text style={T.small}>{p?.role || 'Lid'}</Text>
          </View>
        </View>
        <CompanyLink name={p?.company} size={32} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {theyMod && <Tag text="Beheerder" tone="accent" />}
          {!theyMod && isEditorId(id) && <Tag text="Redacteur" />}
          {!theyMod && isProId(id) && <Tag text="Pro" />}
          {isMod && banned && <Tag text="Geblokkeerd" tone="danger" />}
        </View>
        {!!p?.bio && <Text style={T.body}>{p.bio}</Text>}
        {facts.length > 0 && (
          <View style={st.facts}>
            {facts.map(([k, v]) => (
              <View key={k} style={{ gap: 2, minWidth: 96 }}>
                <Text style={T.meta}>{k}</Text>
                <Text style={T.bodyM}>{v}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <FriendButtons id={id} />

      <Badges id={id} />

      {isMod && !self && !theyMod && (
        <Card style={{ gap: 8 }}>
          <Text style={T.h3}>Beheer</Text>
          <Text style={[T.small, { marginBottom: 4 }]}>Alleen zichtbaar voor beheerders</Text>
          <Button
            small
            kind="soft"
            icon="create-outline"
            title={isEditorId(id) ? 'Redacteursrol intrekken' : 'Maak redacteur'}
            busy={busy === 'ed'}
            onPress={() => run('ed', () => setEditor(uid!, id, !isEditorId(id)))}
          />
          <Button
            small
            kind="soft"
            icon="star-outline"
            title={isProId(id) ? 'Pro intrekken' : 'Pro geven'}
            busy={busy === 'pro'}
            onPress={() => run('pro', () => setPro(uid!, id, !isProId(id)))}
          />
          {banned ? (
            <Button small kind="soft" icon="lock-open-outline" title="Deblokkeren" busy={busy === 'ban'} onPress={() => run('ban', () => banUser(uid!, id, false))} />
          ) : (
            <Button small kind="danger" icon="ban-outline" title="Blokkeren" busy={busy === 'ban'} onPress={confirmBan} />
          )}
        </Card>
      )}

      {!!uid && !self && !isMod && (
        <Button
          kind="ghost"
          small
          title={blocked.has(id) ? 'Deblokkeer voor mij' : 'Verberg berichten van deze persoon'}
          onPress={() => (blocked.has(id) ? unblock(id) : block(id))}
        />
      )}

      {pics.length > 0 && (
        <>
          <Text style={[T.h3, { marginTop: 8 }]}>Foto's</Text>
          <View style={st.grid}>
            {pics.map((x) => (
              <Pressable key={x.id} onPress={() => router.push(`/post/${x.id}`)} style={({ pressed }) => [st.cell, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={x.body || 'Foto'}>
                <Image source={{ uri: x.photos![0] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Text style={[T.h3, { marginTop: 8 }]}>Vragen</Text>
      <Card style={{ paddingVertical: 4 }}>
        {list.map((x, i) => (
          <Pressable
            key={x.id}
            onPress={() => router.push(`/post/${x.id}`)}
            style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={T.bodyM} numberOfLines={2}>{x.title}</Text>
              <Text style={T.meta}>{[ago(x.createdAt), x.replyCount ? x.replyCount + ' antwoorden' : 'Nog geen antwoord'].join(' · ')}</Text>
            </View>
            <Icon name="chevron-forward" size={16} />
          </Pressable>
        ))}
        {!list.length && <Text style={[T.small, { paddingVertical: 12 }]}>Nog geen vragen gesteld</Text>}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, borderRadius: 12, overflow: 'hidden' },
  cell: { width: '32.6%', aspectRatio: 1, backgroundColor: C.raised },
});
