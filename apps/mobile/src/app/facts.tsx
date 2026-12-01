/** Venue details: Google listing facts, or grounded web lookup. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import type { Facts } from '@/api/types';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { Col, Pill, Row, Sticker, T, Thinking } from '@/components/ui';
import { ampm, dparts } from '@/lib/format';
import { store, useStore } from '@/store';
import { type } from '@/theme';

const safe = (url?: string) => { try { const u = new URL(String(url)); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; } catch { return null; } };
const open = (url?: string) => { const u = safe(url); if (u) void Linking.openURL(u); };

export default function FactsScreen() {
  const { placeId, planId } = useLocalSearchParams<{ placeId?: string; planId?: string }>();
  const { S } = useStore();
  const [f, setF] = useState<Facts | null>(null);
  useEffect(() => {
    const plan = planId ? S?.plans.find(p => p.id === planId) : null;
    store.api<Facts>('/facts', plan ? { placeId: plan.option.place.id, date: plan.option.date, time: plan.option.time } : { placeId, date: S?.defaultDate, time: '19:00' }).then(setF).catch(e => store.showToast(e.message));
  }, [placeId, planId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (f?.provider === 'google') {
    const when = f.date ? `${dparts(f.date).long} at ${ampm(f.time!)}` : '';
    const hours = String(f.hours || '').split('\n').filter(Boolean);
    const phone = String(f.phone || '').replace(/[^\d+]/g, '');
    return (
      <Screen>
        <Titlebar title="Venue details" size="t30" />
        <Content gap={16}>
          <Row gap={10}>
            {f.open === true ? <Sticker isStatic text="Open then" tone="green" /> : f.open === false ? <Sticker isStatic text="Closed then" tone="coral" /> : <Sticker isStatic text="Hours not listed" tone="yellow" />}
            {when ? <T style={type.meta}>{when}</T> : null}
          </Row>
          <T style={type.body15}>{f.summary}</T>
          {hours.length ? <Col gap={6}><T style={type.eyebrow}>Opening hours</T><Col gap={4}>{hours.map(h => <T key={h} style={type.body14}>{h}</T>)}</Col></Col> : null}
          {f.price != null ? <Col gap={6}><T style={type.eyebrow}>Price</T><T style={type.body14}>${f.price}{f.priceHigh != null ? `–${f.priceHigh}` : '+'} per person</T></Col> : null}
          <Row wrap gap={8}>
            {f.website ? <Pill onPress={() => open(f.website)}>Website ↗︎</Pill> : null}
            {phone ? <Pill onPress={() => Linking.openURL(`tel:${phone}`)}>{`Call ${f.phone}`}</Pill> : null}
            {(f.sources || []).map(s => <Pill key={s.url} onPress={() => open(s.url)}>{`${s.title} ↗︎`}</Pill>)}
          </Row>
          <T style={type.meta12}>Details from Google Maps · checked {new Date(f.checkedAt!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Hours can change; confirm with the venue for holidays.</T>
        </Content>
      </Screen>
    );
  }
  return (
    <Screen>
      <Titlebar title="Venue details" size="t30" />
      <Content>
        {!f ? <Thinking text="Checking hours, prices and menu options…" /> : (
          <>
            <Sticker isStatic text={f.status === 'sourced' ? 'Sources found' : 'Not verified'} tone={f.status === 'sourced' ? 'green' : 'yellow'} />
            <T style={type.body15}>{f.summary || 'No live details yet.'}</T>
            {f.checkedAt ? <T style={type.meta}>Checked {new Date(f.checkedAt).toLocaleTimeString()}</T> : null}
            <View style={{ gap: 8 }}>{(f.sources || []).map(s => <T key={s.url} accessibilityRole="link" style={type.link} onPress={() => open(s.url)}>{s.title} ↗︎</T>)}</View>
          </>
        )}
      </Content>
    </Screen>
  );
}
