import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import styled from 'styled-components/native';
import { IconButton, Text } from '@components/ui';

/** Preso ao pé da tela, com o canto cortado do app em cima à direita. */
const Frame = styled.View<{ $bottom: number }>`
  gap: ${({ theme }) => theme.spacing.md}px;
  padding: ${({ theme }) => theme.spacing.lg}px
    ${({ theme }) => theme.layout.gutter}px ${({ $bottom }) => $bottom}px;
  border-top-left-radius: ${({ theme }) => theme.radii.sheet}px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-bottom-width: 0px;
  margin: 0px -${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.ruleStrong};
  background-color: ${({ theme }) => theme.colors.surface};
`;

export function MapCardFrame({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <Frame $bottom={Math.max(16, insets.bottom + 8)}>{children}</Frame>;
}

/** O que foi escolhido, com o fechar ao lado. */
export function MapCardHeader({
  title,
  detail,
  note,
  onClose,
}: {
  title: string;
  detail?: string;
  /** De onde vem a posição, quando ela não é certa. */
  note?: string;
  onClose: () => void;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.texts}>
        <Text variant="titleS" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {detail ? <Text tone="muted">{detail}</Text> : null}
        {note ? (
          <Text variant="caption" tone="muted">
            {note}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="close"
        accessibilityLabel="Ver campus inteiro"
        onPress={onClose}
        style={styles.close}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  // o alvo de 48 dp encosta na margem sem empurrar o título
  close: { marginTop: -10, marginRight: -12 },
});
