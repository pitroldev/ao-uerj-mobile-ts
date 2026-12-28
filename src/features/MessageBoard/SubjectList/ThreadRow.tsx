import React from 'react';

import { CountBadge, ListRow, Text } from '@components/ui';
import type { Message } from '@root/modules/community/domain/models';

import { messagePreview, unreadLabel, whenLabel } from '../chatFormat';
import { Fill, Line } from './SubjectList.styles';

type Props = {
  name: string;
  last: Message;
  unread: number;
  now: Date;
  /** O nome da conta: a mensagem do próprio aluno aparece como "Você". */
  accountName: string | null | undefined;
  onPress: () => void;
  /** Repassado pelo `List`, que tira o fio do último item. */
  divider?: boolean;
};

/** Uma conversa com mensagem: a última, quando chegou e quantas são novas. */
export function ThreadRow({
  name,
  last,
  unread,
  now,
  accountName,
  onPress,
  divider,
}: Props) {
  const isNew = unread > 0;
  const preview = messagePreview(last, accountName);
  const when = whenLabel(last.createdAt, now);
  return (
    <ListRow
      divider={divider}
      title={
        <Line $top>
          <Fill variant="body" weight="semibold">
            {name}
          </Fill>
          <Text
            variant="caption"
            weight={isNew ? 'semibold' : 'regular'}
            tone={isNew ? 'accent' : 'muted'}
            tabular
          >
            {when}
          </Text>
        </Line>
      }
      meta={
        <Line>
          <Fill tone={isNew ? 'ink' : 'muted'} numberOfLines={1}>
            {preview}
          </Fill>
          <CountBadge count={unread} />
        </Line>
      }
      onPress={onPress}
      accessibilityLabel={[name, unreadLabel(unread), preview, when]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Abre o mural da turma"
    />
  );
}
