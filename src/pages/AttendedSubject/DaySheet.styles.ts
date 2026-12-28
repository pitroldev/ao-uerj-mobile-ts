import styled from 'styled-components/native';

import { Text } from '@components/ui';

/** A hora e a sala do dia, embaixo dos tipos. */
export const Hint = styled(Text)`
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

/** As linhas da folha, que vão de borda a borda. */
export const SheetRows = styled.View`
  margin-top: ${({ theme }) => theme.spacing.sm}px;
`;
