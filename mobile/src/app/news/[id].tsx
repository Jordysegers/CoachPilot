import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActionSheetIOS, Alert, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Avatar, Button, Empty, Icon } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, updateDoc, useCollection, useDoc } from '../../lib/db';
import { markNewsRead } from '../../lib/seen';
import { notify, type Mention } from '../../lib/notify';
import { RichText } from '../../components/RichText';
import { useLightbox } from '../../components/Lightbox';
import { ago, hostOf, htmlToText, plural, textToHtml, type News, type Reply } from '../../lib/domain';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { C, R, T } from '../../lib/theme';

export default function NewsItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isBanned, isMod, isEditorId } = useAuth();
  const { blocked } = useBlocks();
  const menu = useContentMenu();
  const lightbox = useLightbox();
  const { doc: n, loading } = useDoc<News>('news/' + id);
  useEffect(() => {
    if (id) markNewsRead(String(id));
  }, [id]);
  const { docs: comments } = useCollection<Reply>(`news/${id}/comments`, { orderBy: 'createdAt', dir: 'asc' });

  if (!n) return <Empty loading={loading} icon="newspaper-outline" text="Dit bericht bestaat niet meer" />;
  const item = n;
  const photo = item.photo && /^https?:/.test(item.photo) ? item.photo : null;
  const list = comments.filter((c) => !c.deleted && !blocked.has(c.author));

  function adminMenu() {
    const opts: [string, () => void, boolean?][] = [];
    if (isMod || (isEditorId(uid) && item.author === uid)) opts.push(['Bewerken', () => router.push({ pathname: '/news/edit', params: { id: item.id } })]);
    if (isMod) opts.push([item.pinned ? 'Losmaken' : 'Vastzetten bovenaan', () => updateDoc('news/' + item.id, { pinned: !item.pinned }).catch(() => Alert.alert('Opslaan lukte niet'))]);
    if (isMod)
      opts.push([
        'Verwijderen',
        () =>
          Alert.alert('Bericht verwijderen?', undefined, [
            { text: 'Annuleer', style: 'cancel' },
            { text: 'Verwijder', style: 'destructive', onPress: () => deleteDoc('news/' + item.id).then(() => router.back()).catch(() => Alert.alert('Verwijderen lukte niet')) },
          ]),
        true,
      ]);
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...opts.map((o) => o[0]), 'Annuleer'], cancelButtonIndex: opts.length, destructiveButtonIndex: opts.findIndex((o) => o[2]) },
      (i) => i < opts.length && opts[i][1](),
    );
  }

  async function comment(text: string, { mentions, html }: { photos: string[]; mentions: Mention[]; html?: string }) {
    if (!uid) return 'Log in om te reageren';
    if (isBanned) return 'Je account is geblokkeerd';
    try {
      await addDoc(`news/${item.id}/comments`, { text, textHtml: html || textToHtml(text), mentions, author: uid, createdAt: Date.now(), likes: [], parent: null, replyTo: null });
      updateDoc('news/' + item.id, { commentCount: (item.commentCount || 0) + 1 }).catch(() => {});
      const base = { newsId: item.id, title: item.title };
      notify(uid, [...mentions.map((m) => ({ ...base, to: m.id, type: 'mention' })), item.author ? { ...base, to: item.author, type: 'ncomment' } : null]);
      return null;
    } catch {
      return 'Versturen lukte niet. Controleer je verbinding.';
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 24 }}
        data={list}
        keyExtractor={(c) => c.id}
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 16 }}>
            {photo && (
              <Pressable onPress={() => lightbox([photo], 0)} accessibilityRole="imagebutton" accessibilityLabel="Foto vergroten">
                <Image source={{ uri: photo }} style={st.photo} contentFit="cover" />
              </Pressable>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[T.meta, { flex: 1 }]}>{ago(item.createdAt)}</Text>
              {(isMod || (isEditorId(uid) && item.author === uid)) && (
                <Pressable onPress={adminMenu} hitSlop={12} accessibilityLabel="Beheer">
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              )}
            </View>
            <Text style={T.h2}>{item.title}</Text>
            <Text style={T.body} selectable>{item.body || htmlToText(item.bodyHtml)}</Text>
            {!!item.source && (
              <Pressable style={st.src} onPress={() => Linking.openURL(item.source!)} accessibilityRole="link">
                <Icon name="link-outline" />
                <View style={{ flex: 1 }}>
                  <Text style={T.smallM} numberOfLines={1}>{item.sourceName || hostOf(item.source) || 'Bron'}</Text>
                  <Text style={T.meta} numberOfLines={1}>{hostOf(item.source)}</Text>
                </View>
                <Icon name="open-outline" size={16} />
              </Pressable>
            )}
            <Text style={[T.h3, { marginTop: 12 }]}>{list.length ? plural(list.length, 'reactie', 'reacties') : 'Reacties'}</Text>
          </View>
        }
        renderItem={({ item: c }) => (
          <View style={st.comment}>
            <View style={st.row}>
              <Pressable style={[st.row, { flex: 1 }]} onPress={() => router.push(`/user/${c.author}`)} accessibilityRole="link" hitSlop={6}>
                <Avatar id={c.author} size={24} />
                <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>{nameOf(c.author)}</Text>
              </Pressable>
              <Text style={T.meta}>{ago(c.createdAt)}</Text>
              <Pressable
                hitSlop={12}
                accessibilityLabel="Meer opties"
                onPress={() => menu({ author: c.author, excerpt: c.text || '', newsId: item.id, replyId: c.id, postTitle: 'Nieuws: ' + item.title })}
              >
                <Icon name="ellipsis-horizontal" />
              </Pressable>
            </View>
            <RichText html={c.textHtml} text={c.text} mentions={c.mentions} />
          </View>
        )}
        ListEmptyComponent={<Text style={T.small}>Nog geen reacties</Text>}
      />
      {uid ? (
        <Composer placeholder="Reageer op dit bericht" onSend={comment} bottomInset={insets.bottom} mentions rich />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.card }}>
          <Button title="Log in om te reageren" onPress={() => router.push('/login')} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  photo: { width: '100%', height: 200, borderRadius: R.card, backgroundColor: C.raised },
  src: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.control, paddingHorizontal: 12, minHeight: 56 },
  comment: { backgroundColor: C.card, borderRadius: R.card, padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
