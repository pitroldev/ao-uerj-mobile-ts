import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from 'styled-components/native';
import { IconButton, Text } from '@components/ui';

type Props = {
  /** Metros por dp. */
  unit: number;
  /** Multiplica o zoom: 1,5 aproxima. */
  onZoom: (factor: number) => void;
  onReset: () => void;
};

/** Embaixo do desenho do campus: o norte, a escala e o zoom. */
export function MapToolbar({ unit, onZoom, onReset }: Props) {
  const c = useTheme().colors;
  const metres = [100, 50, 20, 10, 5, 2, 1].find(n => n / unit <= 58) ?? 1;
  return (
    <View
      style={[
        styles.toolbar,
        { backgroundColor: c.surface, borderTopColor: c.rule },
      ]}
    >
      <View style={styles.north} pointerEvents="none">
        <Svg width={18} height={24}>
          <Path d="M9 2L3 21L9 16L15 21Z" fill={c.accent} />
        </Svg>
        <Text variant="caption">N</Text>
      </View>
      <View pointerEvents="none" style={styles.scale}>
        <Text variant="caption">{metres} m</Text>
        <Svg width={metres / unit} height={6}>
          <Path
            d={`M0 0V5H${metres / unit}V0`}
            stroke={c.inkMuted}
            strokeWidth={1}
            fill="none"
          />
        </Svg>
      </View>
      <View style={styles.zoom}>
        <IconButton
          icon="add"
          accessibilityLabel="Ampliar mapa"
          onPress={() => onZoom(1.5)}
        />
        <IconButton
          icon="remove"
          accessibilityLabel="Reduzir mapa"
          onPress={() => onZoom(1 / 1.5)}
        />
        <IconButton
          icon="refresh"
          accessibilityLabel="Reenquadrar mapa"
          onPress={onReset}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  north: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  scale: { width: 58, gap: 2 },
  zoom: { marginLeft: 'auto', flexDirection: 'row' },
});
