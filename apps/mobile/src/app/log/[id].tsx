/** Screen 9 · Log it (rate and review a place). */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { absolute } from '@/api/client';
import type { PlaceDetail } from '@/api/types';
import { PhotoCredit, PlacePhoto, ScaleLabels, Slider } from '@/components/blocks';
import { Content, Field, Footbar, Screen, TextArea, Titlebar } from '@/components/chrome';
import { Btn, Card, Chip, Col, Pill, Row, Score, T } from '@/components/ui';
import { cap, meta, typeTag } from '@/lib/format';
import { pickReviewPhoto } from '@/lib/images';
import { back, replace } from '@/nav';
import { store, useStore, useAction } from '@/store';
import { colors, type } from '@/theme';

// Diet tags on a well-rated review let friends' agents treat that diet as confirmed (Engine.vouchedDiets).
const TAGS = ['Quiet', 'First date', 'Good for groups', 'Cheap eats', 'Great patio', 'Loud', 'Vegetarian', 'Vegan', 'Halal', 'Gluten-free'];

function initLog(p: PlaceDetail, suggested?: number) {
  if (store.ui.logs[p.id]) return;
  const mine = store.get().S?.myReviews.find(r => r.placeId === p.id);
  store.ui.logs[p.id] = {
    rating: suggested ?? mine?.rating ?? 8.5,
    tags: new Set((mine?.tags || []).filter(t => !['positive', 'mixed', 'negative', 'quick-rate', 'adventure'].includes(t)).map(cap)),
    photo: mine?.photo || null, photoData: null, removePhoto: false,
  };
  store.drafts.note = mine && !mine.tags.includes('quick-rate') ? mine.quote : '';
}

export default function LogScreen() {
  const { id, rating, reviewId } = useLocalSearchParams<{ id: string; rating?: string; reviewId?: string }>();
  useStore();
  const act = useAction();
  const [p, setP] = useState<PlaceDetail | null>(null);
  const [posting, setPosting] = useState(false);
  useEffect(() => {
    store.api<PlaceDetail>('/place?id=' + encodeURIComponent(id)).then(d => { initLog(d, rating != null ? Number(rating) : undefined); setP(d); }).catch(e => store.showToast(e.message));
  }, [id, rating]);
  const header = <Titlebar title="Log it" close variant="inline" size="t24" />;
  if (!p || !store.ui.logs[p.id]) return <Screen>{header}<Content><T style={type.meta}>Loading…</T></Content></Screen>;
  const st = store.ui.logs[p.id], tags = [...new Set([...TAGS, ...st.tags])];
  const shown = st.photoData || (!st.removePhoto && st.photo);
  const post = async () => {
    const quote = String(store.drafts.note || '').trim();
    if (quote.length < 3) { store.showToast('Add a short note for friends first.'); return; }
    setPosting(true);
    try {
      const posted = await store.api<{ id: string }>('/reviews', { reviewId, placeId: p.id, rating: st.rating, quote, tags: [...st.tags].map(t => t.toLowerCase()) });
      try {
        if (st.photoData) await store.api('/review-photo', { reviewId: posted.id, image: st.photoData });
        else if (st.removePhoto) await store.api('/review-photo', { reviewId: posted.id, remove: true });
      } catch (error: any) { store.showToast(`Posted, but the photo didn’t upload: ${error.message}`); }
      back(); delete store.drafts.note; delete store.ui.logs[p.id];
      await store.refresh();
      store.showToast('Posted. Your friends’ picks just updated.');
    } catch (e: any) { store.showToast(e.message); } finally { setPosting(false); }
  };
  return (
    <Screen>
      {/* The rating slider drags sideways; iOS 26's full-screen back swipe would steal rightward drags. Edge swipe still works. */}
      <Stack.Screen options={{ fullScreenGestureEnabled: false }} />
      {header}
      <Content gap={22}>
        <Card row gap={12} style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
          <PlacePhoto p={p} size="thumb" action={false} withPhoto />
          <View style={{ flex: 1 }}><T style={type.h18}>{p.name}</T><T style={type.meta}>{meta([typeTag(p)[0], p.area])}</T><PhotoCredit p={p} /></View>
          <Pill variant="text" onPress={() => replace('/catalog?purpose=review')}>Change</Pill>
        </Card>
        <Card radius={16} pad="pad16" sh={4} gap={14}>
          <Row between><T style={type.h21}>Your rating</T><Score value={st.rating} size="s68" /></Row>
          <Slider value={st.rating} label="Your rating" onChange={v => { st.rating = v; store.bump(); }} />
          <ScaleLabels />
        </Card>
        <Col gap={8}>
          <T style={type.fieldLabel}>Note for friends</T>
          <TextArea hand accessibilityLabel="Note for friends" style={{ height: 96 }} maxLength={2000} placeholder="What would you tell a friend?" value={store.drafts.note || ''} onChangeText={t => { store.drafts.note = t; store.bump(); }} />
        </Col>
        <Col gap={8}>
          <T style={type.fieldLabel}>Your photo</T>
          {shown ? (
            <View style={{ height: 160, borderRadius: 10, borderWidth: 2, borderColor: colors.ink, overflow: 'hidden', backgroundColor: colors.lav2 }}>
              <Image accessibilityLabel={`Your photo of ${p.name}`} source={{ uri: shown.startsWith('data:') ? shown : absolute(shown) }} style={{ width: '100%', height: '100%' }} />
            </View>
          ) : <T style={type.meta}>Optional. Add a photo from your visit; friends see it on your review.</T>}
          <Row gap={8}>
            <Pill onPress={act(async () => { const data = await pickReviewPhoto(); if (data) { st.photoData = data; st.removePhoto = false; store.bump(); } })}>{shown ? 'Change photo' : 'Add photo'}</Pill>
            {shown ? <Pill onPress={() => { st.photoData = null; st.removePhoto = true; store.bump(); }}>Remove</Pill> : null}
          </Row>
        </Col>
        <Col gap={8}>
          <T style={type.fieldLabel}>Tags</T>
          <Row wrap gap={8}>
            {tags.map(t => <Chip key={t} size="h34" pressed={st.tags.has(t)} onPress={() => { if (st.tags.has(t)) st.tags.delete(t); else st.tags.add(t); store.bump(); }}>{t}</Chip>)}
            {store.ui.newTag ? (
              <Row gap={6}>
                <Field paper accessibilityLabel="New tag" style={{ height: 34, width: 130, flex: 0, fontSize: 13 }} maxLength={30} placeholder="New tag" autoFocus value={store.drafts.newtag || ''} onChangeText={v => { store.drafts.newtag = v; store.bump(); }}
                  onSubmitEditing={() => { const t = cap(String(store.drafts.newtag || '').trim()); if (t) st.tags.add(t); delete store.drafts.newtag; store.ui.newTag = false; store.bump(); }} />
                <Chip size="h34" onPress={() => { const t = cap(String(store.drafts.newtag || '').trim()); if (t) st.tags.add(t); delete store.drafts.newtag; store.ui.newTag = false; store.bump(); }}>Add</Chip>
              </Row>
            ) : <Chip size="h34" dashed accessibilityLabel="Add a tag" onPress={() => { store.ui.newTag = true; store.bump(); }}>+ Tag</Chip>}
          </Row>
        </Col>
      </Content>
      <Footbar><Btn variant="primary" size="lg" flex disabled={posting} onPress={post}>Post to friends</Btn></Footbar>
    </Screen>
  );
}
