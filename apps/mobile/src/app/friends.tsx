/** Screen 13 · Friends. */
import { Pressable, View } from 'react-native';
import { openCrew } from '@/actions';
import { useColor } from '@/components/blocks';
import { Content, IconCircle, Screen, Search, TabBar, TitleWithCount, Titlebar, type TabName } from '@/components/chrome';
import { PlusIcon, XIcon } from '@/components/icons';
import { Av, Card, Pill, Row, Sticker, T } from '@/components/ui';
import { MAIN_IDS, names } from '@/lib/format';
import { go } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { font, type } from '@/theme';

export default function FriendsScreen() {
  const { S } = useStore();
  const act = useAction();
  const color = useColor();
  if (!S) return null;
  const q = String(store.drafts['friend-q'] || '').toLowerCase(), list = S.friends.filter(u => !q || u.name.toLowerCase().includes(q));
  const respond = (id: string, accept: boolean) => act(async () => { const r = await store.api<{ message: string }>('/friends', { userId: id, accept, decline: !accept }); await store.refresh(); store.showToast(r.message); });
  return (
    <Screen>
      <Titlebar title={<TitleWithCount title="Friends" count={S.friends.length} />} right={<Pill variant="primary" size="h44" shadow onPress={() => go('/addfriends')}><PlusIcon />Add friends</Pill>} />
      <Content>
        {S.requests.length ? (
          <Card pad="pad" sh={4} gap={10}>
            <T style={type.eyebrow}>Requests</T>
            <Sticker text={`${S.requests.length} new`} tone="coral" />
            {S.requests.map(r => (
              <Row key={r.from} gap={10}>
                <Av user={r.fromUser} size={38} bg={color(r.fromUser)} />
                <View style={{ flex: 1 }}><T style={[type.body15, font('body', 700)]}>{r.fromUser.name}</T><T style={type.meta12}>{r.mutual.length ? `Friends with ${names(r.mutual)}` : 'Wants to be friends'}</T></View>
                <Pill variant="primary" size="h36" onPress={respond(r.from, true)}>Accept</Pill>
                <IconCircle size={36} label={`Decline ${r.fromUser.name}`} onPress={respond(r.from, false)}><XIcon /></IconCircle>
              </Row>
            ))}
          </Card>
        ) : null}
        <Search label="Search your friends" placeholder="Search your friends" value={store.drafts['friend-q'] || ''} onChangeText={v => { store.drafts['friend-q'] = v; store.bump(); }} />
        <View style={{ gap: 8 }} accessibilityLabel="Your friends">
          {list.length ? list.map(u => (
            <Card key={u.id} pad="rowPad" row gap={10}>
              <Pressable accessibilityRole="button" onPress={() => go(`/friend/${encodeURIComponent(u.id)}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Av user={u} size={38} bg={color(u)} />
                <View style={{ flex: 1 }}>
                  <T style={[type.body15, font('body', 700)]}>{u.name}</T>
                  <T style={type.meta12}>{u.ratings} rating{u.ratings === 1 ? '' : 's'} · {u.adventures} adventure{u.adventures === 1 ? '' : 's'} together{u.fictional ? ' · demo person' : ''}</T>
                </View>
              </Pressable>
              {MAIN_IDS.includes(u.id) ? <Pill onPress={() => openCrew({ friends: [u.id] })}>Plan</Pill> : null}
            </Card>
          )) : <T style={type.meta}>No friends match that.</T>}
        </View>
      </Content>
      <TabBar active={store.ui.rootTab as TabName} />
    </Screen>
  );
}
