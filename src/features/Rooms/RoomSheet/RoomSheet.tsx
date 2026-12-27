import React, { useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, useWindowDimensions } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useTheme } from 'styled-components/native';

import {
  BottomSheet,
  Button,
  Icon,
  ListRow,
  snackbar,
  Tag,
  Text,
} from '@components/ui';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import {
  draftAnswers,
  draftSegments,
  draftState,
  subjectDrafts,
  type FieldPosition,
  type SubjectDraft,
} from '@root/modules/rooms/domain/roomDraft';
import type { RoomsMemory } from '@root/modules/rooms/domain/rooms';
import {
  classTimes,
  NOT_SAVED,
  roomsTag,
  savedText,
  SHEET_TITLE,
} from '@root/modules/rooms/presentation/roomText';
import type { RoomRequest } from '@root/modules/rooms/presentation/useRooms';

import {
  Foot,
  FootButtons,
  FootNote,
  Item,
  Primary,
  Secondary,
  Subject,
} from './RoomSheet.styles';
import { SubjectRooms } from './SubjectRooms';

type Props = {
  visible: boolean;
  request: RoomRequest;
  /** A grade como o Aluno Online a mandou, sem as salas anotadas. */
  portal: readonly AttendedClassesSchedule[];
  memory: RoomsMemory;
  /** Dá para mandar à turma; senão, a sala fica só no celular. */
  canShare: boolean;
  onClose: () => void;
};

/**
 * Com o teclado aberto, a altura (em dp, na letra normal) em que ainda cabem o
 * campo, a pergunta do bloco e o rodapé.
 */
const ROOM_FOR_FOOTER = 460;

/**
 * Anotar a sala: uma linha por aula da semana, com o dia à esquerda. A sala de
 * um dia vale para os outros até o aluno escrever neles, e uma aula pode ter
 * mais de uma sala. Embaixo, quem vai ver: a turma ou só ele.
 */
export function RoomSheet({
  visible,
  request: { task, subjectId },
  portal,
  memory,
  canShare,
  onClose,
}: Props) {
  const { rooms } = useAppServices();
  const [subjects, setSubjects] = useState(() =>
    subjectDrafts(
      portal,
      memory,
      task === 'note' ? { first: subjectId } : { only: subjectId },
    ),
  );
  const [openId, setOpenId] = useState(subjects[0]?.id);
  // só o que o aluno viu é salvo: a sala de um colega numa disciplina fechada
  // não vira resposta dele
  const [seen, setSeen] = useState<readonly string[]>([openId]);
  const [active, setActive] = useState<FieldPosition | null>(null);
  const [saving, setSaving] = useState<'class' | 'me' | null>(null);
  // fechar e abrir de novo durante o envio não pode fechar a folha nova
  const current = useRef(false);
  useLayoutEffect(() => {
    current.current = visible;
    return () => {
      current.current = false;
    };
  }, [visible]);

  const chosen = subjects.filter(({ id }) => seen.includes(id));
  const { invalid, filled, shareable, erased } = draftState(chosen);

  const open = (id: string) => {
    setOpenId(id);
    setSeen(ids => (ids.includes(id) ? ids : [...ids, id]));
    setActive({ day: 0, field: 0 });
  };

  const save = async (shared: boolean) => {
    if (saving) return;
    Keyboard.dismiss();
    setSaving(shared ? 'class' : 'me');
    const answers = draftAnswers(chosen);
    try {
      const delivery = await rooms.save(answers, shared);
      if (current.current) onClose();
      const { title, detail } = savedText({
        task,
        delivery,
        shared,
        erased: !filled,
        many: chosen.filter(hasRoom).length > 1,
      });
      snackbar.success(title, detail);
    } catch {
      setSaving(null);
      snackbar.error(...NOT_SAVED);
    }
  };

  // numa tela baixa, o rodapé e o teclado juntos esconderiam a pergunta do
  // bloco: ele espera o teclado fechar
  const { height, fontScale } = useWindowDimensions();
  const keyboard = useKeyboardState(state =>
    state.isVisible ? state.height : 0,
  );
  const cramped =
    keyboard > 0 && height - keyboard < ROOM_FOR_FOOTER * fontScale;

  const nothing = invalid || !(filled || erased);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={SHEET_TITLE[task]}
      footer={
        cramped ? undefined : (
          <Footer
            canShare={canShare}
            saving={saving}
            mine={!nothing}
            ours={!nothing && (shareable || !filled)}
            onSave={shared => {
              void save(shared);
            }}
          />
        )
      }
    >
      {subjects.map((subject, index) => (
        <Item key={subject.id} $first={index === 0}>
          {subject.id === openId ? (
            <Subject $first={index === 0}>
              <Text variant="body" weight="semibold" accessibilityRole="header">
                {subject.name}
              </Text>
              <SubjectRooms
                subject={subject}
                active={active}
                canShare={canShare}
                onActivate={setActive}
                onEdit={edit =>
                  setSubjects(list =>
                    list.map(item =>
                      item.id === subject.id
                        ? { ...item, days: edit(item.days) }
                        : item,
                    ),
                  )
                }
              />
            </Subject>
          ) : (
            <ClosedSubject subject={subject} onPress={() => open(subject.id)} />
          )}
        </Item>
      ))}
    </BottomSheet>
  );
}

const roomsIn = ({ id, days }: SubjectDraft) =>
  days.map(day => draftSegments(day, id));
const hasRoom = (subject: SubjectDraft) =>
  roomsIn(subject).some(segments => segments.length > 0);

/** Uma disciplina fechada: quando é a aula, e a sala que ela já tem. */
function ClosedSubject({
  subject,
  onPress,
}: {
  subject: SubjectDraft;
  onPress: () => void;
}) {
  const times = classTimes(subject.days.map(({ rooms }) => rooms.day));
  const rooms = roomsTag(roomsIn(subject), subject.id);
  return (
    <ListRow
      inset={0}
      divider={false}
      title={subject.name}
      subtitle={times}
      trailing={
        rooms ? (
          <Tag tone="good" icon="check" label={rooms} />
        ) : (
          <Text variant="buttonSmall" tone="accent">
            Anotar
          </Text>
        )
      }
      accessibilityLabel={`${subject.name}, ${times}. ${rooms || 'Anotar'}`}
      onPress={onPress}
    />
  );
}

/** Quem vai ver a sala, e o botão de cada escolha. */
function Footer({
  canShare,
  saving,
  mine,
  ours,
  onSave,
}: {
  canShare: boolean;
  saving: 'class' | 'me' | null;
  /** Há o que guardar no celular. */
  mine: boolean;
  /** Há o que a turma possa ver. */
  ours: boolean;
  onSave: (shared: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Foot>
      <FootNote>
        <Icon
          name={canShare ? 'group' : 'lock'}
          size={theme.sizes.icon.md}
          color={theme.colors.inkMuted}
        />
        <Text variant="meta" tone="muted">
          {canShare
            ? 'A turma vê a sala, não quem anotou.'
            : 'Fica só neste celular.'}
        </Text>
      </FootNote>
      {canShare ? (
        <FootButtons>
          <Secondary>
            <Button
              variant="text"
              label="Só para mim"
              loading={saving === 'me'}
              disabled={!mine || saving !== null}
              onPress={() => onSave(false)}
            />
          </Secondary>
          <Primary>
            <Button
              label="Salvar para a turma"
              loading={saving === 'class'}
              loadingLabel="Salvando…"
              disabled={!ours || saving !== null}
              onPress={() => onSave(true)}
            />
          </Primary>
        </FootButtons>
      ) : (
        <Button
          label="Salvar"
          loading={saving === 'me'}
          loadingLabel="Salvando…"
          disabled={!mine || saving !== null}
          onPress={() => onSave(false)}
        />
      )}
    </Foot>
  );
}
