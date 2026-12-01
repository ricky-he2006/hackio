/** Items: a grid of a companion's items and the sheet that says how one was earned ("Unlocked: 10 climbing sessions",
 *  "From the shop"). Your own items can be worn from the sheet; a friend's are view-only. */
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import type { Companion, Item, OwnedItem } from '@/api/types';
import { BackgroundArt, CompanionFigure, artFor, type Species } from './Companion';
import { Btn, Sticker, T } from './ui';
import { colors, font, type } from '@/theme';

type Entry = { item: Item; owned?: OwnedItem };

/** Companion wearing `item` (or standing on it, for a background), for previews. */
function Preview({ companion, item, size, catalog }: { companion: Companion; item: Item; size: number; catalog?: Item[] }) {
  const worn = artFor(companion, catalog);
  const accessory = item.kind === 'accessory' ? item.art.accessory : worn.accessory;
  const accent = item.kind === 'accessory' ? item.art.accent ?? companion.accent : worn.accent;
  const background = item.kind === 'background' ? item.art.background : 'lavender';
  return (
    <View style={{ width: size, height: size, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.lav1 }}>
      <BackgroundArt background={background} size={size - 4} />
      <View style={{ position: 'absolute', left: size * 0.04, top: size * 0.06 }}>
        <CompanionFigure species={companion.species as Species} color={companion.color} accent={accent} accessory={accessory} size={size * 0.88} />
      </View>
    </View>
  );
}

export function ItemGrid({ companion, catalog, owned, showLocked, onEquip }: { companion: Companion; catalog: Item[]; owned: OwnedItem[]; showLocked?: boolean; onEquip?: (item: Item) => Promise<void> }) {
  const [open, setOpen] = useState<Entry | null>(null);
  const ownedBy = new Map(owned.map(o => [o.itemId, o]));
  const entries: Entry[] = catalog.map(item => ({ item, owned: ownedBy.get(item.id) })).filter(e => e.owned || showLocked);
  const worn = (item: Item) => companion.accessory === item.id || companion.background === item.id;
  const section = (title: string, list: Entry[]) => list.length ? (
    <View style={{ gap: 8 }}>
      <T style={type.eyebrow}>{title}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {list.map(e => (
          <Pressable key={e.item.id} accessibilityRole="button" accessibilityLabel={`${e.item.name}. ${e.owned ? (worn(e.item) ? (e.item.kind === 'accessory' ? 'Wearing.' : 'In use.') : 'Owned.') : 'Not earned yet.'} ${e.owned?.howEarned || e.item.howEarned}`}
            onPress={() => setOpen(e)} style={{ width: '31%', gap: 6, alignItems: 'center', opacity: e.owned ? 1 : 0.55 }}>
            <View><Preview companion={companion} item={e.item} size={96} catalog={catalog} />{worn(e.item) ? <Sticker text={e.item.kind === 'accessory' ? 'Wearing' : 'In use'} tone="green" tilt={-4} style={{ position: 'absolute', top: -8, right: -8 }} /> : null}</View>
            <T style={[type.body14, font('body', 700), { textAlign: 'center' }]} numberOfLines={1}>{e.item.name}</T>
          </Pressable>
        ))}
      </View>
    </View>
  ) : null;
  const ownedList = entries.filter(e => e.owned), locked = entries.filter(e => !e.owned);
  return (
    <View style={{ gap: 16 }}>
      {section('Backgrounds', ownedList.filter(e => e.item.kind === 'background'))}
      {section('Accessories', ownedList.filter(e => e.item.kind === 'accessory'))}
      {showLocked ? section('Still to earn', locked) : null}
      <ItemSheet entry={open} companion={companion} catalog={catalog} worn={open ? worn(open.item) : false} onClose={() => setOpen(null)}
        onEquip={onEquip && open?.owned ? async () => { await onEquip(open.item); setOpen(null); } : undefined} />
    </View>
  );
}

export function ItemSheet({ entry, companion, catalog, worn, onClose, onEquip }: { entry: Entry | null; companion: Companion; catalog?: Item[]; worn: boolean; onClose: () => void; onEquip?: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  if (!entry) return null;
  const { item, owned } = entry;
  const how = owned?.howEarned || item.howEarned;
  const status = owned ? null : item.tier === 'shop' ? `${item.price} coins in the shop` : item.tier === 'achievement' ? 'Earned, not bought' : null;
  const action = item.kind === 'accessory' ? (worn ? 'Take off' : 'Wear') : (worn ? 'In use' : 'Use this background');
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(29,26,47,0.35)' }} />
      <View style={{ backgroundColor: colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: colors.ink, padding: 16, paddingBottom: 34, gap: 12 }}>
        <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 99, backgroundColor: colors.ink, opacity: 0.8 }} />
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Preview companion={companion} item={item} size={112} catalog={catalog} />
          <View style={{ flex: 1, gap: 6 }}>
            <T accessibilityRole="header" style={type.h21}>{item.name}</T>
            <T style={[type.eyebrow, { color: colors.muted }]}>{item.kind === 'accessory' ? 'Accessory' : 'Background'}{item.rarity ? ` · ${item.rarity}` : ''}</T>
            <T style={[type.body15, font('body', 600)]}>{owned ? how : `How to get it: ${how.replace(/^Unlocked: /, '')}`}</T>
            {status ? <T style={type.meta}>{status}</T> : null}
          </View>
        </View>
        {onEquip ? (
          <Btn variant={worn ? 'default' : 'primary'} size="lg" disabled={busy || (worn && item.kind === 'background')}
            onPress={async () => { setBusy(true); try { await onEquip(); } finally { setBusy(false); } }}>{action}</Btn>
        ) : null}
        <Btn size="lg" onPress={onClose}>Close</Btn>
      </View>
    </Modal>
  );
}
