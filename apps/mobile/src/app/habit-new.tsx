/** New habit: what, how often, and (optionally) friends who do it with you. Shared habits show to those friends only. */
import { useState } from 'react';
import { View } from 'react-native';
import { Content, Input, Labeled, Screen, Titlebar, TogglePill } from '@/components/chrome';
import { Btn, Row, Seg, T } from '@/components/ui';
import { canPlan } from '@/lib/format';
import { back } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, type } from '@/theme';

export default function NewHabitScreen() {
  const { S } = useStore();
  const act = useAction();
  const [name, setName] = useState('');
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [target, setTarget] = useState(2);
  const [friends, setFriends] = useState<Set<string>>(new Set());
  if (!S) return null;
  const max = period === 'week' ? 7 : 8;
  return (
    <Screen bg={colors.white}>
      <Titlebar title="New habit" />
      <Content gap={18}>
        <Labeled label="What do you want to do more?">
          <Input value={name} onChangeText={setName} placeholder="Climbing, guitar, live music" maxLength={40} autoCapitalize="sentences" />
        </Labeled>
        <View style={{ gap: 8 }}>
          <T style={type.eyebrow}>How often</T>
          <Seg options={[['week', 'Per week'], ['month', 'Per month']]} value={period} onChange={v => { setPeriod(v); setTarget(t => Math.min(t, v === 'week' ? 7 : 8)); }} />
          <Row wrap gap={8}>
            {Array.from({ length: max }, (_, i) => i + 1).map(n => <TogglePill key={n} on={target === n} onPress={() => setTarget(n)} label={`${n} times`}>{`${n}x`}</TogglePill>)}
          </Row>
        </View>
        <View style={{ gap: 8 }}>
          <T style={type.eyebrow}>Do it with friends (optional)</T>
          <T style={type.meta}>They see this habit and its streak. Your companion invites them when there’s a free slot.</T>
          <Row wrap gap={8}>
            {S.friends.filter(canPlan).map(f => <TogglePill key={f.id} on={friends.has(f.id)} label={f.name} onPress={() => { const n = new Set(friends); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); setFriends(n); }}>{f.name.split(' ')[0]}</TogglePill>)}
          </Row>
        </View>
        <Btn variant="primary" size="lg" disabled={!name.trim()} onPress={act(async () => { await store.api('/habits', { name, target, period, friends: [...friends] }); store.showToast('Added. Check in with one tap.'); back(); })}>Add habit</Btn>
        <T style={type.meta}>Private unless you add friends. Missing a day never resets your reward bars.</T>
      </Content>
    </Screen>
  );
}
