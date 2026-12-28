import React, { useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from 'styled-components/native';

import { CountBadge, Icon, ListRow, Text } from '@components/ui';
import { messagePreview, unreadLabel } from '@features/MessageBoard/chatFormat';
import { attendedSubjects } from '@features/MessageBoard/muralSubjects';
import { useMural } from '@features/MessageBoard/useMural';
import { useIdentity } from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';

type Props = {
  subjectId: string;
  /** A grade toda: a mesma leitura da lista do mural serve aqui. */
  schedule: AttendedClassesSchedule[] | undefined;
};

/** O mural da turma: a última mensagem e quantas o aluno ainda não leu. */
export function MuralRow({ subjectId, schedule }: Props) {
  const navigation = useNavigation();
  const theme = useTheme();
  const { account } = useIdentity();
  const subjects = useMemo(() => attendedSubjects(schedule), [schedule]);
  const { conversations } = useMural(subjects);
  const conversation = conversations?.find(
    ({ subject }) => subjectKey(subject.id) === subjectKey(subjectId),
  );
  const { last, unread = 0 } = conversation ?? {};

  let preview: string | null = null;
  if (last) preview = messagePreview(last, account?.name);
  else if (conversation) preview = 'Ainda sem mensagens';

  return (
    <ListRow
      leading={<Icon name="forum" color={theme.colors.accent} />}
      title="Mural da turma"
      meta={
        // enquanto a leitura não chega (ou falha), a linha não diz nada
        preview ? (
          <Text variant="meta" tone="muted" numberOfLines={1}>
            {preview}
          </Text>
        ) : undefined
      }
      trailing={<CountBadge count={unread} />}
      chevron={unread === 0}
      onPress={() =>
        navigation.navigate('Mural de Mensagens', {
          subjectId,
          sourceRoute: 'Disciplina',
        })
      }
      accessibilityLabel={['Mural da turma', unreadLabel(unread), preview]
        .filter(Boolean)
        .join(', ')}
    />
  );
}
