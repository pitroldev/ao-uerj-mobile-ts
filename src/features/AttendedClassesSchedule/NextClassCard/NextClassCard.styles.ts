import styled, { css } from 'styled-components/native';

import { ProgressBar, Tag, Text } from '@components/ui';

/**
 * ".next": padding 14 8 14 16, horário à esquerda e fio vertical. A aula de
 * depois usa as mesmas colunas, mais baixa e com um fio em cima.
 */
const row = css<{ $after: boolean }>`
  flex-direction: row;
  align-items: stretch;
  padding: ${({ $after }) =>
    $after ? '10px 8px 10px 16px' : '14px 8px 14px 16px'};
  border-top-width: ${({ theme, $after }) =>
    $after ? theme.borders.hairline : 0}px;
  border-top-color: ${({ theme }) => theme.colors.rule};
`;

export const Row = styled.Pressable<{ $after: boolean }>`
  ${row}
`;

/** A mesma linha sem toque, na tela da própria disciplina. */
export const StaticRow = styled.View<{ $after: boolean }>`
  ${row}
`;

/**
 * ".next-time": coluna do horário (80 de largura mínima). O espaço do texto
 * ("em 45 min", o mais largo) cresce com a letra, para o fio vertical das duas
 * aulas ficar no mesmo lugar.
 */
export const TimeColumn = styled.View<{ $fontScale: number }>`
  min-width: ${({ $fontScale }) => 68 * $fontScale + 12}px;
  padding-right: 12px;
`;

export const Until = styled(Text)`
  margin-top: 2px;
`;

/** ".next-main": fio vertical de 1px à esquerda. */
export const Main = styled.View`
  flex: 1;
  min-width: 0px;
  gap: 2px;
  padding: 2px 0px 0px 14px;
  border-left-width: ${({ theme }) => theme.borders.hairline}px;
  border-left-color: ${({ theme }) => theme.colors.rule};
`;

/** ".next-row": turno com ponto + tempos e sala. */
export const MetaRow = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 10px;
  row-gap: 2px;
  margin-top: 2px;
`;

/** "Você anotou", "P2 nesta aula": abaixo da sala. */
export const RowTag = styled(Tag)`
  margin-top: 6px;
`;

export const Chevron = styled.View`
  align-self: center;
  margin-left: 4px;
`;

/** Quanto da aula já passou, no topo do card, de ponta a ponta. */
export const ElapsedBar = styled(ProgressBar)`
  border-radius: 0px;
`;

/** O aviso de outra sala, entre o card e os botões. */
export const News = styled.View`
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

/** "Ver no mapa" e o botão da sala, juntos no meio. */
export const Actions = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: ${({ theme }) => theme.spacing.xs}px;
`;
