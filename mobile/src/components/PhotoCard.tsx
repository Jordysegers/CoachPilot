// Foto van een vriend (of jezelf) in de feed: wie en waar, de foto over de volle breedte,
// dubbeltik of hartje om te liken, reageren en delen.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Animated, Dimensions, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { updateDoc, type WithId } from '../lib/db';
import { ago, type Post } from '../lib/domain';
import { notify } from '../lib/notify';
import { useSocial } from '../lib/social';
import { C, F, T } from '../lib/theme';
import { Avatar, Icon } from './ui';

export function PhotoCard({ p }: { p: WithId<Post> }) {
  const { nameOf, uid } = useAuth();
  const { friends } = useSocial();
  const [mine, setMine] = useState<string[] | null>(null);
  const list = mine || p.likes || [];
  const liked = !!uid && list.includes(uid);
  const n = p.replyCount || 0;
  const pics = (p.photos || []).filter((u) => /^https?:/.test(u));
  const [page, setPage] = useState(0);
  const w = Math.min(Dimensions.get('window').width, 600);
  const heart = useRef(new Animated.Value(0)).current;
  const lastTap = useRef(0);

  async function like(force?: boolean) {
    if (!uid) return router.push('/login');
    if (force && liked) return;
    const next = liked ? list.filter((x) => x !== uid) : [...list, uid];
    setMine(next);
    try {
      await updateDoc('posts/' + p.id, { likes: next });
      if (!liked && p.author !== uid) notify(uid, [{ to: p.author, type: 'like', postId: p.id, title: p.body?.slice(0, 60) || 'je foto', replyId: null }]);
    } catch {
      setMine(list);
      Alert.alert('Dat lukte niet', 'Controleer je verbinding.');
    }
  }

  function tap() {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 10 }),
        Animated.timing(heart, { toValue: 0, duration: 250, delay: 350, useNativeDriver: true }),
      ]).start();
      like(true);
    } else {
      lastTap.current = now;
      setTimeout(() => {
        if (lastTap.current === now) router.push(`/post/${p.id}`);
      }, 300);
    }
  }

  const friend = friends.includes(p.author);
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Pressable onPress={() => router.push(`/user/${p.author}`)} hitSlop={4} accessibilityRole="link" accessibilityLabel={nameOf(p.author)}>
          <Avatar id={p.author} size={36} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={st.name} numberOfLines={1}>{nameOf(p.author)}</Text>
            {friend && (
              <View style={st.friend}>
                <Text style={st.friendT}>Vriend</Text>
              </View>
            )}
          </View>
          <Text style={T.meta} numberOfLines={1}>{[p.where, ago(p.createdAt)].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>

      {pics.length > 0 && (
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEnabled={pics.length > 1}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}
          >
            {pics.map((u) => (
              <Pressable key={u} onPress={tap} accessibilityRole="button" accessibilityLabel="Foto. Dubbeltik om leuk te vinden" accessibilityHint="Opent de foto met reacties">
                <Image source={{ uri: u }} style={{ width: w, height: w * 1.1, backgroundColor: C.raised }} contentFit="cover" transition={150} />
              </Pressable>
            ))}
          </ScrollView>
          <Animated.View pointerEvents="none" style={[st.pop, { opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
            <Icon name="heart" size={96} color={C.white} />
          </Animated.View>
          {pics.length > 1 && (
            <View style={st.dots}>
              {pics.map((u, i) => (
                <View key={u} style={[st.dot, i === page && { backgroundColor: C.accent }]} />
              ))}
            </View>
          )}
        </View>
      )}

      <View style={st.bar}>
        <Pressable onPress={() => like()} hitSlop={8} style={st.act} accessibilityRole="button" accessibilityState={{ selected: liked }} accessibilityLabel="Leuk">
          <Icon name={liked ? 'heart' : 'heart-outline'} size={25} color={liked ? C.danger : C.ink} />
          {list.length > 0 && <Text style={st.actT}>{list.length}</Text>}
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id, reply: '1' } })} hitSlop={8} style={st.act} accessibilityRole="button" accessibilityLabel="Reageer">
          <Icon name="chatbubble-outline" size={23} color={C.ink} />
          {n > 0 && <Text style={st.actT}>{n}</Text>}
        </Pressable>
        <Pressable
          onPress={() => Share.share({ message: `${p.body ? p.body + '\n\n' : ''}Foto van ${nameOf(p.author)} in BusConnect`, ...(pics[0] ? { url: pics[0] } : {}) })}
          hitSlop={8}
          style={st.act}
          accessibilityRole="button"
          accessibilityLabel="Deel"
        >
          <Icon name="arrow-redo-outline" size={23} color={C.ink} />
        </Pressable>
      </View>
      {!!p.body && (
        <Text style={st.caption} numberOfLines={3}>
          <Text style={st.name}>{nameOf(p.author).split(' ')[0]} </Text>
          {p.body}
        </Text>
      )}
      {n > 0 && (
        <Pressable onPress={() => router.push(`/post/${p.id}`)} hitSlop={4}>
          <Text style={[T.meta, { paddingHorizontal: 16, paddingTop: 4 }]}>{n === 1 ? 'Bekijk 1 reactie' : `Bekijk alle ${n} reacties`}</Text>
        </Pressable>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, paddingBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  name: { ...F.sb, fontSize: 15, color: C.ink },
  friend: { backgroundColor: C.accentSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  friendT: { ...F.sb, fontSize: 11, color: C.accentText },
  pop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.7)' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actT: { ...F.sb, fontSize: 15, color: C.ink, fontVariant: ['tabular-nums'] },
  caption: { ...F.r, fontSize: 15, lineHeight: 20, color: C.ink, paddingHorizontal: 16, paddingTop: 4 },
});
