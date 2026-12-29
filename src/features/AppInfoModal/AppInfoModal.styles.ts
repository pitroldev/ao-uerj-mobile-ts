import styled from 'styled-components/native';

import { List, Text } from '@components/ui';

/** ".sheet-desc": frase de abertura da folha. */
export const Description = styled(Text)`
  margin-bottom: ${({ theme }) => theme.spacing.md}px;
`;

/** O grupo de baixo, "E também". */
export const Others = styled(List)`
  margin-top: ${({ theme }) => theme.spacing.xxl}px;
`;
