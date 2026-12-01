/** Onboarding step 1: create your companion (docs/mocks/Main.dc.html), and the same screen for editing it later.
 *  Values are copied from the mock's inline styles. */
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ball, Content, Screen, Titlebar } from '@/components/chrome';
import { COMPANION_COLORS, CompanionFigure, SPECIES, type Species } from '@/components/Companion';
import { T } from '@/components/ui';
import { back } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, font } from '@/theme';

const label13 = { ...font('body', 700), fontSize: 13, lineHeight: 17, letterSpacing: 0.78, textTransform: 'uppercase' as const };

export default function CompanionSetup({ edit = false }: { edit?: boolean }) {
  const { S } = useStore();
  const act = useAction();
  const current = S?.me.companion;
  const [species, setSpecies] = useState<Species>((current?.species as Species) || 'bear');
  const [color, setColor] = useState(current?.color || COMPANION_COLORS[0][0]);
  const [name, setName] = useState(current?.name || '');
  const [busy, setBusy] = useState(false);
  const tag = name.trim() || 'BMO';

  const submit = act(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await store.api('/companion', { name: name.trim() || 'BMO', species, color });
      await store.refresh();
      if (edit) { store.showToast(`${tag} is updated.`); back(); }
    } finally { setBusy(false); }
  });

  return (
    <Screen bg={colors.white}>
      {edit ? <Titlebar title="Edit your companion" /> : null}
      <Content gap={12} contentStyle={{ paddingTop: edit ? 12 : 36, paddingHorizontal: 16, paddingBottom: 18, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {edit ? null : (
          <>
            <View style={{ flexDirection: 'row', gap: 6 }} accessibilityElementsHidden>
              {[0, 1, 2, 3].map(i => <View key={i} style={[{ flex: 1, height: 5, borderRadius: 99 }, i === 0 ? { backgroundColor: colors.ink } : { borderWidth: 2, borderColor: colors.ink }]} />)}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ball size={36} />
              <T style={{ ...font('display', 800, 22), fontSize: 22, lineHeight: 26, letterSpacing: -0.44 }}>Disco</T>
            </View>
            <View style={{ gap: 6 }}>
              <T accessibilityRole="header" style={{ ...font('display', 800, 32), fontSize: 32, lineHeight: 34, letterSpacing: -0.64 }}>Meet your companion.</T>
              <T style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>They learn your taste, plan with your friends, and dress up as you do things.</T>
            </View>
          </>
        )}

        <View style={{ position: 'relative', height: 160, borderWidth: 2, borderColor: colors.ink, borderRadius: 18, backgroundColor: colors.lav1, boxShadow: `4px 4px 0px ${colors.ink}`, alignItems: 'center', justifyContent: 'center' }}>
          <CompanionFigure species={species} color={color} size={140} label={`${tag} the ${species}`} />
          <View style={{ position: 'absolute', top: 14, right: 16, transform: [{ rotate: '6deg' }], backgroundColor: colors.yellow, borderWidth: 2, borderColor: colors.ink, borderRadius: 99, paddingVertical: 4, paddingHorizontal: 12 }}>
            {/* Caveat's last glyph overhangs its box; a little padding keeps it from clipping. */}
            <T style={{ ...font('hand', 700), fontSize: 22, lineHeight: 24, paddingRight: 3 }}>{tag}</T>
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <T style={label13}>Pick a species</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {SPECIES.map(([id, label]) => {
              const on = species === id;
              return (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => setSpecies(id)}
                  style={{ flex: 1, minWidth: 0, height: 66, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, backgroundColor: on ? colors.purple : colors.paper, alignItems: 'center', justifyContent: 'center', padding: 2 }}>
                  <CompanionFigure species={id} color={color} size={40} />
                  <T style={{ ...font('body', 700), fontSize: 11, lineHeight: 14 }}>{label}</T>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <T style={label13}>Color</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {COMPANION_COLORS.map(([hex, label]) => {
              const on = color === hex;
              return (
                <Pressable key={hex} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => setColor(hex)}
                  style={{ width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: colors.ink, backgroundColor: hex, boxShadow: on ? `0px 0px 0px 3px #FFFFFF, 0px 0px 0px 5px ${colors.ink}` : undefined }} />
              );
            })}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <T nativeID="companion-name" style={{ ...font('body', 700), fontSize: 15, lineHeight: 20 }}>Name your companion</T>
          <TextInput accessibilityLabelledBy="companion-name" accessibilityLabel="Name your companion" value={name} onChangeText={setName} placeholder="BMO" placeholderTextColor={colors.muted}
            maxLength={20} autoCorrect={false} returnKeyType="done" onSubmitEditing={submit}
            style={{ height: 50, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, paddingHorizontal: 16, fontSize: 17, backgroundColor: colors.paper, color: colors.ink, ...font('body', 400) }} />
          <T style={{ fontSize: 13, lineHeight: 17, color: colors.muted }}>Friends see this name on your plans and invites.</T>
        </View>

        <View style={{ flex: 1, minHeight: 8 }} />
        <Pressable accessibilityRole="button" disabled={busy} onPress={submit}
          style={({ pressed }) => [{ height: 54, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, backgroundColor: colors.purple, boxShadow: `4px 4px 0px ${colors.ink}`, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 },
            pressed && { transform: [{ translateX: 2 }, { translateY: 2 }], boxShadow: `2px 2px 0px ${colors.ink}` }]}>
          <T style={{ ...font('body', 700), fontSize: 18 }}>{edit ? 'Save' : 'Continue'}</T>
        </Pressable>
        {edit ? null : <T style={{ textAlign: 'center', fontSize: 14, lineHeight: 18, color: colors.muted }}>Next: show us your taste</T>}
      </Content>
    </Screen>
  );
}
