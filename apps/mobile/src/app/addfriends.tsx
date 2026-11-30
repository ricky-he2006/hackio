/** Screen 14 · Add friends (invite link + QR). */
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { Share, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { API_URL } from '@/api/client';
import type { Person } from '@/api/types';
import { useColor } from '@/components/blocks';
import { Content, Screen, Search, Titlebar } from '@/components/chrome';
import { QrIcon, ShareIcon } from '@/components/icons';
import { Av, Btn, Card, Col, Pill, Row, T } from '@/components/ui';
import { names } from '@/lib/format';
import { qrSvg } from '@/lib/qr';
import { tab } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { colors, font, shadow, type } from '@/theme';

export default function AddFriendsScreen() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const { S } = useStore();
  const act = useAction();
  const color = useColor();
  if (!S) return null;
  const q = String(store.drafts['people-q'] || '').toLowerCase(), match = (u: Person) => !q || u.name.toLowerCase().includes(q) || u.id.toLowerCase().includes(q);
  const known = S.people.filter(u => u.mutual.length && match(u)).slice(0, 6), more = S.people.filter(u => !u.mutual.length && match(u)).slice(0, q ? 12 : 4);
  const link = `${API_URL}/?invite=${encodeURIComponent(S.me.id)}`;
  const row = (u: Person) => (
    <Card key={u.id} pad="rowPad" row gap={10}>
      <Av user={u} size={38} bg={color(u)} />
      <View style={{ flex: 1 }}><T style={[type.body15, font('body', 700)]}>{u.name}</T><T style={type.meta12}>{u.mutual.length ? `Friends with ${names(u.mutual)}` : `On disco · ${u.ratings} rating${u.ratings === 1 ? '' : 's'}`}</T></View>
      {S.sent.includes(u.id) ? <Pill variant="requested">Requested</Pill> : <Pill variant="primary" pad14 onPress={act(async () => { const r = await store.api<{ message: string }>('/friends', { userId: u.id }); await store.refresh(); store.showToast(r.message); })}>Add</Pill>}
    </Card>
  );
  return (
    <Screen>
      <Titlebar title="Add friends" back />
      <Content gap={16}>
        <Search label="Search by name or username" placeholder="Search by name or username" value={store.drafts['people-q'] || ''} onChangeText={v => { store.drafts['people-q'] = v; store.bump(); }} />
        <View style={{ backgroundColor: colors.purple, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, padding: 14, gap: 10, ...shadow(4) }}>
          <T style={type.h19}>Bring your crew</T>
          <T style={type.body14}>Share your link or QR code so friends can find you on Disco.</T>
          <Row gap={8}>
            <Btn flex size="h44" onPress={act(async () => { try { await Share.share({ message: link, url: link, title: 'Join me on Disco' }); } catch { await Clipboard.setStringAsync(link); store.showToast('Invite link copied.'); } })}><ShareIcon />Share invite link</Btn>
            <Btn flex size="h44" accessibilityState={{ expanded: store.ui.qr }} onPress={() => { store.ui.qr = !store.ui.qr; store.bump(); }}><QrIcon />{store.ui.qr ? 'Hide QR code' : 'Show QR code'}</Btn>
          </Row>
          {store.ui.qr ? (
            <>
              <View style={{ width: 184, height: 184, alignSelf: 'center', backgroundColor: colors.white, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, padding: 10 }}>
                <SvgXml xml={qrSvg(link)} width="100%" height="100%" accessibilityLabel="QR code for your invite link" />
              </View>
              <T style={[type.meta12, { textAlign: 'center', color: colors.ink }]}>{link}</T>
            </>
          ) : null}
        </View>
        {known.length ? <Col gap={8}><T style={type.eyebrow}>People you may know</T>{known.map(row)}</Col> : null}
        <Col gap={8}><T style={type.eyebrow}>{q ? 'On disco' : 'More people on disco'}</T>{more.length ? more.map(row) : <T style={type.meta}>No one matches that yet.</T>}</Col>
        {onboarding ? <Btn variant="primary" size="lg" onPress={() => tab('chat')}>Done, take me to chat</Btn> : null}
      </Content>
    </Screen>
  );
}
