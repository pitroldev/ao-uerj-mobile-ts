import React from 'react';
import styled, { useTheme } from 'styled-components/native';

import { AoLogo, Text } from '@components/ui';

import type { Preview } from './previews';

const LOGO_CIRCLE = 28;

/**
 * Arredondado nos quatro cantos, e não com o canto cortado do app: é o aviso
 * como o celular o desenha. Desligado, só o contorno.
 */
const Bubble = styled.View<{ $on: boolean }>`
  flex-direction: row;
  gap: 11px;
  padding: 12px 14px 13px 13px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme, $on }) =>
    $on ? theme.colors.surfaceStrong : theme.colors.rule};
  border-radius: ${({ theme }) => theme.radii.xxl}px;
  background-color: ${({ theme, $on }) =>
    $on ? theme.colors.surfaceStrong : theme.colors.background};
`;

const Logo = styled.View<{ $on: boolean }>`
  width: ${LOGO_CIRCLE}px;
  height: ${LOGO_CIRCLE}px;
  margin-top: 2px;
  align-items: center;
  justify-content: center;
  border-radius: ${LOGO_CIRCLE / 2}px;
  background-color: ${({ theme }) => theme.colors.brand};
  opacity: ${({ $on }) => ($on ? 1 : 0.45)};
`;

const Content = styled.View`
  flex: 1;
`;

const Top = styled.View`
  flex-direction: row;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

const Title = styled(Text)`
  flex: 1;
`;

/** O aviso como ele chega ao celular: cheio quando está ligado. */
export function NoticePreview({
  title,
  body,
  time,
  on,
}: Preview & { on: boolean }) {
  const theme = useTheme();
  const tone = on ? 'ink' : 'muted';
  return (
    <Bubble
      $on={on}
      accessible
      accessibilityLabel={`Exemplo do aviso, às ${time}. ${title}. ${body}`}
    >
      <Logo $on={on}>
        <AoLogo
          width={theme.sizes.icon.lg}
          color={theme.colors.onBrandSelected}
          accessibilityLabel={null}
        />
      </Logo>
      <Content>
        <Top>
          <Title variant="callout" weight="semibold" tone={tone}>
            {title}
          </Title>
          <Text variant="caption" weight="regular" tone="muted" tabular>
            {time}
          </Text>
        </Top>
        <Text variant="callout" tone={tone}>
          {body}
        </Text>
      </Content>
    </Bubble>
  );
}
