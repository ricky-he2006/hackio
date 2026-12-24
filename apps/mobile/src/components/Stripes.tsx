/** Diagonal stripes that fill their parent: how the calendar marks busy time (`i.busy` in public/styles.css). */
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

export function Stripes({ color, bg, gap = 10, width = 3 }: { color: string; bg: string; gap?: number; width?: number }) {
  const id = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`, g = gap;
  // Each tile holds one diagonal plus the corners of its neighbours, so the lines join up between tiles.
  // The wrapper covers the parent's padding; an Svg sized in percent would not.
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={g} height={g} patternUnits="userSpaceOnUse">
            <Path d={`M${-g / 2} ${g / 2}L${g / 2} ${-g / 2}M0 ${g}L${g} 0M${g / 2} ${g * 1.5}L${g * 1.5} ${g / 2}`} stroke={color} strokeWidth={width} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={bg} />
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
