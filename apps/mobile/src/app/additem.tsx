import { useState } from 'react';
import { Content, Input, Labeled, Screen, Select, Titlebar } from '@/components/chrome';
import { Btn, Col } from '@/components/ui';
import { replace } from '@/nav';
import { store, useAction } from '@/store';

const CATEGORIES = ['Music', 'Movies & TV', 'Books', 'Products', 'Places'] as const;
type Category = (typeof CATEGORIES)[number];

export default function AddItemScreen() {
  const act = useAction();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('Music');
  return (
    <Screen>
      <Titlebar title="Add to your taste" size="t30" />
      <Content>
        <Col gap={16}>
          <Labeled label="Name"><Input value={name} onChangeText={setName} maxLength={100} placeholder="An album, show, product…" /></Labeled>
          <Labeled label="Category"><Select label="Category" value={category} options={CATEGORIES.map(c => [c, c] as [Category, string])} onChange={setCategory} /></Labeled>
          <Btn variant="primary" size="lg" disabled={!name.trim()} onPress={act(async () => { const place = await store.api<{ id: string }>('/items', { name, category }); replace(`/log/${encodeURIComponent(place.id)}`); })}>Next: your rating</Btn>
        </Col>
      </Content>
    </Screen>
  );
}
