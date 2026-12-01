/** Holds: the companion's PROPOSED card in chat (docs/mocks/Chat.dc.html) and pieces shared with the HoldDetail screen.
 *  A hold is the person's side of a plan; nothing is sent until they approve. */
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Plan, User } from '@/api/types';
import { CompanionFigure, artFor, type Species } from './Companion';
import { T } from './ui';
import { dparts, t12 } from '@/lib/format';
import { goPlan } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, font, scoreColor } from '@/theme';

const INK = colors.ink;
export const firstName = (u: User) => u.name.split(' ')[0];
const tick = <Svg width={12} height={12} viewBox="0 0 24 24" fill="none"><Path d="M5 12l5 5 9-10" stroke={INK} strokeWidth={3.5} /></Svg>;
export const XIcon = ({ size = 24 }: { size?: number }) => <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M6 6l12 12M18 6L6 18" stroke={colors.redInk} strokeWidth={3.2} strokeLinecap="round" /></Svg>;
export const PlusIcon = ({ size = 26 }: { size?: number }) => <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 5v14M5 12h14" stroke={colors.greenInk} strokeWidth={3.2} strokeLinecap="round" /></Svg>;

/** "Sat, Dec 5 · 2:00–4:00 PM · Grandview" */
export function whenLine(p: Plan) {
  const d = dparts(p.option.date), [h, m] = p.option.time.split(':').map(Number), endMin = h * 60 + m + (p.option.activity ? 120 : 60);
  const end = `${String(Math.floor(endMin / 60) % 24).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
  const fmt = (t: string) => t12(t).replace(/ (am|pm)$/, ''), suffix = Number(end.slice(0, 2)) >= 12 ? 'PM' : 'AM';
  return [`${d.w.slice(0, 1)}${d.w.slice(1).toLowerCase()}, ${d.m.slice(0, 1)}${d.m.slice(1).toLowerCase()} ${d.d}`, `${fmt(p.option.time)}–${fmt(end)} ${suffix}`, p.option.place.area].filter(Boolean).join(' · ');
}
/** One-line reason: the taste line it matches and the friend who vouched ("Aditya rated it 9.0"). */
export function reasonLine(p: Plan) {
  const vouch = p.why[0] && p.rating ? `${p.why[0].author.split(' ')[0]} rated it ${p.rating.toFixed(1)}` : p.why[0] ? `${p.why[0].author.split(' ')[0]} vouched for it` : null;
  return [p.tasteReason?.replace(/^Suggested because: /, 'Fits your ').replace(/ \(core taste\)$/, ''), vouch].filter(Boolean).join(' · ');
}
export function RatingBadge({ value, size = 40 }: { value: number; size?: number }) {
  return (
    <View accessibilityLabel={`Rated ${value.toFixed(1)}`} style={{ width: size, height: size, flexShrink: 0, borderRadius: 99, backgroundColor: scoreColor(value), borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ ...font('body', 800), fontSize: 14 }}>{value.toFixed(1)}</T>
    </View>
  );
}

/** The companion's avatar and name beside what it says (Chat mock). */
export function CompanionLine({ text }: { text: string }) {
  const { S } = useStore();
  const c = S?.me.companion;
  if (!c) return <T style={{ fontSize: 15, lineHeight: 21 }}>{text}</T>;
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <CompanionFigure species={c.species as Species} color={c.color} accent={c.accent} accessory={artFor(c, S?.catalog).accessory} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ ...font('body', 700), fontSize: 12, lineHeight: 16, color: colors.muted }}>{c.name}</T>
        <T style={{ fontSize: 15, lineHeight: 21 }}>{text}</T>
      </View>
    </View>
  );
}

/** The dashed PROPOSED card. Approve and Edit open the hold; Not now withdraws it (nothing was sent). */
export function ProposedCard({ p }: { p: Plan }) {
  const act = useAction();
  const { S } = useStore();
  const invitees = p.participants.filter(u => u.id !== S?.me.id);
  const btn = { height: 44, borderWidth: 2, borderColor: INK, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const };
  const reason = reasonLine(p);
  return (
    <View accessibilityLabel={`Proposed: ${p.title}`} style={{ position: 'relative', marginLeft: 44, marginTop: 6, borderWidth: 2, borderStyle: 'dashed', borderColor: INK, borderRadius: 16, backgroundColor: colors.paper, paddingTop: 18, paddingHorizontal: 14, paddingBottom: 16, gap: 14 }}>
      <View style={{ position: 'absolute', top: -12, left: 12, transform: [{ rotate: '-3deg' }], backgroundColor: colors.yellow, borderWidth: 2, borderColor: INK, borderRadius: 99, paddingVertical: 1, paddingHorizontal: 10 }}>
        <T style={{ ...font('body', 800), fontSize: 12, lineHeight: 16, letterSpacing: 0.48 }}>PROPOSED</T>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, paddingTop: 4 }}>
        <View style={{ flex: 1 }}>
          <T style={{ ...font('display', 700, 18), fontSize: 18, lineHeight: 22 }}>{p.title.startsWith('Dinner with') || p.title.includes(' with ') ? `${p.option.activity ? 'Out' : 'Dinner'} at ${p.option.place.name}` : p.title}</T>
          <T style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>{whenLine(p)}</T>
        </View>
        {p.rating ? <RatingBadge value={p.rating} /> : null}
      </View>
      {reason ? <T style={{ fontSize: 13, lineHeight: 18, color: '#4A4558', backgroundColor: colors.lav1, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, overflow: 'hidden' }}>{reason}</T> : null}
      {p.conflicts?.length ? <T style={{ fontSize: 13, lineHeight: 18, color: colors.redInk, ...font('body', 700) }}>Overlaps {p.conflicts.map(c => c.title).join(', ')}</T> : null}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {invitees.map(u => (
          <View key={u.id} style={{ height: 32, paddingLeft: 10, paddingRight: 6, borderWidth: 2, borderColor: INK, borderRadius: 99, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.lav2 }}>
            <T style={{ ...font('body', 700), fontSize: 13 }}>{firstName(u)}</T>
            <View style={{ width: 22, height: 22, borderRadius: 99, backgroundColor: colors.green, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' }}>{tick}</View>
          </View>
        ))}
        {(p.suggestedInvitees || []).slice(0, 2).map(s => (
          <Pressable key={s.user.id} accessibilityRole="button" accessibilityLabel={`Add ${firstName(s.user)}? ${s.reason}`} onPress={() => goPlan(p.id, 'approve')}
            style={{ height: 32, paddingHorizontal: 10, borderWidth: 2, borderStyle: 'dashed', borderColor: INK, borderRadius: 99, justifyContent: 'center' }}>
            <T style={{ ...font('body', 700), fontSize: 13, color: '#4A4558' }}>+ {firstName(s.user)}? {s.reason.replace(/^Free \w+ · /, '')}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => goPlan(p.id, 'approve')} style={[btn, { flex: 1, backgroundColor: colors.purple, boxShadow: `3px 3px 0px ${INK}` }]}><T style={{ ...font('body', 700), fontSize: 15 }}>Approve</T></Pressable>
        <Pressable accessibilityRole="button" onPress={() => goPlan(p.id, 'approve')} style={[btn, { paddingHorizontal: 16, backgroundColor: colors.paper }]}><T style={{ ...font('body', 700), fontSize: 15 }}>Edit</T></Pressable>
        <Pressable accessibilityRole="button" onPress={act(async () => { await store.api('/plans/cancel', { planId: p.id }); await store.refresh(); store.showToast('Okay, I let that one go. Nothing was sent.'); })}
          style={[btn, { paddingHorizontal: 14, backgroundColor: colors.paper }]}><T style={{ ...font('body', 700), fontSize: 15 }}>Not now</T></Pressable>
      </View>
    </View>
  );
}
