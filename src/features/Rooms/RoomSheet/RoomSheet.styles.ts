import styled from 'styled-components/native';

import { Text } from '@components/ui';

/** Uma disciplina da folha, com um fio entre elas. */
export const Item = styled.View<{ $first: boolean }>`
  border-top-width: ${({ theme, $first }) =>
    $first ? 0 : theme.borders.hairline}px;
  border-top-color: ${({ theme }) => theme.colors.rule};
`;

/** A disciplina aberta: o nome e uma linha para cada aula da semana. */
export const Subject = styled.View<{ $first: boolean }>`
  padding: ${({ theme, $first }) =>
      $first ? theme.spacing.xs : theme.spacing.md}px
    0px ${({ theme }) => theme.spacing.lg}px;
`;

/** Uma sala: o dia (ou a hora em que muda) à esquerda, o campo à direita. */
export const Line = styled.View<{ $more: boolean }>`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.sm}px;
  margin-top: ${({ theme, $more }) =>
    $more ? theme.spacing.xs : theme.spacing.md}px;
`;

/** A coluna cresce com a letra, para todos os campos começarem juntos. */
export const When = styled.View<{ $fontScale: number }>`
  width: ${({ $fontScale }) => 52 * $fontScale}px;
`;

export const Day = styled(Text)`
  margin-top: 5px;
`;

/** "16:10", com a seta: abre as horas em que a sala pode mudar. */
export const ChangeTime = styled.Pressable`
  flex-direction: row;
  align-items: center;
  min-height: ${({ theme }) => theme.sizes.touch}px;
  margin-right: -${({ theme }) => theme.spacing.sm}px;
`;

export const Fill = styled.View`
  flex: 1;
  min-width: 0px;
`;

/** Embaixo do campo: o que o app entendeu e "Outra sala". */
export const Under = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: ${({ theme }) => theme.spacing.sm}px;
  min-height: 30px;
`;

export const Hint = styled.View`
  flex-direction: row;
  flex-shrink: 1;
  align-items: center;
  gap: 6px;
  padding: 6px 0px;
`;

export const HintText = styled(Text)`
  flex-shrink: 1;
`;

/** O alvo de 48dp sem afastar as linhas. */
export const ANOTHER_ROOM = {
  marginLeft: 'auto',
  marginVertical: -9,
  marginRight: -8,
} as const;

/** Dentro do campo, sem passar da altura dele. */
export const REMOVE_ROOM = { marginLeft: -8, height: 46 } as const;

/** Os blocos e as horas, na largura toda da folha. */
export const Choices = styled.View`
  padding: ${({ theme }) => theme.spacing.xs}px 0px
    ${({ theme }) => theme.spacing.sm}px;
`;

/** As salas do Aluno Online, embaixo do campo do dia. */
export const Suggestions = styled.View`
  padding-top: ${({ theme }) => theme.spacing.sm}px;
`;

export const Foot = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

export const FootNote = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

/** Lado a lado; com letra grande, um embaixo do outro. */
export const FootButtons = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

/** Cresce só quando fica sozinho na linha, para o texto ir para o meio. */
export const Secondary = styled.View`
  flex-grow: 1;
`;

export const Primary = styled.View`
  flex-grow: 99;
`;
