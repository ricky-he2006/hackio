/** Friend invite link (disco://invite/<userId>), the web's ?invite= preview. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { User } from '@/api/types';
import { useColor } from '@/components/blocks';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { Av, Btn, Card, EmptyCard, Row, T } from '@/components/ui';
import { firstRaw } from '@/lib/format';
import { replace } from '@/nav';
import { store, useAction } from '@/store';
import { colors, type } from '@/theme';

export default function InvitePreviewScreen() {
  const { from } = useLocalSearchParams<{ from: string }>();
  const act = useAction();
  const color = useColor();
  const [p, setP] = useState<{ inviter?: User; status?: string } | null>(null);
  useEffect(() => { store.api('/invite?from=' + encodeURIComponent(from)).then(setP).catch(() => setP({})); }, [from]);
  if (p && !p.inviter) return (
    <Screen><Titlebar title="Invite unavailable" /><Content><EmptyCard title="That invite link is no longer available." body="Ask your friend to send a fresh Disco link." /></Content></Screen>
  );
  const inviter = p?.inviter;
  return (
    <Screen>
      <Titlebar title="You’ve been invited" close variant="inline" size="t24" />
      <Content gap={16}>
        {inviter ? (
          <>
            <Card bg={colors.purple} pad="pad" gap={12}>
              <Row gap={12}><Av user={inviter} size={60} bg={color(inviter)} /><View><T style={type.h24}>{inviter.name}</T><T style={type.body14}>wants to connect with you on Disco</T></View></Row>
              {inviter.fictional ? <T style={type.meta}>Demo account</T> : null}
            </Card>
            {p?.status === 'available'
              ? <Btn variant="primary" size="lg" onPress={act(async () => { await store.api('/friends', { userId: inviter.id }); await store.refresh(); replace('/friends'); store.showToast('Friend request sent.'); })}>{`Add ${firstRaw(inviter)} on Disco`}</Btn>
              : <T style={[type.meta, { textAlign: 'center' }]}>{p?.status === 'friends' ? 'You’re already friends.' : p?.status === 'pending' ? 'Friend request already pending.' : 'That is your own invite link.'}</T>}
          </>
        ) : <T style={type.meta}>Loading…</T>}
      </Content>
    </Screen>
  );
}
