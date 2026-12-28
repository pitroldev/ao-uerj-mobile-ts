import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import styled, { useTheme } from 'styled-components/native';
import { IconButton, Text } from '@components/ui';

/** Os botões ficam nesta folga em volta. */
const GAP = 8;

const Legend = styled(Pressable)`
  flex-shrink: 1;
  min-height: ${({ theme }) => theme.sizes.touch}px;
  justify-content: center;
  padding: 0px ${GAP}px;
  border-radius: ${({ theme }) => theme.radii.md}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.surface};
`;

type Props = {
  /** A altura do cartão embaixo deles. */
  bottom: number;
  north: number;
  /** Metros por dp. */
  unit: number;
  credit: string;
  onCredit: () => void;
  /** Multiplica o zoom: 1,5 aproxima. */
  onZoom: (factor: number) => void;
  /** Só quando o mapa saiu do enquadramento. */
  onRecentre?: () => void;
};

/** Em cima do cartão: o norte, a escala e as fontes; o zoom, do outro lado. */
export function MapControls({
  bottom,
  north,
  unit,
  credit,
  onCredit,
  onZoom,
  onRecentre,
}: Props) {
  const c = useTheme().colors;
  const metres = [100, 50, 20, 10, 5, 2, 1].find(n => n / unit <= 58) ?? 1;
  const bar = metres / unit;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.controls, { bottom: bottom + GAP }]}
    >
      <Legend
        accessibilityRole="button"
        accessibilityLabel="Fontes e precisão do mapa"
        onPress={onCredit}
      >
        <View style={styles.scale}>
          <Svg width={14} height={14}>
            <Path
              d="M7 0.5L2.5 13L7 10L11.5 13Z"
              fill={c.accent}
              transform={`rotate(${north} 7 7)`}
            />
          </Svg>
          <Svg width={bar} height={6}>
            <Path
              d={`M0.5 0V5H${bar - 0.5}V0`}
              stroke={c.inkMuted}
              strokeWidth={1}
              fill="none"
            />
          </Svg>
          <Text variant="caption">{metres} m</Text>
        </View>
        <Text variant="caption" tone="muted">
          {credit}
        </Text>
      </Legend>
      <View style={styles.zoom} pointerEvents="box-none">
        {onRecentre ? (
          <IconButton
            variant="outlined"
            icon="center_focus_weak"
            accessibilityLabel="Reenquadrar mapa"
            onPress={onRecentre}
          />
        ) : null}
        <IconButton
          variant="outlined"
          icon="remove"
          accessibilityLabel="Reduzir mapa"
          onPress={() => onZoom(1 / 1.5)}
        />
        <IconButton
          variant="outlined"
          icon="add"
          accessibilityLabel="Ampliar mapa"
          onPress={() => onZoom(1.5)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: GAP,
  },
  scale: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  zoom: { flexDirection: 'row', gap: GAP },
});
