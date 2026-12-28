import React, { useState } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import { Button, type IconName } from '@components/ui';

type StepAction = {
  label: string;
  icon?: IconName;
  iconPosition?: 'start' | 'end';
  onPress?: () => unknown;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  /** `outline` para a ação que não é o caminho principal ("Começar de novo"). */
  variant?: 'primary' | 'outline';
};

export type StepFooterProps = {
  /** Sem `onPrev` (primeiro passo), só a ação principal, na largura toda. */
  onPrev?: () => void;
  prevDisabled?: boolean;
  /** O botão da esquerda, quando ele não volta um passo ("Todas"). */
  prev?: { label: string; icon: IconName };
  /**
   * Ação principal à direita (Próximo, Ver grades, Compartilhar). Sem ela,
   * só o botão da esquerda, na largura toda.
   */
  next?: StepAction;
  /**
   * Linha acima dos botões (`FooterStatus`): o efeito das escolhas do passo,
   * sempre à vista enquanto a lista ou a tabela rolam.
   */
  status?: React.ReactNode;
};

const Column = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

const Row = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.md}px;
`;

const Slot = styled.View``;

const PREVIOUS = { label: 'Anterior', icon: 'arrow_back' } as const;

type Natural = [number | null, number | null];

/**
 * Larguras como no ".panel-foot" do protótipo (`flex: 1` com `nowrap`): os
 * dois botões dividem a linha por igual e, se um rótulo não couber na metade,
 * ele fica com a largura natural e o outro com o resto. Se nem assim couber
 * (tela estreita ou fonte grande), o da esquerda vira só o ícone.
 */
function FooterRow({
  onPrev,
  prevDisabled,
  prev = PREVIOUS,
  next,
}: StepFooterProps & { next: StepAction }) {
  const theme = useTheme();
  const [width, setWidth] = useState<number | null>(null);
  const [natural, setNatural] = useState<Natural>([null, null]);
  const measured = natural[0] != null && natural[1] != null;

  const onSlotLayout = (index: 0 | 1) => (e: LayoutChangeEvent) => {
    if (measured) return;
    const value = e.nativeEvent.layout.width;
    setNatural(sizes => {
      if (sizes[index] === value) return sizes;
      const copy: Natural = [sizes[0], sizes[1]];
      copy[index] = value;
      return copy;
    });
  };

  let widths: [number, number] | null = null;
  let compact = false;
  if (measured && width != null) {
    const available = width - theme.spacing.md;
    const [a, b] = natural as [number, number];
    const half = available / 2;
    if (a + b > available) {
      compact = true;
      widths = [theme.sizes.touch, available - theme.sizes.touch];
    } else if (a <= half && b <= half) {
      widths = [half, half];
    } else if (b > half) {
      widths = [available - b, b];
    } else {
      widths = [a, available - a];
    }
  }

  const slotStyle = (index: 0 | 1) =>
    widths ? { width: widths[index] } : styles.natural;

  return (
    <Row onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <Slot style={slotStyle(0)} onLayout={onSlotLayout(0)}>
        <Button
          variant="outline"
          icon={prev.icon}
          label={compact ? undefined : prev.label}
          accessibilityLabel={prev.label}
          disabled={prevDisabled}
          onPress={onPrev}
        />
      </Slot>
      <Slot style={slotStyle(1)} onLayout={onSlotLayout(1)}>
        <Button
          variant={next.variant}
          label={next.label}
          icon={next.icon}
          iconPosition={next.iconPosition}
          disabled={next.disabled}
          loading={next.loading}
          loadingLabel={next.loadingLabel}
          onPress={next.onPress}
        />
      </Slot>
    </Row>
  );
}

/**
 * Rodapé fixo do gerador: a situação das escolhas (opcional), "Anterior" e a
 * ação do passo. Só um dos dois botões ocupa a largura toda.
 */
export function StepFooter(props: StepFooterProps) {
  const { fontScale } = useWindowDimensions();
  const { prev = PREVIOUS, next, onPrev, prevDisabled, status } = props;
  if (!next) {
    return (
      <Column>
        {status}
        <Button
          block
          variant="outline"
          icon={prev.icon}
          label={prev.label}
          disabled={prevDisabled}
          onPress={onPrev}
        />
      </Column>
    );
  }
  // mede de novo quando o rótulo ou o tamanho da fonte mudam
  const key = [
    prev.label,
    next.label,
    next.loading ? next.loadingLabel : '',
    next.icon,
    next.variant,
    fontScale,
  ].join('|');
  return (
    <Column>
      {status}
      {onPrev ? (
        <FooterRow key={key} {...props} next={next} />
      ) : (
        <Button
          block
          variant={next.variant}
          label={next.label}
          icon={next.icon}
          iconPosition={next.iconPosition}
          disabled={next.disabled}
          loading={next.loading}
          loadingLabel={next.loadingLabel}
          onPress={next.onPress}
        />
      )}
    </Column>
  );
}

const styles = StyleSheet.create({
  natural: { flexGrow: 0, flexShrink: 0 },
});
