/** Temporary drafting chat plus the crew picker, before a plan is created. */
import { View } from 'react-native';
import { startCrew } from '@/actions';
import { AgentText, Bubble, useColor } from '@/components/blocks';
import { Composer, Content, Screen, Titlebar } from '@/components/chrome';
import { Av, Btn, Card, Chip, Col, Row, T, Thinking } from '@/components/ui';
import { firstRaw, MAIN_IDS } from '@/lib/format';
import { back } from '@/nav';
import { store, useStore, useAction } from '@/store';
import { font, type } from '@/theme';

async function sendDraft(text: string) {
  const c = store.ui.crew;
  if (!c.open || c.busy) return;
  c.busy = true; store.bump();
  try {
    const result = await store.api<{ draft: any; reply: string }>('/adventure-draft', { text, draft: { ...c.draft, query: c.query, placeId: c.placeId, friends: [...c.friends] } });
    if (store.ui.crew !== c || !c.open) return;
    c.draft = result.draft; c.query = result.draft.query; c.friends = new Set(result.draft.friends);
    c.messages!.push({ role: 'user', text }, { role: 'agent', text: result.reply });
    delete store.drafts['adventure-message'];
  } catch (error: any) { store.showToast(error.message); } finally { c.busy = false; store.bump(); }
}

export default function AdventureDraftScreen() {
  const { S } = useStore();
  const act = useAction();
  const color = useColor();
  if (!S) return null;
  const c = store.ui.crew, d = c.draft || {};
  const friends = S.friends.filter(f => MAIN_IDS.includes(f.id) && f.id !== S.me.id);
  const selected = [...c.friends];
  return (
    <Screen>
      <Titlebar title="Plan an adventure" sub="Temporary chat · only you and your agent" subMuted />
      <Content>
        <T style={type.meta}>Work out what you want here. Confirm to create the plan in your main chat. Invitations still need your approval.</T>
        {(c.messages || []).map((m, i) => (m.role === 'user' ? <Bubble key={i} text={m.text} /> : <AgentText key={i} text={m.text} />))}
        <Card pad="pad14" gap={8} accessibilityLabel="Draft details">
          <T style={type.eyebrow}>Your draft</T>
          <T>{d.date || S.defaultDate} · {d.time || '19:00'} · up to ${d.allowance ?? 25} each</T>
          <T style={type.meta}>{c.placeName || c.query}</T>
          <T style={type.meta}>Final proposed allowances round down to $5 steps.</T>
        </Card>
        {c.busy ? <Thinking text="Your agent is updating the draft…" /> : null}
        {c.open ? (
          <Col gap={12}>
            <T style={type.body15}>Who’s coming? Tap your crew{c.placeName ? <> — starting at <T style={font('body', 700)}>{c.placeName}</T></> : null}.</T>
            <Card radius={16} sh={4} gap={12} style={{ padding: 14 }}>
              <Row wrap gap={8}>
                {friends.map(f => (
                  <Chip key={f.id} size="h34" pressed={c.friends.has(f.id)} onPress={() => { if (c.friends.has(f.id)) c.friends.delete(f.id); else c.friends.add(f.id); store.bump(); }} style={{ gap: 6, paddingLeft: 6, paddingRight: 12 }}>
                    <Av user={f} size={22} bg={color(f)} />
                    {` ${firstRaw(f)}`}
                  </Chip>
                ))}
              </Row>
              <Row gap={8}>
                <Btn variant="primary" size="h50" flex onPress={act(startCrew)} disabled={!selected.length || c.busy} accessibilityHint={selected.length ? 'Start the plan' : 'Pick at least one friend'}>Confirm & move to chat</Btn>
                <Btn size="h50" fit onPress={() => { store.ui.crew = { open: false, friends: new Set() }; delete store.drafts['adventure-message']; back(); }}>Discard</Btn>
              </Row>
              <T style={type.meta}>You pick the people — agents never add or remove anyone. Each friend’s budget and calendar stay with their own agent.</T>
            </Card>
          </Col>
        ) : null}
        <View />
      </Content>
      <Composer last label="Talk about this adventure" value={store.drafts['adventure-message'] || ''} onChangeText={t => { store.drafts['adventure-message'] = t; store.bump(); }} onSend={act(async () => { const t = (store.drafts['adventure-message'] || '').trim(); if (t) await sendDraft(t); })} disabled={c.busy || !c.open} placeholder="Friday, pizza, under $20…" />
    </Screen>
  );
}
