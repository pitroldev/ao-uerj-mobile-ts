import { StyleSheet } from 'react-native';
import styled from 'styled-components/native';

import { Card, Text } from '@components/ui';

/** Nome da disciplina com turma e período; à direita, os outros períodos. */
export const ChatHeader = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 4px;
`;

export const ChatTitle = styled.View`
  flex: 1;
  gap: 2px;
`;

/** Aviso de conexão/atualização, fixo entre o cabeçalho e a conversa. */
export const NoticeSlot = styled.View`
  padding: 12px ${({ theme }) => theme.layout.gutter}px 0px;
  margin-bottom: -16px;
`;

/** ".chat-hint": dica tracejada da conversa vazia. */
export const Hint = styled(Card)`
  flex-direction: row;
  align-items: flex-start;
  gap: 12px;
  margin-top: 12px;
`;

export const HintText = styled(Text)`
  flex: 1;
`;

/** ".composer": campo que cresce até ~5 linhas e o botão de enviar. */
export const Composer = styled.View`
  flex-direction: row;
  align-items: flex-end;
  gap: 8px;
`;

export const styles = StyleSheet.create({
  /** À direita sobra menos: o botão de 48 já traz a folga dele. */
  header: {
    paddingTop: 20,
    paddingLeft: 20,
    paddingRight: 8,
    paddingBottom: 10,
  },
  composerField: { flex: 1, minWidth: 0 },
  /** Uma linha como o campo do protótipo; cresce com o texto até ~5 linhas. */
  composerInput: { minHeight: 0, maxHeight: 128 },
});
