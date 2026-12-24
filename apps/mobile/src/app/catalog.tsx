/** Catalog search (Log → Change, Feed → search). */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Place } from '@/api/types';
import { PhotoCredit, PlacePhoto, PlaceTag } from '@/components/blocks';
import { Content, Screen, Search, Titlebar } from '@/components/chrome';
import { ChevronIcon, PlusIcon } from '@/components/icons';
import { Btn, Card, Row, T } from '@/components/ui';
import { meta } from '@/lib/format';
import { go, openPlace, replace } from '@/nav';
import { store, useStore } from '@/store';
import { font, type } from '@/theme';

export default function CatalogScreen() {
  const { purpose = 'review' } = useLocalSearchParams<{ purpose?: string }>();
  useStore();
  const [results, setResults] = useState<Place[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const search = (q: string) => store.api<Place[]>('/catalog?q=' + encodeURIComponent(q)).then(setResults).catch(e => store.showToast(e.message));
  useEffect(() => { void search(store.drafts['catalog-q'] || ''); }, []);
  return (
    <Screen>
      <Titlebar title={purpose === 'review' ? 'What did you try?' : 'Find something'} size="t30" />
      <Content>
        <Search label="Search places and things" placeholder="Search places, albums, shows…" value={store.drafts['catalog-q'] || ''}
          onChangeText={v => { store.drafts['catalog-q'] = v; store.bump(); clearTimeout(timer.current); timer.current = setTimeout(() => void search(v), 250); }} />
        <View style={{ gap: 8 }}>
          {results?.length ? results.map(p => (
            <Card key={p.id} pad="rowPad" row gap={12} onPress={() => (purpose === 'review' ? replace(`/log/${encodeURIComponent(p.id)}`) : openPlace(p))}>
              <PlacePhoto p={p} size="thumb" action={false} withPhoto />
              <View style={{ flex: 1 }}>
                <Row gap={8}><T style={[type.body15, font('body', 700), { flexShrink: 1 }]}>{p.name}</T><PlaceTag p={p} /></Row>
                <T style={type.meta12}>{meta([p.area, p.reviewCount ? `${p.reviewCount} from your circle` : ''])}</T>
                <PhotoCredit p={p} />
              </View>
              <ChevronIcon />
            </Card>
          )) : <T style={type.meta}>{results ? 'No match yet. Add it below.' : 'Loading…'}</T>}
        </View>
        <Btn variant="dashed" size="h48" onPress={() => go('/additem')}><PlusIcon />{' Add something else'}</Btn>
      </Content>
    </Screen>
  );
}
