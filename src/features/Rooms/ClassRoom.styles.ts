import styled from 'styled-components/native';

import { Text } from '@components/ui';

/** Dentro do card, embaixo da aula: o que a turma diz da sala. */
export const Box = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
  padding: ${({ theme }) => theme.spacing.md}px
    ${({ theme }) => theme.spacing.lg}px;
  border-top-width: ${({ theme }) => theme.borders.hairline}px;
  border-top-color: ${({ theme }) => theme.colors.rule};
`;

export const Line = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

export const LineText = styled(Text)`
  flex-shrink: 1;
`;

export const Halves = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

export const Half = styled.View`
  flex: 1;
`;

/** Uma resposta da turma dividida: a sala à esquerda, quantos à direita. */
export const Option = styled.Pressable`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md}px;
  min-height: ${({ theme }) => theme.sizes.touch}px;
  padding: ${({ theme }) => theme.spacing.xs}px
    ${({ theme }) => theme.spacing.md}px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.ruleStrong};
  border-radius: ${({ theme }) => theme.radii.lg}px;
`;

export const OptionRoom = styled(Text)`
  flex: 1;
`;
