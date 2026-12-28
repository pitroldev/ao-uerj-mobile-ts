import React from 'react';
import { StyleSheet, View } from 'react-native';
import styled from 'styled-components/native';
import { Button, IconButton, SegmentedControl, Text } from '@components/ui';
import type {
  Entrance,
  RouteStep,
} from '@root/modules/campus-map/domain/types';
import { MapCardFrame } from './MapCard';

const ENTRANCES: { value: Entrance; label: string }[] = [
  { value: 'metro', label: 'Portão 1' },
  { value: 'sfx', label: 'Portão 5' },
];

const Track = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Mark = styled.View<{ $done: boolean }>`
  flex: 1;
  height: ${({ theme }) => theme.sizes.progressBarThin}px;
  border-radius: 2px;
  background-color: ${({ theme, $done }) =>
    $done ? theme.colors.accent : theme.colors.surfaceStrong};
`;

/**
 * O caminho, um passo por vez: o mapa mostra o trecho, e o cartão diz o que
 * fazer nele.
 */
export function RouteGuide({
  destination,
  steps,
  current,
  entrance,
  onEntrance,
  onStep,
  onClose,
}: {
  destination: string;
  steps: readonly RouteStep[];
  current: number;
  entrance: Entrance;
  onEntrance: (entrance: Entrance) => void;
  onStep: (index: number) => void;
  onClose: () => void;
}) {
  const step = steps[current];
  const last = current === steps.length - 1;
  return (
    <MapCardFrame>
      <View style={styles.row}>
        <Text
          variant="caption"
          tone="muted"
          numberOfLines={1}
          style={styles.grow}
          accessibilityRole="header"
        >
          {`Até ${destination}`}
        </Text>
        <IconButton
          icon="close"
          accessibilityLabel="Fechar o caminho"
          onPress={onClose}
          style={styles.close}
        />
      </View>
      <Track
        accessible
        accessibilityLabel={`Passo ${current + 1} de ${steps.length}`}
      >
        {steps.map((_, index) => (
          <Mark key={index} $done={index <= current} />
        ))}
      </Track>
      {current === 0 ? (
        <SegmentedControl
          accessibilityLabel="Entrada no campus"
          options={ENTRANCES}
          value={entrance}
          onChange={onEntrance}
        />
      ) : null}
      <View style={styles.texts} accessibilityLiveRegion="polite">
        <Text variant="headline">{step.title}</Text>
        {step.detail ? <Text tone="muted">{step.detail}</Text> : null}
      </View>
      <View style={styles.row}>
        {current > 0 ? (
          <IconButton
            variant="outlined"
            icon="arrow_back"
            accessibilityLabel="Passo anterior"
            onPress={() => onStep(current - 1)}
          />
        ) : null}
        <Button
          label={last ? 'Pronto' : 'Próximo'}
          icon={last ? 'check' : 'arrow_forward'}
          iconPosition="end"
          style={styles.grow}
          onPress={last ? onClose : () => onStep(current + 1)}
        />
      </View>
    </MapCardFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  close: { marginVertical: -14, marginRight: -12 },
  texts: { gap: 4 },
});
