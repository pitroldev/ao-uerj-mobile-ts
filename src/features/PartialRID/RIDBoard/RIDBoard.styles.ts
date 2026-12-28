import styled from 'styled-components/native';

import { Card, Text } from '@components/ui';

/** Os pedidos sem lugar, um card para cada. */
export const Cards = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
`;

export const RequestCard = styled(Card)`
  padding-bottom: ${({ theme }) => theme.spacing.xs}px;
`;

/** "Faltam 6 lugares", ou a situação de quem ficou sem posição. */
export const Answer = styled(Text)`
  margin-top: 10px;
`;

/** A ação do card, com o texto na margem dos outros. */
export const CardAction = styled.View`
  flex-direction: row;
  margin: ${({ theme }) => theme.spacing.xs}px 0px 0px -10px;
`;

/** O nome à esquerda e "38º de 40" à direita, na primeira linha. */
export const RowHead = styled.View`
  flex-direction: row;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.lg}px;
`;

export const RowName = styled.View`
  flex: 1;
  min-width: 0px;
`;

/** O que o toque numa linha abre, embaixo dela. */
export const Details = styled.View`
  padding: 0px ${({ theme }) => theme.layout.gutter}px
    ${({ theme }) => theme.spacing.xs}px;
`;

export const Good = styled.View`
  margin-bottom: ${({ theme }) => theme.spacing.xs}px;
`;
