import { View } from 'react-native';
import { markRead } from '@/actions';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { Card, EmptyCard, Pill, T } from '@/components/ui';
import { ago } from '@/lib/format';
import { go, goPlace, openPlan, tab } from '@/nav';
import { useStore, store } from '@/store';
import { colors, font, type } from '@/theme';

export default function NotificationsScreen() {
  const { S } = useStore();
  if (!S) return null;
  const list = S.notifications || [];
  return (
    <Screen>
      <Titlebar title="Notifications" size="t30" right={list.length ? <Pill onPress={() => markRead(list.map(n => n.unreadKey))}>Mark all read</Pill> : null} />
      <Content gap={8}>
        {list.length ? list.map(n => {
          const read = store.ui.readNotifications.has(n.unreadKey);
          return (
            <Card key={n.id} pad="rowPad" row gap={10} sh={read ? undefined : 4} onPress={() => {
              markRead([n.unreadKey]);
              if (n.href?.startsWith('plan:')) openPlan(S.plans, n.href.slice(5));
              else if (n.href?.startsWith('place:')) goPlace(n.href.slice(6));
              else if (n.href?.startsWith('opportunity:')) tab('chat');
              else if (n.href === 'friends') go('/friends');
              else if (n.href === 'feed') tab('feed');
            }}>
              <View style={{ flex: 1 }}>
                <T style={[type.body15, font('body', 700)]}>{n.title}</T>
                <T style={type.body14}>{n.body}</T>
                <T style={type.meta12}>{ago(n.at)}</T>
              </View>
              {read ? null : <View accessibilityLabel="Unread" style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: colors.coral, borderWidth: 2, borderColor: colors.ink }} />}
            </Card>
          );
        }) : <EmptyCard title="You’re all caught up" body="Invitations, friend activity, and plan updates will appear here." />}
      </Content>
    </Screen>
  );
}
