import styled from 'styled-components/native';

import { ListHeading } from '@components/ui';

/** A lista sangra até as bordas; o resto volta à margem da tela. */
export const Gutter = styled.View`
  padding: 0px ${({ theme }) => theme.layout.gutter}px;
`;

export const GroupHeading = styled(ListHeading)`
  margin-top: 22px;
`;

/** O código sozinho, sem título: só o fio em cima. */
export const GroupGap = styled.View`
  height: ${({ theme }) => theme.spacing.xl}px;
`;

/** O que vem depois da lista: o que ainda carrega ou não carregou. */
export const Ending = styled.View`
  margin-top: ${({ theme }) => theme.spacing.xl}px;
`;
