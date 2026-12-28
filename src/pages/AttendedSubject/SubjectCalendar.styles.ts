import styled, { css } from 'styled-components/native';

import { Text } from '@components/ui';

import type { DayLook } from './dayText';

/** A largura dos quadradinhos das faltas, para os dois alinharem. */
export const Weeks = styled.View`
  max-width: 420px;
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

export const Week = styled.View`
  flex-direction: row;
`;

export const Month = styled(Text)`
  padding: ${({ theme }) => theme.spacing.sm}px 0px
    ${({ theme }) => theme.spacing.xxs}px;
`;

const cell = css`
  flex: 1;
  min-height: 44px;
  align-items: center;
`;

export const Cell = styled.View<{ $low?: boolean }>`
  ${cell}
  ${({ $low }) => $low && 'min-height: 20px;'}
`;

export const CellButton = styled.Pressable`
  ${cell}
`;

const EDGE: Partial<Record<DayLook, 'solid' | 'dashed'>> = {
  held: 'solid',
  partly: 'solid',
  coming: 'dashed',
};

/** A caixinha do dia de aula, com o canto cortado do sistema. */
export const Box = styled.View<{ $look: DayLook; $today: boolean }>`
  flex: 1;
  align-self: stretch;
  align-items: center;
  justify-content: center;
  margin: 3px 2px;
  border-style: ${({ $look }) => EDGE[$look] ?? 'solid'};
  border-width: ${({ theme, $look, $today }) => {
    if (!EDGE[$look]) return 0;
    return $today || $look === 'partly'
      ? theme.borders.focus
      : theme.borders.hairline;
  }}px;
  border-color: ${({ theme, $look, $today }) => {
    if ($look === 'partly') return theme.status.bad.ink;
    return $today ? theme.colors.accent : theme.colors.fieldBorder;
  }};
  border-radius: ${({ theme }) => theme.radii.md}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme, $look }) => {
    if ($look === 'missed') return theme.status.bad.ink;
    if ($look === 'exam') return theme.colors.fill;
    return $look === 'plain' ? 'transparent' : theme.colors.surface;
  }};
`;

/** O número sobe um pouco quando o nome da prova vem embaixo. */
export const DayNumber = styled(Text)<{ $named: boolean }>`
  line-height: ${({ $named }) => ($named ? 16 : 20)}px;
`;

export const DayName = styled(Text)`
  line-height: 14px;
`;

/** Os dias sem aula que se tocam, num risco só atrás dos números. */
export const OffRun = styled.View`
  position: absolute;
  top: 3px;
  bottom: 3px;
`;

export const Break = styled.View`
  min-height: 38px;
  align-items: center;
  justify-content: center;
  margin: ${({ theme }) => theme.spacing.xs}px 0px
    ${({ theme }) => theme.spacing.xxs}px;
  border-radius: ${({ theme }) => theme.radii.md}px;
  border-top-right-radius: 0px;
  overflow: hidden;
`;

export const BreakPill = styled.View`
  margin: ${({ theme }) => theme.spacing.xs}px;
  padding: ${({ theme }) => theme.spacing.xxs}px
    ${({ theme }) => theme.spacing.md}px;
  border-radius: ${({ theme }) => theme.radii.pill}px;
  background-color: ${({ theme }) => theme.colors.background};
`;

/** "Ver desde…" e "Ver até…", alinhados com os meses. */
export const More = styled.View`
  align-items: flex-start;
  margin-left: -11px;
`;
