/** Screen 7 · Friends feed. */
import { Pressable, ScrollView, View } from 'react-native';
import { toggleSave } from '@/actions';
import { FeedCard, SavesCard } from '@/components/blocks';
import { Brandbar, Content, IconCircle, Screen, TabBar } from '@/components/chrome';
import { AddFriendIcon, PlusBigIcon, SearchIcon } from '@/components/icons';
import { Chip, EmptyCard } from '@/components/ui';
import { group } from '@/lib/format';
import { go } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { colors, shadow } from '@/theme';
import type { Place } from '@/api/types';

const FILTERS = ['All', 'Eat & Drink', 'Places', 'Live Events', 'Music', 'Movies & TV', 'Products'];

export default function FeedScreen() {
  const { S } = useStore();
  const act = useAction();
  if (!S) return null;
  const show = (p: Place) => store.ui.filter === 'All' || group(p) === store.ui.filter || (store.ui.filter === 'Places' && ['Places', 'Eat & Drink', 'Live Events'].includes(group(p)));
  const items = [
    ...S.feed.filter(r => r.place && show(r.place)).map(r => ({ at: r.date, key: 'r' + r.id, node: (
      <FeedCard key={'r' + r.id} r={r}
        onLike={act(async () => { await store.api('/like', { reviewId: r.id }); await store.refresh(); })}
        onSave={act(() => toggleSave(r.place.id))}
        onToggleComments={() => { if (store.ui.comments.has(r.id)) store.ui.comments.delete(r.id); else store.ui.comments.add(r.id); store.bump(); }}
        onComment={async text => { try { await store.api('/comment', { reviewId: r.id, text }); await store.refresh(); } catch (e: any) { store.showToast(e.message); throw e; } }}
      />) })),
    ...(['All', 'Places', 'Eat & Drink'].includes(store.ui.filter) ? S.saves.map((s, i) => ({ at: s.at, key: 's' + i, node: <SavesCard key={'s' + i} s={s} /> })) : []),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return (
    <Screen>
      <Brandbar right={<><IconCircle label="Friends" onPress={() => go('/friends')}><AddFriendIcon /></IconCircle><IconCircle label="Search" onPress={() => go('/catalog?purpose=browse')}><SearchIcon /></IconCircle></>} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Filter" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 4 }}>
        {FILTERS.map(f => <Chip key={f} pressed={store.ui.filter === f} onPress={() => { store.ui.filter = f; store.bump(); }}>{f}</Chip>)}
      </ScrollView>
      <View style={{ flex: 1 }}>
        <Content gap={16} contentStyle={{ paddingTop: 12, paddingBottom: 90 }} accessibilityLabel="Friends activity">
          {items.length ? items.map(i => i.node) : <EmptyCard title="Nothing here yet" body="When friends rate something in this category, it shows up here." />}
        </Content>
        <Pressable accessibilityRole="button" accessibilityLabel="Log a review" onPress={() => go('/catalog?purpose=review')}
          style={{ position: 'absolute', right: 20, bottom: 20, width: 60, height: 60, borderRadius: 999, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center', zIndex: 4, ...shadow(3) }}>
          <PlusBigIcon />
        </Pressable>
      </View>
      <TabBar active="feed" />
    </Screen>
  );
}
