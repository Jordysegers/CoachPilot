// Badges op een profiel. "all" toont ook de nog niet behaalde, met voortgang.
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { badgesOf } from '../lib/badges';
import { useCollection } from '../lib/db';
import { useParkings } from '../lib/parkings';
import { C, R, T } from '../lib/theme';
import { Card, Icon } from './ui';

export function Badges({ id, all }: { id: string; all?: boolean }) {
  const { profiles } = useAuth();
  const { parkings, reviewsOf } = useParkings();
  const { docs: posts } = useCollection('posts', { where: [['author', id]], limit: 100 });
  const p = profiles[id];
  const st = {
    added: parkings.filter((x: any) => x.addedBy === id).length,
    reviews: parkings.reduce((a, x) => a + reviewsOf(x.id).filter((r) => r.author === id).length, 0),
    topics: posts.filter((x: any) => x.type !== 'photo').length,
    years: p?.since ? Math.max(0, new Date().getFullYear() - parseInt(p.since, 10)) : 0,
  };
  const list = badgesOf(st);
  const got = list.filter((b) => b.got);
  if (!all && !got.length) return null;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={T.h3}>Badges</Text>
        {all && <Text style={T.meta}>{got.length} van {list.length}</Text>}
      </View>
      <View style={st2.grid}>
        {(all ? list : got).map((b) => (
          <Pressable key={b.id} onPress={() => Alert.alert(b.name, b.desc)} style={[st2.b, !b.got && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={`${b.name}: ${b.desc}${b.got ? '' : ', nog niet behaald'}`}>
            <View style={[st2.ic, b.got && { backgroundColor: C.accentSoft }]}>
              <Icon name={b.ic} size={18} color={b.got ? C.accentText : C.muted} />
            </View>
            <Text style={[T.label, { textAlign: 'center' }]} numberOfLines={2}>{b.name}</Text>
            {all && !b.got && <Text style={[T.meta, { fontVariant: ['tabular-nums'] }]}>{Math.min(b.have, b.need)}/{b.need}</Text>}
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const st2 = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  b: { width: 76, alignItems: 'center', gap: 4, paddingVertical: 4 },
  ic: { width: 40, height: 40, borderRadius: R.control, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
});
