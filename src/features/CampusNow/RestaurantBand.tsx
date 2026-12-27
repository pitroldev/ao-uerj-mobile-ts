import React from 'react';
import styled, { useTheme } from 'styled-components/native';

import { Icon, Text, type IconName } from '@components/ui';
import { RestaurantArt } from './RestaurantArt';

/** O cartão de um lugar do campus: o bandejão, os elevadores. */
export const PlacePanel = styled.View`
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.surface};
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
`;
const Banner = styled.Pressable`
  flex-direction: row;
  align-items: center;
  background-color: ${({ theme }) => theme.colors.brand};
`;
const Name = styled.View`
  flex: 1;
  padding: ${({ theme }) => theme.spacing.lg}px 0px
    ${({ theme }) => theme.spacing.lg}px ${({ theme }) => theme.spacing.lg}px;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;
const Line = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.sm}px;
  align-items: center;
`;

type Props = {
  /** A situação ou a refeição: "Fila pequena", "Jantar das 17:00 às 19:30". */
  title: string;
  subtitle?: string | null;
  /** Os colegas no lugar da bandeja: alguém quer saber da fila. */
  asking?: boolean;
  /** O toque na faixa: o ícone depois da linha de baixo e o que o leitor diz. */
  action?: {
    icon: IconName;
    accessibilityLabel: string;
    accessibilityRole?: 'button' | 'link';
    onPress: () => void;
  };
};

/** A faixa azul do bandejão, com a ilustração. */
export function RestaurantBand({
  title,
  subtitle,
  asking = false,
  action,
}: Props) {
  const theme = useTheme();
  return (
    <Banner
      disabled={!action}
      accessible={Boolean(action)}
      accessibilityRole={
        action ? (action.accessibilityRole ?? 'button') : undefined
      }
      accessibilityLabel={action?.accessibilityLabel}
      onPress={action?.onPress}
    >
      <Name accessibilityLiveRegion="polite">
        <Text variant="meta" weight="semibold" tone="onBrandMuted">
          Bandejão
        </Text>
        <Text variant="titleL" tone="onBrand">
          {title}
        </Text>
        {subtitle ? (
          <Line>
            <Text variant="caption" tone="onBrand" style={{ flexShrink: 1 }}>
              {subtitle}
            </Text>
            {action ? (
              <Icon
                name={action.icon}
                size={15}
                color={theme.colors.onBrandMuted}
              />
            ) : null}
          </Line>
        ) : null}
      </Name>
      <RestaurantArt asking={asking} />
    </Banner>
  );
}
