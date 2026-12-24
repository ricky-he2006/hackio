import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { OwnedItem, Place, Review, User } from '@/api/types';
import { openCrew } from '@/actions';
import { PlaceTag, Quote, useColor } from '@/components/blocks';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { friendActions, report } from '@/lib/safety';
import { CompanionTile, speciesName } from '@/components/Companion';
import { ItemGrid } from '@/components/items';
import { Av, Btn, Card, Col, Pill, Row, Score, T } from '@/components/ui';
import { ago, canPlan } from '@/lib/format';
import { openPlace } from '@/nav';
import { store } from '@/store';
import { colors, font, type } from '@/theme';

interface Profile { user: User; stats: { been: number; wantToTry: number; friends: number }; been: Place[]; wantToTry: Place[]; reviews: (Review & { author: User; place?: Place })[]; items?: OwnedItem[] }

export default function FriendProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const color = useColor();
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => { store.api<Profile>('/profile?id=' + encodeURIComponent(id)).then(setP).catch(e => store.showToast(e.message)); }, [id]);
  if (!p) return <Screen><Titlebar title="Friend profile" /><Content><T style={type.meta}>Loading…</T></Content></Screen>;
  const list = (items: Place[], label: string) => (
    <Col gap={8}>
      <T style={type.eyebrow}>{label}</T>
      {items.length ? items.slice(0, 12).map(place => (
        <Card key={place.id} pad="rowPad" row onPress={() => openPlace(place)}>
          <View style={{ flex: 1 }}><T style={[type.body15, font('body', 700)]}>{place.name}</T><T style={type.meta12}>{place.area || ''}</T></View>
          <PlaceTag p={place} />
        </Card>
      )) : <T style={type.meta}>Nothing here yet.</T>}
    </Col>
  );
  return (
    <Screen>
      <Titlebar title={p.user.name} sub={[p.user.area, p.user.fictional ? 'demo person' : ''].filter(Boolean).join(' · ')}
        right={p.user.id !== store.snap.S?.me.id ? <Pill accessibilityLabel={`More options for ${p.user.name}`} onPress={() => friendActions(p.user)}>More</Pill> : null} />
      <Content gap={16}>
        <Card bg={colors.purple} pad="pad" gap={10}>
          <Row gap={12}>
            {p.user.companion ? <CompanionTile companion={p.user.companion} catalog={store.snap.S?.catalog} size={88} /> : <Av user={p.user} size={56} bg={color(p.user)} />}
            <View style={{ flex: 1 }}>
              <T style={type.h21}>{p.user.name}</T>
              {p.user.companion ? <T style={[type.body14, font('body', 600)]}>with <T style={font('body', 700)}>{p.user.companion.name}</T> the {speciesName(p.user.companion.species)}</T> : null}
              <T style={type.meta}>{p.stats.been} Been · {p.stats.wantToTry} Want to try · {p.stats.friends} Friends</T>
            </View>
          </Row>
          {canPlan(p.user) ? <Btn variant="primary" size="h44" onPress={() => openCrew({ friends: [p.user.id] })}>Plan something together</Btn> : <T style={type.meta}>Demo profile · demo people vouch for places but can’t be invited.</T>}
        </Card>
        {p.user.companion && p.items?.length ? (
          <Card pad="pad16" gap={8}>
            <ItemGrid companion={p.user.companion} catalog={store.snap.S?.catalog || []} owned={p.items} />
          </Card>
        ) : null}
        {list(p.been, 'Been')}
        {list(p.wantToTry, 'Want to try')}
        <Col gap={8}>
          <T style={type.eyebrow}>Reviews</T>
          {p.reviews.length ? p.reviews.map(rv => (
            <Card key={rv.id} pad="pad" row gap={10} style={{ alignItems: 'flex-start' }} onLongPress={() => report(rv.photo ? 'photo' : 'take', rv.id, rv.photo ? 'take and photo' : 'take')} longPressLabel="Report">
              <Av user={rv.author} size={34} bg={color(rv.author)} />
              <View style={{ flex: 1 }}>
                <Row between><T style={[type.body14, font('body', 700), { flex: 1 }]}>{rv.place?.name || 'Place'}</T><Score value={rv.rating} /></Row>
                <Quote size={22}>“{rv.quote}”</Quote>
                <T style={type.meta12}>{rv.synthetic ? 'Demo opinion' : ago(rv.date)}</T>
              </View>
            </Card>
          )) : <T style={type.meta}>No visible reviews yet.</T>}
        </Col>
      </Content>
    </Screen>
  );
}
