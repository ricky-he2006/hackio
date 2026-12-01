import { View } from 'react-native';
import { markRead } from '@/actions';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { Card, EmptyCard, Pill, T } from '@/components/ui';
import { ago } from '@/lib/format';
import { openHref } from '@/lib/push';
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
              openHref(n.href);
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
