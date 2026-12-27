import React from 'react';

import { Notice, Text } from '@components/ui';
import { bareRoom } from '@features/AttendedClassesSchedule/scheduleFormat';
import type { ClassRooms } from '@root/modules/rooms/domain/rooms';
import {
  colleaguesText,
  listText,
  orderText,
} from '@root/modules/rooms/presentation/roomText';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';

/**
 * Chegou outra sala. A do Aluno Online já vale, e o aluno diz se é isso; a da
 * turma só entra se ele quiser. Duas salas sem o dia pedem a de cada um.
 */
export function RoomNews({
  rooms,
  subjectId,
  controls,
}: {
  rooms: ClassRooms;
  subjectId: string;
  controls: RoomControls;
}) {
  const { news, note, officialRooms } = rooms;
  if (!news) return null;
  if (news.kind === 'undated')
    return (
      <Notice
        tone="info"
        text={`O Aluno Online mandou ${officialRooms.length} salas sem dizer o dia.`}
        action={{
          label: 'Dizer a sala de cada dia',
          onPress: () => controls.edit({ task: 'days', subjectId }),
        }}
      />
    );
  const keep = {
    label: 'Manter a minha',
    accessibilityLabel: 'Manter a sala que eu anotei',
    onPress: () => controls.keep(rooms),
  };
  if (news.kind === 'official')
    return (
      <Notice
        tone="info"
        action={{ label: 'Certo', onPress: () => controls.accept(rooms) }}
        secondaryAction={keep}
      >
        <Text variant="meta">
          {'O Aluno Online informou '}
          <Text variant="meta" weight="semibold">
            {officialRooms.map(bareRoom).join(' e ')}
          </Text>
          {note
            ? `. Você tinha anotado ${listText(note.segments, subjectId)}.`
            : '.'}
        </Text>
      </Notice>
    );
  const theirs = orderText(news.option.segments, subjectId);
  return (
    <Notice
      tone="info"
      icon="group"
      action={{
        label: `Usar ${theirs}`,
        onPress: () => controls.agree(rooms, news.option, 'switched'),
      }}
      secondaryAction={keep}
    >
      <Text variant="meta">
        {`${colleaguesText(news.option.others)} anotaram `}
        <Text variant="meta" weight="semibold">
          {theirs}
        </Text>
        . A sala mudou?
      </Text>
    </Notice>
  );
}
