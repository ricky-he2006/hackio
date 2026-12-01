/** Proposed plan detail (docs/mocks/HoldDetail.dc.html): review a hold before anything is sent. Invited people get a red
 *  ✗ to remove, suggested people a green + to add (their agent then checks the plan privately). */
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, View } from 'react-native';
import type { Plan } from '@/api/types';
import { PlacePhoto } from '@/components/blocks';
import { Content, Screen } from '@/components/chrome';
import { BackIcon } from '@/components/icons';
import { PlusIcon, RatingBadge, XIcon, firstName, reasonLine, whenLine } from '@/components/holds';
import { Av, T } from '@/components/ui';
import { colorOf } from '@/lib/format';
import { back, goPlan, planPath, replace } from '@/nav';
import { store, useAction } from '@/store';
import { colors, font } from '@/theme';

const INK = colors.ink;
const label = { ...font('body', 700), fontSize: 13, lineHeight: 17, letterSpacing: 0.78, textTransform: 'uppercase' as const };
const row = (dashed: boolean) => ({ borderWidth: 2, borderStyle: dashed ? 'dashed' as const : 'solid' as const, borderColor: INK, borderRadius: 14, backgroundColor: dashed ? colors.white : colors.paper, paddingVertical: 6, paddingHorizontal: 10, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 });
const weekday = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('en-US', { weekday: 'long' }) : null;

export default function HoldDetailScreen({ p }: { p: Plan }) {
  const act = useAction();
  const [busy, setBusy] = useState(false);
  const me = store.snap.S?.me.id;
  const invitees = p.participants.filter(u => u.id !== me);
  const working = p.state === 'negotiating';
  const run = (fn: () => Promise<unknown>) => act(async () => { setBusy(true); try { await fn(); await store.refresh(); } finally { setBusy(false); } });
  const WORDS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const reason = [reasonLine(p), invitees.length ? `${invitees.length > 1 ? `all ${WORDS[invitees.length + 1] || invitees.length + 1} of you are` : 'you’re both'} free` : null].filter(Boolean).join(' · ');
  const expires = weekday(p.proposalExpiresAt);

  const addGuest = () => {
    const send = async (name?: string) => {
      if (!name?.trim()) return;
      const r = await store.api<{ link: string }>('/plans/guest', { planId: p.id, name });
      await store.refresh();
      const body = `${firstName(store.snap.S!.me)} invited you: ${p.option.place.name}, ${whenLine(p)}. Reply here: ${r.link}`;
      // Your own phone sends it; Disco never sees their number.
      await Linking.openURL(`sms:&body=${encodeURIComponent(body)}`).catch(() => store.showToast('Copy the link from the plan to send it.'));
    };
    if (Platform.OS === 'ios') Alert.prompt('Someone not on Disco', 'Their name, so you know who replied. You’ll text them the link yourself.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Next', onPress: v => { void act(() => send(v))(); } }]);
    else void act(() => send(globalThis.prompt?.('Their name') || ''))();
  };

  return (
    <Screen bg={colors.white}>
      <View style={{ height: 64, flexShrink: 0, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 2, borderColor: INK }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: INK, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}><BackIcon /></Pressable>
        <T accessibilityRole="header" style={{ flex: 1, ...font('display', 800, 22), fontSize: 22, lineHeight: 26 }}>Proposed plan</T>
      </View>
      <Content gap={12} contentStyle={{ paddingVertical: 14, paddingHorizontal: 16, flexGrow: 1 }}>
        <View style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: INK, borderRadius: 16, backgroundColor: colors.paper, padding: 12, gap: 10 }}>
          <PlacePhoto p={p.option.place} style={{ height: 84, borderRadius: 12 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <T style={{ ...font('display', 700, 20), fontSize: 20, lineHeight: 24 }}>{p.option.activity ? `Out at ${p.option.place.name}` : `Dinner at ${p.option.place.name}`}</T>
              <T style={{ fontSize: 14, lineHeight: 19, color: colors.muted }}>{whenLine(p)}</T>
            </View>
            {p.rating ? <RatingBadge value={p.rating} size={44} /> : null}
          </View>
        </View>
        <T style={{ fontSize: 14, lineHeight: 19, color: '#4A4558' }}>{reason}{reason ? '.' : ''}{expires ? ` Expires ${expires}.` : ''}</T>
        {p.conflicts?.length ? <T style={{ fontSize: 14, lineHeight: 19, color: colors.redInk, ...font('body', 700) }}>Overlaps {p.conflicts.map(c => c.title).join(', ')}. Approving keeps both; you can change the time.</T> : null}
        {working ? <T style={{ fontSize: 14, color: colors.muted }}>Checking with everyone’s agents…</T> : null}

        <View style={{ gap: 8 }}>
          <T style={label}>Invite</T>
          {invitees.map(u => (
            <View key={u.id} style={row(false)}>
              <Av user={u} size={40} bg={colorOf(u)} />
              <View style={{ flex: 1 }}><T style={{ ...font('body', 700), fontSize: 15 }}>{firstName(u)}</T><T style={{ fontSize: 12, color: colors.muted }}>You asked for them</T></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${firstName(u)}`} disabled={busy || working || invitees.length < 2}
                onPress={run(() => store.api('/plans/invitee', { planId: p.id, userId: u.id, add: false }))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: invitees.length < 2 ? 0.3 : 1 }}><XIcon /></Pressable>
            </View>
          ))}
          {(p.suggestedInvitees || []).map(s => (
            <View key={s.user.id} style={row(true)}>
              <Av user={s.user} size={40} bg={colorOf(s.user)} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <T style={{ ...font('body', 700), fontSize: 15 }}>{firstName(s.user)}</T>
                  <View style={{ backgroundColor: colors.yellow, borderWidth: 2, borderColor: INK, borderRadius: 99, paddingHorizontal: 6 }}><T style={{ ...font('body', 800), fontSize: 11, lineHeight: 15 }}>SUGGESTED</T></View>
                </View>
                <T style={{ fontSize: 12, color: colors.muted }}>{s.reason}</T>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add ${firstName(s.user)}`} disabled={busy || working}
                onPress={run(() => store.api('/plans/invitee', { planId: p.id, userId: s.user.id, add: true }))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><PlusIcon /></Pressable>
            </View>
          ))}
          {(p.guests || []).map(g => (
            <View key={g.id} style={row(false)}>
              <View style={{ width: 40, height: 40, borderRadius: 99, borderWidth: 2, borderColor: INK, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center' }}><T style={{ ...font('body', 800), fontSize: 15 }}>{g.name.slice(0, 1).toUpperCase()}</T></View>
              <View style={{ flex: 1 }}><T style={{ ...font('body', 700), fontSize: 15 }}>{g.name}</T><T style={{ fontSize: 12, color: colors.muted }}>By text · {g.rsvp === 'pending' ? 'gets the link when you send' : g.rsvp === 'in' ? 'in' : 'can’t make it'}</T></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${g.name}`} onPress={run(() => store.api('/plans/guest/remove', { planId: p.id, guestId: g.id }))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><XIcon /></Pressable>
            </View>
          ))}
          <T accessibilityRole="button" onPress={addGuest} style={{ ...font('body', 700), fontSize: 14, textDecorationLine: 'underline', alignSelf: 'flex-start', paddingVertical: 4 }}>+ Someone not on Disco</T>
        </View>

        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" disabled={busy || working || p.state !== 'awaiting_approval'}
          onPress={run(async () => { await store.api('/plans/approve', { planId: p.id, revision: p.revision }); replace(planPath(p.id, 'details')); store.showToast('Invites sent. Each friend hears from their own agent.'); })}
          style={{ height: 54, borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: colors.purple, boxShadow: `4px 4px 0px ${INK}`, alignItems: 'center', justifyContent: 'center', opacity: busy || working ? 0.6 : 1 }}>
          <T style={{ ...font('body', 700), fontSize: 17 }}>Approve + send {invitees.length} invite{invitees.length === 1 ? '' : 's'}</T>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityRole="button" onPress={() => goPlan(p.id, 'change')} style={{ flex: 1, height: 46, borderWidth: 2, borderColor: INK, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}><T style={{ ...font('body', 700), fontSize: 15 }}>Change time</T></Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={run(async () => { await store.api('/plans/cancel', { planId: p.id }); back(); store.showToast('Declined. Nothing was sent.'); })}
            style={{ flex: 1, height: 46, borderWidth: 2, borderColor: INK, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}><T style={{ ...font('body', 700), fontSize: 15 }}>Decline</T></Pressable>
        </View>
      </Content>
    </Screen>
  );
}
