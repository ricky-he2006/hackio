/** Domain blocks shared by several screens: place photos, plan cards, chat messages, review cards, the rating slider. */
import { useRef, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { absolute } from '@/api/client';
import type { ChatMessage, FeedReview, Match, Opportunity, Option, Place, Plan, Recommendation, User } from '@/api/types';
import { planRoute, ago, colorOf, distance, dparts, firstRaw, group, hoursLabel, initials, lastEntry, meta, names, partOfDay, price, scoreText, shortGap, STATUS_TILT, status, statusLine, stops, t12, typeTag, WORDS, canPlan } from '@/lib/format';
import { goPlace, goPlan, goThread, openPlace } from '@/nav';
import { report } from '@/lib/safety';
import { CompanionLine, ProposedCard } from './holds';
import { store, useStore } from '@/store';
import { colors, font, quoteSizes, scoreColor, shadow, type } from '@/theme';
import { Ball, Field, SendButton } from './chrome';
import { BookmarkIcon, CheckIcon, CommentIcon, HeartIcon } from './icons';
import { Av, AvStack, Btn, Card, CheckRow, Col, CounterRow, Grow, LabelPill, Pill, Row, Score, SpinRow, Sticker, T, TypeTag, DashedTop } from './ui';

export const useColor = () => {
  const { S } = useStore();
  return (u?: User | null) => colorOf(u, S?.me);
};
export const useNameOf = () => {
  const { S } = useStore();
  return (u?: User | null) => (S && u?.id === S.me.id ? 'You' : firstRaw(u));
};
export const Quote = ({ children, size, style }: { children: ReactNode; size?: keyof typeof quoteSizes; style?: object }) => (
  <T style={[type.quote, size ? { fontSize: size, lineHeight: quoteSizes[size] } : null, style]}>{children}</T>
);
export const PlaceTag = ({ p }: { p: Place }) => { const [label, bg] = typeTag(p); return <TypeTag label={label} bg={bg} />; };

/* ---------------- Place photos ---------------- */
type PhotoSize = 'big' | 'thumb' | 'cover' | 't72' | 't56';
const SIZES: Record<Exclude<PhotoSize, 'big'>, ViewStyle> = {
  thumb: { width: 52, height: 52, borderRadius: 8 },
  cover: { width: 64, height: 64, borderRadius: 6, backgroundColor: colors.lav4 },
  t72: { width: 72, height: 72, borderRadius: 12 },
  t56: { width: 56, height: 56, borderRadius: 10 },
};
const OSM_ZOOM = 16;
/** A 3×3 grid of OpenStreetMap tiles centred on the venue, like mapSnip() on the web. */
function MapSnip({ p, small }: { p: Place; small: boolean }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || !p.lat) return null;
  const size = 2 ** OSM_ZOOM * 256, rad = (p.lat! * Math.PI) / 180;
  const x = ((p.lon! + 180) / 360) * size, y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * size, tx = Math.floor(x / 256), ty = Math.floor(y / 256);
  const tiles = [];
  if (box) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
    tiles.push(<Image key={`${dx}${dy}`} source={{ uri: `https://tile.openstreetmap.org/${OSM_ZOOM}/${tx + dx}/${ty + dy}.png` }} style={{ position: 'absolute', width: 256, height: 256, left: box.w / 2 + Math.round((tx + dx) * 256 - x), top: box.h / 2 + Math.round((ty + dy) * 256 - y) }} />);
  return (
    <View accessibilityElementsHidden style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.lav2 }} onLayout={e => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {tiles}
      <View style={{ position: 'absolute', left: '50%', top: '50%', width: 16, height: 16, marginLeft: -8, marginTop: -8, borderRadius: 8, backgroundColor: colors.coral, borderWidth: 2, borderColor: colors.ink, boxShadow: '0px 0px 0px 3px rgba(255,255,255,.85)' }} />
      {small ? null : <View style={{ position: 'absolute', right: 4, bottom: 3, backgroundColor: 'rgba(255,253,247,.85)', paddingHorizontal: 4, borderRadius: 4 }}><T style={{ ...font('body', 600), fontSize: 9, lineHeight: 12, color: colors.muted2 }}>© OpenStreetMap</T></View>}
    </View>
  );
}
const Initials = ({ name, fs }: { name: string; fs: number }) => <T style={{ ...font('display', 800, fs), fontSize: fs, opacity: 0.28, letterSpacing: -0.6 }}>{initials(name)}</T>;
/**
 * photo() from the web app: a Google photo when the server has a Places key (fetched lazily), without a key an OSM map
 * snippet, otherwise the venue's initials on lavender.
 */
export function PlacePhoto({ p, size = 'big', style, action = true, withPhoto = size === 'big' }: { p: Place; size?: PhotoSize; style?: StyleProp<ViewStyle>; action?: boolean; withPhoto?: boolean }) {
  const { S } = useStore();
  const small = size !== 'big';
  const fs = small ? (size === 'cover' ? 22 : 20) : 34;
  let inner: ReactNode;
  // Google's terms don't allow its Places photos beside another company's map, so with photos on there is no OSM map.
  if (!(withPhoto && S?.media && p.provenance !== 'Added by a user')) inner = S?.media ? <Initials name={p.name} fs={fs} /> : <MapSnip p={p} small={small} />;
  else {
    store.requestMedia(p.id);
    const m = store.media.get(p.id);
    inner = m == null ? <Initials name={p.name} fs={fs} /> : m.photo ? (
      <>
        <Image source={{ uri: absolute(m.photo) }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
        {!small && m.attribution ? <View style={{ position: 'absolute', left: 4, bottom: 3, backgroundColor: 'rgba(255,253,247,.85)', paddingHorizontal: 4, borderRadius: 4 }}><T style={{ ...font('body', 600), fontSize: 9, lineHeight: 12, color: colors.muted2 }}>Photo: {m.attribution} · Google</T></View> : null}
      </>
    ) : <Initials name={p.name} fs={fs} />;
  }
  const hasMap = Number.isFinite(p.lat) && !!p.lat;
  const body = (
    <>
      {!(withPhoto && S?.media) && !hasMap ? <Initials name={p.name} fs={fs} /> : inner}
    </>
  );
  const boxStyle: StyleProp<ViewStyle> = [{ position: 'relative', borderRadius: 10, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.lav2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }, small ? SIZES[size as Exclude<PhotoSize, 'big'>] : null, style];
  return action ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${p.name}`} onPress={() => openPlace(p)} style={boxStyle}>{body}</Pressable> : <View accessibilityElementsHidden style={boxStyle}>{body}</View>;
}
/** The one-line Google photographer credit cards print under a thumbnail. */
export function PhotoCredit({ p }: { p: Place }) {
  const m = store.media.get(p.id);
  return m?.photo && m.attribution ? <T style={type.meta12}>Photo: {m.attribution} · Google</T> : null;
}

/* ---------------- Route ---------------- */
export function RouteList({ o, rail = true, actions = false, party = 1 }: { o: Option; rail?: boolean; actions?: boolean; party?: number }) {
  const list = stops(o);
  if (!rail) return (
    <Col gap={8}>
      {list.map(s => <Row key={s.label} base gap={12}><T style={[type.meta, { width: 40 }]}>{t12(s.time, false)}</T><T style={{ ...font('body', 700), fontSize: 17, lineHeight: 24, flex: 1 }}>{s.label}</T></Row>)}
    </Col>
  );
  return (
    <View accessibilityLabel="Route">
      {list.map((s, i) => {
        const last = i === list.length - 1;
        return (
          <View key={s.label} style={{ flexDirection: 'row', gap: 12 }}>
            {last && list.length > 1 ? (
              <View style={{ width: 24, alignItems: 'center' }}><Ball size={26} /></View>
            ) : (
              <View style={{ width: 24, alignItems: 'center' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.purple }} />
                {last ? null : <View style={{ flex: 1, minHeight: 24, borderLeftWidth: 2.5, borderStyle: 'dashed', borderColor: colors.ink }} />}
              </View>
            )}
            <View style={[{ paddingBottom: last ? 0 : 14, flex: 1, minWidth: 0 }, actions && { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }]}>
              <Grow>
                <T style={type.meta}>{t12(s.time, false)}{actions ? ` · ${i === 0 ? `Table for ${party}` : `${party} going`}` : ''}</T>
                {actions ? <T accessibilityRole="link" onPress={() => openPlace(s.place)} style={{ ...font('body', 700), fontSize: 16, lineHeight: 22 }}>{s.label}</T> : <T style={{ ...font('body', 700), fontSize: 17, lineHeight: 24 }}>{s.label}</T>}
              </Grow>
              {actions ? (i === 0 ? <Pill onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.place.name} ${s.place.address || 'Columbus, OH'}`)}`)}>Directions</Pill> : <Pill onPress={() => goPlace(s.place.id)}>Tickets</Pill>) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ---------------- Adventure cards ---------------- */
export function Stub({ date, bg, gray, big }: { date: string; bg: string; gray?: boolean; big?: boolean }) {
  const d = dparts(date), c = gray ? colors.muted2 : colors.ink;
  return (
    <View style={[{ width: big ? 80 : 60, flexShrink: 0, backgroundColor: bg, borderRightWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, borderTopLeftRadius: big ? 0 : 12, borderBottomLeftRadius: big ? 0 : 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 }]}>
      <T style={{ ...font('body', 700), fontSize: big ? 12 : 11, lineHeight: big ? 16 : 14, letterSpacing: 0.44, color: c }}>{d.w}</T>
      <T style={{ ...font('display', 800, big ? 34 : 26), fontSize: big ? 34 : 26, lineHeight: big ? 38 : 30, color: c }}>{d.d}</T>
      <T style={{ ...font('body', 700), fontSize: big ? 12 : 11, lineHeight: big ? 16 : 14, letterSpacing: 0.44, color: c }}>{d.m}</T>
    </View>
  );
}
export function AdvCard({ p }: { p: Plan }) {
  const { S } = useStore();
  const color = useColor();
  const st = status(p), cancelled = st.key === 'cancelled';
  const route = cancelled ? 'Cancelled' : `${p.option.place.name}${p.option.activity ? ` → ${p.option.activity.name}` : ''} · ${t12(p.option.time, false)}`;
  return (
    <Pressable accessibilityRole="button" onPress={() => openPlanById(p.id)} style={[{ position: 'relative', flexDirection: 'row', backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, width: '100%' }, st.key === 'ok' && shadow(4)]}>
      <Stub date={p.option.date} bg={st.bg} gray={cancelled} />
      <View style={{ flex: 1, minWidth: 0, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 10, gap: 2 }}>
        <T style={[{ ...font('display', 700, 18), fontSize: 18, lineHeight: 22 }, cancelled && { color: colors.muted, textDecorationLine: 'line-through' }]}>{p.title}</T>
        <T style={type.meta}>{route}</T>
        <Row gap={8} style={{ marginTop: 6 }}><AvStack users={p.participants} size={24} overlap={-7} colorFor={color} /><T style={type.meta12}>{S ? statusLine(p, S.me) : ''}</T></Row>
      </View>
      <Sticker text={st.label} tone={st.tone} tilt={STATUS_TILT[st.key]} />
    </Pressable>
  );
}
export function openPlanById(id: string) {
  const p = store.get().S?.plans.find(x => x.id === id);
  if (!p) return;
  goPlan(id, planRoute(p));
}
export function RoundingCard({ p }: { p: Plan }) {
  const { S } = useStore();
  if (!S) return null;
  const invitees = p.participants.filter(u => u.id !== S.me.id), d = dparts(p.option.date);
  const done = invitees.filter(u => ['accept', 'checked'].includes(lastEntry(p, u.id)?.type || '')).length;
  const ready = p.state === 'awaiting_approval', stuck = p.state === 'needs_decision';
  return (
    <Card pad="pad14" sh={4} gap={8}>
      <Row between><T style={type.eyebrow}>{ready ? 'Your party is ready' : stuck ? 'Your call' : 'Rounding up your party'}</T><T style={type.meta}>{done} of {invitees.length}</T></Row>
      {invitees.map(u => {
        const last = lastEntry(p, u.id), n = firstRaw(u);
        return <View key={u.id}>{last?.type === 'checked' ? <CheckRow>{`${n}: checked privately`}</CheckRow> : last?.type === 'accept' ? <CheckRow>{`${n} is free ${d.long} ${partOfDay(p.option.time)}`}</CheckRow> : last?.type === 'counter' ? <CounterRow>{`${n} asked for another option`}</CounterRow> : <SpinRow>{`Asking ${n}…`}</SpinRow>}</View>;
      })}
      {stuck ? <T style={type.body14}>{p.issue || ''}</T> : null}
      <T accessibilityRole="link" onPress={() => goPlan(p.id, ready ? (p.hasPendingChange ? 'changed' : 'approve') : 'working')} style={[type.link, { alignSelf: 'flex-start', marginTop: 2 }]}>{ready ? 'See the route' : 'See details'}</T>
    </Card>
  );
}
export function PlanAttachment({ p }: { p: Plan }) {
  // A fresh proposal is a hold waiting for the host: the PROPOSED card (Chat mock).
  if (p.isHost && p.state === 'awaiting_approval' && !p.hasPendingChange) return <ProposedCard p={p} />;
  if (p.isHost && ['negotiating', 'awaiting_approval', 'needs_decision'].includes(p.state) && !p.hasPendingChange) return <RoundingCard p={p} />;
  return <AdvCard p={p} />;
}

/* ---------------- Recommendation cards ---------------- */
function PlaceTitle({ p }: { p: Place }) {
  return <T accessibilityRole="link" onPress={() => openPlace(p)} style={type.h19}>{p.name}</T>;
}
export function RecCard({ rec, big }: { rec: Recommendation; big: boolean }) {
  const nameOf = useNameOf(), color = useColor();
  const p = rec.place, q = rec.reviews[0], who = names(rec.reviews.map(r => nameOf(r.author)));
  const metaLine = meta([distance(p), hoursLabel(p), price(p)]) || meta([typeTag(p)[0], p.area]);
  const gaps = (rec.unmatched || []).map(shortGap).filter(Boolean);
  const unmatched = gaps.length ? <T style={type.meta12}>Not confirmed yet: {gaps.join(', ')}</T> : null;
  const because = rec.tasteReason ? <T style={[type.meta12, font('body', 700), { color: colors.ink }]}>{rec.tasteReason}</T> : null;
  if (!big) return (
    <Card pad="pad" sh={4} row gap={12} style={{ alignItems: 'flex-start' }}>
      <PlacePhoto p={p} size="t72" withPhoto />
      <Col gap={4} style={{ flex: 1, minWidth: 0 }}>
        <View><PlaceTitle p={p} /><T style={[type.meta, { marginTop: 2 }]}>{metaLine}</T></View>
        {q ? <Quote>“{q.quote}” <T style={{ ...font('body', 600), fontSize: 13, color: colors.muted }}>{nameOf(q.author)}</T></Quote> : null}
        {because}{unmatched}<PhotoCredit p={p} />
      </Col>
    </Card>
  );
  return (
    <Card pad="pad" sh={4} gap={8}>
      <PlacePhoto p={p} style={{ height: 104 }} withPhoto />
      <Sticker text={`Vouched ×${rec.votes}`} tone="coral" lg tilt={4} style={{ top: 20, right: 20, paddingVertical: 4 }} />
      <View><T accessibilityRole="link" onPress={() => openPlace(p)} style={type.h21}>{p.name}</T><T style={[type.meta, { marginTop: 2 }]}>{metaLine}</T></View>
      {q ? <Quote size={26}>“{q.quote}”</Quote> : null}
      <Row gap={8}><AvStack users={rec.reviews.map(r => r.author)} size={30} colorFor={color} /><T style={[type.body14, font('body', 600), { flex: 1 }]}>{who}</T></Row>
      {because}{unmatched}
    </Card>
  );
}
export function UnvouchedCard({ p }: { p: Place }) {
  return (
    <Card pad="pad" sh={4} row gap={12} style={{ alignItems: 'flex-start' }}>
      <PlacePhoto p={p} size="t72" withPhoto />
      <Col gap={4} style={{ flex: 1, minWidth: 0 }}>
        <View><PlaceTitle p={p} /><T style={[type.meta, { marginTop: 2 }]}>{meta([distance(p), hoursLabel(p)]) || p.area || ''}</T></View>
        <LabelPill>Not vouched by friends yet</LabelPill>
        <PhotoCredit p={p} />
      </Col>
    </Card>
  );
}

/* ---------------- Match + proactive ---------------- */
export function MatchCard({ m, onPlan, onDismiss }: { m: Match; onPlan: () => void; onDismiss: () => void }) {
  const { S } = useStore();
  const nameOf = useNameOf(), color = useColor();
  if (!S) return null;
  const members = [S.me as User, ...m.friends], p = m.place, count = members.length;
  const plannable = ['Eat & Drink', 'Places', 'Live Events'].includes(group(p)) && m.friends.some(f => canPlan(f) && !f.fictional);
  const when = m.window ? `, and ${count > 2 ? 'everyone’s' : 'you’re both'} free ${dparts(m.window.date).long} ${partOfDay(m.window.time)}` : '';
  return (
    <Col gap={12}>
      <T style={type.body15}>Good timing: {count > 2 ? `${WORDS[count] || count} of you want` : `you and ${firstRaw(m.friends[0])} both want`} to try the same spot{when}.</T>
      <Card radius={16} sh={5} gap={12} style={{ padding: 14 }}>
        <Sticker text="It’s a match" tone="yellow" tilt={4} style={{ top: -12, right: 14, paddingVertical: 3 }} />
        <Row gap={12}>
          <PlacePhoto p={p} size="t72" withPhoto />
          <Grow>
            <T accessibilityRole="link" onPress={() => openPlace(p)} style={type.h21}>{p.name}</T>
            <Row gap={6} style={{ marginTop: 2 }}><PlaceTag p={p} /><T style={type.meta}>{meta([p.area, price(p)])}</T></Row>
            <PhotoCredit p={p} />
          </Grow>
        </Row>
        <DashedTop>
          <T style={type.eyebrow}>On everyone’s want to try</T>
          <Row gap={10}><AvStack users={members} size={34} colorFor={color} /><T style={[type.body14, font('body', 600), { flex: 1 }]}>{names(members.map(nameOf))}</T></Row>
          {m.window ? <CheckRow>{m.window.text}</CheckRow> : <SpinRow>No shared free time this weekend yet</SpinRow>}
          {m.rating ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <CheckIcon />
              <T style={[type.body14, { flex: 1 }]}>{firstRaw(m.rating.author)} rated it {m.rating.rating.toFixed(1)}: <Quote size={20}>“{m.rating.quote.length > 48 ? m.rating.quote.slice(0, 46) + '…' : m.rating.quote}”</Quote></T>
            </View>
          ) : null}
        </DashedTop>
        <Row gap={8}>
          <Btn variant="primary" size="h50" flex onPress={onPlan} disabled={!plannable} accessibilityHint={plannable ? undefined : 'Planning works with your prepared friends'}>Plan it</Btn>
          <Btn size="h50" fit onPress={onDismiss}>Not now</Btn>
        </Row>
      </Card>
      <T style={type.meta}>Only shared because {count > 2 ? `all ${WORDS[count] || count}` : 'both'} of you saved it. Free times come from each person’s agent, not their calendars.</T>
    </Col>
  );
}
export function ProactiveCard({ o, onRespond, onStart }: { o: Opportunity; onRespond: (r: 'accepted' | 'deferred' | 'declined') => void; onStart: () => void }) {
  const accepted = o.interestStatus === 'accepted', deferred = o.interestStatus === 'deferred', ready = o.status === 'consented';
  return (
    <Card bg={colors.lav1} pad="pad14" sh={5} gap={10}>
      <T style={type.eyebrow}>A private group idea</T>
      <Row gap={12}>
        <Grow><T style={type.h21}>{o.venue.name}</T><T style={type.meta}>{o.venue.area || 'Columbus'} · {o.eligibleParticipantCount} possible people</T></Grow>
        <PlacePhoto p={o.venue} size="t56" withPhoto />
      </Row>
      <T style={type.body14}>{ready ? 'Everyone is interested. Your agents can now look for a time that works.' : accepted ? 'Nice. I’ll wait for the other agents before checking times.' : deferred ? 'I’ll leave this here and won’t keep nudging you.' : 'Some friends may be interested in this place too. Want me to explore a group outing?'}</T>
      {ready ? (o.isOrganizer ? <Btn variant="primary" size="h44" onPress={onStart}>Check times privately</Btn> : <CheckRow>Everyone is interested</CheckRow>)
        : accepted ? <CheckRow>You’re interested</CheckRow>
        : (
          <Row gap={8}>
            <Btn variant="primary" size="h44" flex onPress={() => onRespond('accepted')}>I’m down</Btn>
            <Btn size="h44" flex onPress={() => onRespond('deferred')}>Maybe later</Btn>
            <Btn size="h44" flex onPress={() => onRespond('declined')}>Not interested</Btn>
          </Row>
        )}
    </Card>
  );
}

/* ---------------- Chat messages ---------------- */
export const Bubble = ({ text }: { text: string }) => (
  <View style={{ alignSelf: 'flex-end', maxWidth: '80%', backgroundColor: colors.purple, borderWidth: 2, borderColor: colors.ink, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomRightRadius: 4, borderBottomLeftRadius: 18, paddingVertical: 10, paddingHorizontal: 14 }}>
    <T style={type.body15}>{text}</T>
  </View>
);
export const AgentText = ({ text }: { text: string }) => <T style={type.body15}>{text}</T>;

export interface MessageHandlers {
  onCrewPick?: (m: ChatMessage) => void;
  onMemory?: (save: boolean) => void;
  onForget?: (id: string) => void;
  onLog?: (placeId: string, rating?: number) => void;
}
export function Message({ m, isLatestForPlan, isLast, h }: { m: ChatMessage; isLatestForPlan: boolean; isLast: boolean; h: MessageHandlers }) {
  const { S } = useStore();
  const color = useColor();
  if (!S) return null;
  if (m.role === 'user') return <Bubble text={m.text} />;
  let extra: ReactNode = null;
  const plan = m.planId ? S.plans.find(p => p.id === m.planId) : undefined;
  if (m.kind === 'recommendations') {
    const picks = (m.picks || []).slice(0, 3);
    extra = picks.length ? picks.map((r, i) => <RecCard key={r.place.id} rec={r} big={i === 0} />) : (m.unvouched || []).map(p => <UnvouchedCard key={p.id} p={p} />);
  }
  if (m.kind === 'planStart') extra = (
    <>
      <Row wrap gap={8}>{(m.friends || []).map(u => <View key={u.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingLeft: 4, paddingRight: 14, borderWidth: 2, borderColor: colors.ink, borderRadius: 999, backgroundColor: colors.paper }}><Av user={u} size={28} bg={color(u)} /><T style={{ ...font('body', 700), fontSize: 14 }}>{firstRaw(u)}</T></View>)}</Row>
      <AgentText text="Rounding them up now. Nothing goes out until you say go." />
      {plan && isLatestForPlan ? <PlanAttachment p={plan} /> : null}
    </>
  );
  if (m.kind === 'plan' && plan && isLatestForPlan) extra = <PlanAttachment p={plan} />;
  if (m.kind === 'planDraft' && isLast && !store.ui.crew.open) extra = <Btn variant="primary" size="h48" onPress={() => h.onCrewPick?.(m)}>Pick your crew</Btn>;
  if (m.kind === 'memoryPrompt' && S.me.pendingMemory?.id === m.pendingId) extra = (
    <Card pad="pad" gap={8}><T style={type.eyebrow}>Your call, always</T><Row gap={8}><Pill variant="primary" onPress={() => h.onMemory?.(true)}>Save to memory</Pill><Pill onPress={() => h.onMemory?.(false)}>Just this time</Pill></Row></Card>
  );
  if (m.kind === 'memories') extra = S.me.private.memories.map(mem => (
    <Card key={mem.id} pad="rowPad" row gap={10}><T style={[type.body14, { flex: 1 }]}>{mem.text}</T><Pill onPress={() => h.onForget?.(mem.id)}>Forget</Pill></Card>
  ));
  if (m.kind === 'reviewDraft' && m.placeId) extra = <Btn variant="primary" size="h48" onPress={() => h.onLog?.(m.placeId!, m.rating)}>Log it</Btn>;
  if (m.kind === 'threadLink') {
    const t = (S.threads || []).find(x => x.id === m.planId);
    // A proposal waiting for the host shows right in the main chat (Chat mock); otherwise, a way into the adventure's chat.
    if (plan && plan.isHost && plan.state === 'awaiting_approval' && !plan.hasPendingChange && isLatestForPlan) extra = <><ProposedCard p={plan} />{t ? <T accessibilityRole="link" onPress={() => goThread(t.id)} style={[type.link, { marginLeft: 44 }]}>{`Open ${t.title} chat`}</T> : null}</>;
    else if (t) extra = <Btn variant="primary" size="h48" style={{ alignSelf: 'flex-start' }} onPress={() => goThread(t.id)}>{`Open ${t.title} chat`}</Btn>;
  }
  if (m.kind === 'review' && m.placeId) extra = <LabelPill onPress={() => goPlace(m.placeId!)}>See what friends say</LabelPill>;
  return <Col gap={12}><CompanionLine text={m.text} />{extra}</Col>;
}
export function latestByPlan(messages: ChatMessage[]) {
  const latest: Record<string, number> = {};
  messages.forEach((m, i) => { if (m.planId) latest[m.planId] = i; });
  return latest;
}

/* ---------------- Feed ---------------- */
export function ReviewPhoto({ r, height, cover }: { r: FeedReview; height?: number; cover?: boolean }) {
  const nameOf = useNameOf();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${r.place.name}`} onPress={() => openPlace(r.place)} style={[{ borderRadius: 10, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.lav2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }, cover ? { width: 64, height: 64, borderRadius: 6, backgroundColor: colors.lav4 } : { height }]}>
      {r.photo ? <Image accessibilityLabel={`${nameOf(r.author)}’s photo at ${r.place.name}`} source={{ uri: absolute(r.photo) }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : <Initials name={r.place.name} fs={cover ? 22 : 34} />}
    </Pressable>
  );
}
export function FeedCard({ r, onLike, onSave, onToggleComments, onComment }: { r: FeedReview; onLike: () => void; onSave: () => void; onToggleComments: () => void; onComment: (text: string) => Promise<void> }) {
  const { S } = useStore();
  const nameOf = useNameOf(), color = useColor();
  if (!S) return null;
  const p = r.place, media = ['Music', 'Movies & TV', 'Books', 'Products'].includes(p.category), saved = S.me.saved.includes(p.id), liked = r.likes.includes(S.me.id), open = store.ui.comments.has(r.id);
  const key = 'c-' + r.id;
  return (
    <Card pad="pad" sh={4} gap={10} longPressLabel="Report" onLongPress={r.userId === S.me.id ? undefined : () => report(r.photo ? 'photo' : 'take', r.id, r.photo ? 'take and photo' : 'take')}>
      <Row gap={10}>
        <Av user={r.author} size={36} bg={color(r.author)} />
        <Grow>
          <T style={type.body14}><T style={font('body', 700)}>{nameOf(r.author)}</T> rated <T accessibilityRole="link" onPress={() => openPlace(p)} style={font('body', 700)}>{p.name}</T></T>
          <T style={type.meta12}>{meta([typeTag(p)[0], p.area, ago(r.date), r.synthetic ? 'demo' : ''])}</T>
        </Grow>
        <Score value={r.rating} />
      </Row>
      {media ? <Row gap={12}><ReviewPhoto r={r} cover /><Quote size={25} style={{ flex: 1 }}>“{r.quote}”</Quote></Row> : <><ReviewPhoto r={r} height={r.photo ? 180 : 120} /><Quote size={25}>“{r.quote}”</Quote></>}
      <Row gap={4}>
        <Pill variant="ghost" size="h36" onPress={onLike} accessibilityLabel={`Like, ${r.likes.length} likes`} accessibilityState={{ selected: liked }}><HeartIcon on={liked} />{String(r.likes.length)}</Pill>
        <Pill variant="ghost" size="h36" onPress={onToggleComments} accessibilityLabel={`Comments, ${r.comments.length}`} accessibilityState={{ expanded: open }}><CommentIcon />{String(r.comments.length)}</Pill>
        <Pill size="h36" style={{ marginLeft: 'auto' }} onPress={onSave} accessibilityState={{ selected: saved }}><BookmarkIcon on={saved} />{saved ? 'Saved' : media ? 'Save' : 'Want to try'}</Pill>
      </Row>
      {open ? (
        <View style={{ gap: 8, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, paddingTop: 10 }}>
          {r.comments.length ? r.comments.map(c => <T key={c.id} style={{ fontSize: 14, lineHeight: 20 }} onLongPress={c.author.id === S.me.id ? undefined : () => report('comment', c.id, 'comment')} accessibilityActions={c.author.id === S.me.id ? undefined : [{ name: 'longpress', label: 'Report' }]} onAccessibilityAction={() => report('comment', c.id, 'comment')}><T style={font('body', 700)}>{nameOf(c.author)}</T> {c.text}</T>) : <T style={type.meta}>No comments yet.</T>}
          <Row gap={8}>
            <Field paper style={{ height: 40 }} maxLength={300} placeholder="Add a comment" accessibilityLabel="Add a comment" value={store.drafts[key] || ''} onChangeText={t => { store.drafts[key] = t; store.bump(); }} />
            <SendButton size={40} label="Post comment" onPress={() => { const text = (store.drafts[key] || '').trim(); if (text) void onComment(text).then(() => { delete store.drafts[key]; store.bump(); }); }} />
          </Row>
        </View>
      ) : null}
    </Card>
  );
}
export function SavesCard({ s }: { s: { author: User; at: string; places: Place[] } }) {
  const color = useColor();
  return (
    <Card pad="pad" gap={10}>
      <Row gap={10}>
        <Av user={s.author} size={36} bg={color(s.author)} />
        <View style={{ flex: 1 }}>
          <T style={type.body14}><T style={font('body', 700)}>{firstRaw(s.author)}</T> added {s.places.length === 1 ? 'a spot' : `${s.places.length} spots`} to <T style={font('body', 700)}>Want to try</T></T>
          <T style={type.meta12}>{ago(s.at)}</T>
        </View>
      </Row>
      <Row wrap gap={8}>{s.places.map(p => <LabelPill key={p.id} onPress={() => openPlace(p)}>{p.name}</LabelPill>)}</Row>
    </Card>
  );
}

/* ---------------- Rating slider ---------------- */
/** `.slider`: 0–10 in 0.5 steps, a custom track with the thumb on top. */
export function Slider({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [width, setWidth] = useState(0);
  // Page x of the touch overlay's left edge, taken at grant. On iOS, `locationX` during a move is relative to
  // whichever view is under the finger, so moves are measured from `pageX` instead.
  const origin = useRef(0);
  const set = (x: number) => { const v = Math.max(0, Math.min(10, Math.round((x / Math.max(1, width)) * 20) / 2)); if (v !== value) onChange(v); };
  const c = scoreColor(value);
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 10, now: value, text: scoreText(value) }}
      onAccessibilityAction={e => onChange(Math.max(0, Math.min(10, value + (e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5))))}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      style={{ height: 32, marginHorizontal: 14 }}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
    >
      <View style={{ position: 'absolute', left: -14, right: -14, top: 8, height: 16, borderWidth: 2, borderColor: colors.ink, borderRadius: 999, backgroundColor: colors.white }} />
      <View style={{ position: 'absolute', top: 10, left: -12, height: 12, borderTopLeftRadius: 999, borderBottomLeftRadius: 999, backgroundColor: c, width: (width * value) / 10 + 12 }} />
      <View style={{ position: 'absolute', top: 2, width: 28, height: 28, marginLeft: -14, borderWidth: 2, borderColor: colors.ink, borderRadius: 999, backgroundColor: c, left: (width * value) / 10, ...shadow(2) }} />
      <View onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={e => { origin.current = e.nativeEvent.pageX - e.nativeEvent.locationX; set(e.nativeEvent.locationX - 14); }} onResponderMove={e => set(e.nativeEvent.pageX - origin.current - 14)} style={{ position: 'absolute', left: -14, right: -14, top: 0, bottom: 0 }} />
    </View>
  );
}
export const ScaleLabels = () => (
  <Row between>{['0 · Skip it', '5 · Fine', '10 · Go now'].map(s => <T key={s} style={{ ...font('body', 600), fontSize: 12, lineHeight: 16, color: colors.muted }}>{s}</T>)}</Row>
);
