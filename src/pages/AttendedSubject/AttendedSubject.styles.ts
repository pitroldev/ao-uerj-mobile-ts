import { StyleSheet } from 'react-native';
import styled from 'styled-components/native';

import { IconButton, Text } from '@components/ui';
import { spacing } from '@root/themes/tokens';

export const styles = StyleSheet.create({
  /** A primeira seção fica mais perto do nome da disciplina. */
  first: { marginTop: spacing.xl },
  /** Quantos dias faltam, no meio da altura da linha. */
  left: { alignSelf: 'center' },
});

/** Turma, professor e horários, logo abaixo do nome. */
export const About = styled.View`
  margin-top: ${({ theme }) => theme.spacing.xs}px;
  gap: ${({ theme }) => theme.spacing.xxs}px;
`;

/** Botões de texto no meio do conteúdo: o ícone alinha com o texto de cima. */
export const Buttons = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  margin: 0px 0px -${({ theme }) => theme.spacing.sm}px -11px;
`;

/** O lápis de trocar a sala, na altura do nome dela. */
export const Pencil = styled(IconButton)`
  margin-top: -10px;
`;

/** Linhas de um esqueleto. */
export const Lines = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
`;

/* -------------------------------------------------------------------- notas */

/** O resumo das notas quando a letra não o deixa ao lado do título. */
export const Summary = styled.View`
  margin: -${({ theme }) => theme.spacing.xs}px 0px
    ${({ theme }) => theme.spacing.md}px;
`;

export const Strip = styled.View`
  flex-direction: row;
  align-items: flex-start;
  gap: 14px;
`;

/** A nota e o nome da prova embaixo. */
export const Column = styled.View`
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;

/* ------------------------------------------------------------------- faltas */

/** Os quadradinhos e o que ainda cabe: um toque só. */
export const AbsencesLine = styled.Pressable`
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

/** Um quadradinho por tempo que cabe faltar, em linhas de 15. */
export const Squares = styled.View`
  max-width: 420px;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;

export const SquareRow = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;

export const Square = styled.View<{ $state: 'free' | 'missed' | 'none' }>`
  flex: 1;
  aspect-ratio: 1;
  border-width: ${({ theme, $state }) =>
    $state === 'none' ? 0 : theme.borders.hairline}px;
  border-color: ${({ theme, $state }) =>
    $state === 'missed' ? theme.status.bad.ink : theme.colors.ruleStrong};
  border-radius: ${({ theme }) => theme.radii.xs}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme, $state }) =>
    $state === 'missed' ? theme.status.bad.ink : 'transparent'};
`;

/** A dica do calendário, até a primeira falta ou prova. */
export const FirstTime = styled(Text)`
  margin-top: ${({ theme }) => theme.spacing.sm}px;
`;

/* ------------------------------------------------------------------- linhas */

/** Provas, mural e ementa: a lista do fim, com um fio em cima. */
export const Rows = styled.View`
  margin-top: ${({ theme }) => theme.spacing.xl}px;
`;
