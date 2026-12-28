import styled from 'styled-components/native';

/** Uma turma, entre fios: as vagas, o horário e, se houver, o aviso de vaga. */
export const ClassItem = styled.View<{ $last: boolean }>`
  padding: ${({ theme }) => theme.spacing.lg}px 0px 18px;
  border-top-width: ${({ theme }) => theme.borders.hairline}px;
  border-bottom-width: ${({ theme, $last }) =>
    $last ? theme.borders.hairline : 0}px;
  border-color: ${({ theme }) => theme.colors.rule};
`;

/** "Turma 1" à esquerda e "Preferencial" à direita. */
export const ClassHead = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: ${({ theme }) => theme.spacing.md}px;
`;

/** "28 vagas" e "de 40", na mesma linha de base. */
export const SeatCount = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: ${({ theme }) => theme.spacing.sm}px;
  margin-top: ${({ theme }) => theme.spacing.xxs}px;
`;

export const SeatDrawing = styled.View`
  margin-top: ${({ theme }) => theme.spacing.sm}px;
`;

export const Details = styled.View`
  gap: ${({ theme }) => theme.spacing.xxs}px;
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

/** O interruptor já tem o próprio respiro. */
export const AlertSlot = styled.View`
  margin: 6px 0px -8px;
`;
