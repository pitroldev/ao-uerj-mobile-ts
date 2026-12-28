import styled from 'styled-components/native';

import { Notice, Text } from '@components/ui';

/** Nome e hora, ou mensagem e contagem: um texto que cresce e um curto. */
export const Line = styled.View<{ $top?: boolean }>`
  flex-direction: row;
  align-items: ${({ $top }) => ($top ? 'baseline' : 'center')};
  gap: ${({ theme }) => theme.spacing.md}px;
`;

export const Fill = styled(Text)`
  flex: 1;
`;

/** As turmas sem mensagem, abaixo das conversas. */
export const Quiet = styled.View<{ $apart: boolean }>`
  margin-top: ${({ $apart }) => ($apart ? 22 : 0)}px;
`;

export const Missing = styled(Notice)`
  margin-bottom: ${({ theme }) => theme.spacing.lg}px;
`;
