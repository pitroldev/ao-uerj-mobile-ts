import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { ClassNotice } from '@features/CampusNow/CampusContext';
import { asksOne, ClassAnswer } from '@features/Rooms/ClassAnswer';
import { RoomNews } from '@features/Rooms/RoomNews';
import { useNavigation } from '@react-navigation/native';
import { hasMapLocation } from '@root/modules/campus-map/domain/parseLocation';
import { useTheme } from 'styled-components/native';

import {
  Card,
  Button,
  Icon,
  Section,
  SHIFT_LABEL,
  StatusLabel,
  Text,
  type IconName,
} from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import {
  classEvaluation,
  type Evaluation,
} from '@root/modules/evaluations/domain/evaluations';
import { TYPE_LABEL } from '@root/modules/evaluations/presentation/evaluationText';
import type { ClassRooms } from '@root/modules/rooms/domain/rooms';
import { roomButton } from '@root/modules/rooms/presentation/roomText';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';

import {
  classProgress,
  classRooms,
  duration,
  findNextClass,
  findNextClassToday,
  leftVerb,
  mapLocation,
  minutesLabel,
  minutesOfDay,
  roomIndexAt,
  roomLine,
  shiftOf,
  slotRange,
  slotsBetween,
  WEEKDAY_NAMES,
  weekdayOf,
  type ClassRoom,
  type NextClass,
} from '../scheduleFormat';
import {
  Actions,
  Chevron,
  ElapsedBar,
  Main,
  MetaRow,
  News,
  Row,
  RowTag,
  TimeColumn,
  Until,
} from './NextClassCard.styles';

type Props = {
  /** A grade com as salas que valem (as do aluno, da turma e do portal). */
  data: AttendedClassesSchedule[];
  now: Date;
  /** Toque na aula: abre "Disciplinas em Curso" com a disciplina em foco. */
  onPress: (item: AttendedClassesSchedule) => void;
  /** Provas e trabalhos anotados: a aula avisa quando tem prova nela. */
  evaluations?: readonly Evaluation[];
  /** O botão "Ver no mapa" abaixo do card (Personalizar o Início). */
  showMap?: boolean;
  /** Anotar a sala e responder à turma; sem isso, o card só mostra a sala. */
  rooms?: RoomControls;
};

const NO_EVALUATIONS: readonly Evaluation[] = [];

/** "Faltam 35 min", "Hoje · em 22 min" ou o dia da semana (informação neutra). */
function When({ next, now }: { next: NextClass; now: Date }) {
  if (next.ongoing) {
    const { minutesLeft } = classProgress(next.item, now);
    return (
      <Text tone="muted" numberOfLines={1}>
        {`${leftVerb(minutesLeft)} `}
        <Text weight="semibold">{duration(minutesLeft)}</Text>
      </Text>
    );
  }
  if (next.dayOffset === 0 && next.inMinutes != null) {
    return (
      <Text tone="muted" numberOfLines={1}>
        {'Hoje · '}
        <Text weight="semibold">em {duration(next.inMinutes)}</Text>
      </Text>
    );
  }
  return (
    <Text weight="semibold" numberOfLines={1}>
      {WEEKDAY_NAMES[weekdayOf(next.item)]}
    </Text>
  );
}

/** "Sala 5098 F" não quebra no meio; um nome comprido, sim. */
const unbroken = (room: string) =>
  room.length < 17 ? room.replace(/ /g, '\u00a0') : room;

/** De quem é a sala, quando não é do Aluno Online nem uma resposta da turma. */
function roomTag(
  rooms: ClassRooms | null,
): { icon: IconName; label: string } | null {
  if (rooms?.from !== 'mine') return null;
  switch (rooms.note?.origin) {
    case 'wrote':
      return { icon: 'edit', label: 'Você anotou' };
    case 'switched':
      return { icon: 'group', label: 'Da turma' };
    default:
      return null;
  }
}

type CardRowProps = {
  /** "14:20". */
  time: string;
  /** "até 17:50" ou "em 2h05". */
  until: string;
  /** Linha menor, com um fio em cima: o que vem depois. */
  after?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  children: React.ReactNode;
};

/** As colunas do card: horário, fio vertical e o resto. */
function CardRow({
  time,
  until,
  after = false,
  accessibilityLabel,
  onPress,
  children,
}: CardRowProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <Row
      $after={after}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) =>
        pressed && { backgroundColor: theme.colors.surfacePressed }
      }
    >
      <TimeColumn $fontScale={fontScale}>
        <Text
          variant={after ? 'body' : 'titleL'}
          weight="semibold"
          tabular
          maxFontSizeMultiplier={1.6}
        >
          {time}
        </Text>
        <Until variant="meta" tone="muted">
          {until}
        </Until>
      </TimeColumn>
      <Main>{children}</Main>
      <Chevron>
        <Icon
          name="chevron_right"
          size={theme.sizes.icon.lg}
          color={theme.colors.inkMuted}
        />
      </Chevron>
    </Row>
  );
}

/** "Depois: LEE 09": a aula seguinte ou a outra sala da mesma aula. */
function Later({ children }: { children: string }) {
  return (
    <Text variant="body" weight="semibold">
      <Text variant="body" tone="muted">
        {'Depois: '}
      </Text>
      {children}
    </Text>
  );
}

type ClassRowProps = {
  next: NextClass;
  now: Date;
  onPress: (item: AttendedClassesSchedule) => void;
  evaluations: readonly Evaluation[];
  /** A aula de depois da atual: linha menor, com quanto falta para começar. */
  after?: boolean;
  tag?: { icon: IconName; label: string } | null;
};

/** Uma aula do card: horário, fio vertical, disciplina, tempos e sala. */
function ClassRow({
  next,
  now,
  onPress,
  evaluations,
  after = false,
  tag = null,
}: ClassRowProps) {
  const { item } = next;
  const shift = shiftOf(item.start_time_in_minutes);
  const rooms = classRooms(item);
  // a sala de agora; as seguintes têm a linha delas
  const { room, place } =
    rooms[next.ongoing ? roomIndexAt(rooms, minutesOfDay(now)) : 0];
  const shownRoom = after ? roomLine(item) : room;
  const classDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + next.dayOffset,
  );
  const exam = classEvaluation(
    evaluations,
    subjectKey(item.class?.id ?? item.subject_id),
    toIsoDate(classDate),
    { start: item.start_time_in_minutes, end: item.end_time_in_minutes },
  );
  const examText = exam ? `${TYPE_LABEL[exam.type]} nesta aula` : null;
  const startsIn =
    after && next.inMinutes != null ? `em ${duration(next.inMinutes)}` : null;
  const label = `${[
    after ? `Depois: ${item.class.name}` : item.class.name,
    `${item.startTimeAlias} às ${item.endTimeAlias}`,
    startsIn,
    shownRoom,
    tag?.label.toLowerCase(),
    examText,
  ]
    .filter(Boolean)
    .join(', ')}. Ver disciplinas em curso`;

  return (
    <CardRow
      after={after}
      time={item.startTimeAlias}
      until={startsIn ?? `até ${item.endTimeAlias}`}
      accessibilityLabel={label}
      onPress={() => onPress(item)}
    >
      {after ? (
        <Later>{item.class.name}</Later>
      ) : (
        <Text variant="headline" weight="semibold">
          {item.class.name}
        </Text>
      )}
      <MetaRow>
        {after ? null : <StatusLabel tone={shift} label={SHIFT_LABEL[shift]} />}
        <Text variant="meta" tone="muted">
          {slotRange(item)} · {unbroken(shownRoom)}
        </Text>
      </MetaRow>
      {place && !after ? (
        <Text variant="meta" tone="muted">
          {place}
        </Text>
      ) : null}
      {tag ? <RowTag icon={tag.icon} label={tag.label} /> : null}
      {examText ? <RowTag tone="info" icon="event" label={examText} /> : null}
    </CardRow>
  );
}

/** A aula muda de sala no meio: a hora, quanto falta e para onde. */
function RoomRow({
  next: { item, dayOffset },
  now,
  room: { from, until, room, place },
  building,
  onPress,
}: {
  next: NextClass;
  now: Date;
  room: ClassRoom;
  /** O prédio da sala de antes: só aparece de novo se mudar. */
  building: string;
  onPress: (item: AttendedClassesSchedule) => void;
}) {
  const time = minutesLabel(from);
  const when =
    dayOffset === 0
      ? `em ${duration(from - minutesOfDay(now))}`
      : `até ${minutesLabel(until)}`;
  const where = place
    .split(' · ')
    .filter(part => part !== building)
    .join(' · ');
  return (
    <CardRow
      after
      time={time}
      until={when}
      accessibilityLabel={`Depois, às ${time}, ${when}: ${[room, where]
        .filter(Boolean)
        .join(', ')}. Ver disciplinas em curso`}
      onPress={() => onPress(item)}
    >
      <Later>{unbroken(room)}</Later>
      <Text variant="meta" tone="muted">
        {[slotsBetween(from, until), where].filter(Boolean).join(' · ')}
      </Text>
    </CardRow>
  );
}

/**
 * "Próxima aula" (o único card acima da dobra): horário em destaque, fio
 * vertical, disciplina, turno com ponto, tempos, sala e local. Durante a aula
 * vira "Aula atual": quanto falta para acabar, a barra do que já passou e a
 * aula de depois, se ainda houver outra no dia. Com `rooms`, o aluno anota a
 * sala que falta, e quem é da turma confirma.
 */
export const NextClassCard = React.memo(function NextClassCard({
  data,
  now,
  onPress,
  evaluations = NO_EVALUATIONS,
  showMap = true,
  rooms: controls,
}: Props) {
  const navigation = useNavigation();
  const next = findNextClass(data ?? [], now);
  if (!next) return null;

  const { item } = next;
  const { id } = item.class;
  const after = next.ongoing ? findNextClassToday(data, now) : null;
  const known = controls?.roomsFor(item) ?? null;
  const rooms = classRooms(item);
  const minutes = next.ongoing ? minutesOfDay(now) : item.start_time_in_minutes;
  const current = roomIndexAt(rooms, minutes);
  const [building] = rooms[current].place.split(' · ');
  // com um aviso ou uma pergunta na tela, a resposta vem primeiro
  const button =
    known && !known.news && !asksOne(known) ? roomButton([known]) : null;
  const onMap = showMap && hasMapLocation(item.class.uerjLocation, id);

  return (
    <Section
      title={next.ongoing ? 'Aula atual' : 'Próxima aula'}
      note={<When next={next} now={now} />}
    >
      <Card padding={0}>
        {next.ongoing ? (
          // o título já diz quanto falta: a barra é só para os olhos
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <ElapsedBar
              thin
              value={classProgress(item, now).elapsed}
              accessibilityLabel="Quanto da aula já passou"
            />
          </View>
        ) : null}
        <ClassRow
          next={next}
          now={now}
          onPress={onPress}
          evaluations={evaluations}
          tag={roomTag(known)}
        />
        {rooms.slice(current + 1).map(room => (
          <RoomRow
            key={room.from}
            next={next}
            now={now}
            room={room}
            building={building}
            onPress={onPress}
          />
        ))}
        {known && controls ? (
          <ClassAnswer rooms={known} subjectId={id} controls={controls} />
        ) : null}
        {after ? (
          <ClassRow
            after
            next={after}
            now={now}
            onPress={onPress}
            evaluations={evaluations}
          />
        ) : null}
      </Card>
      {known?.news && controls ? (
        <News>
          <RoomNews rooms={known} subjectId={id} controls={controls} />
        </News>
      ) : null}
      {next.dayOffset === 0 ? (
        <ClassNotice mode="next" schedule={[item]} now={now} />
      ) : null}
      {onMap || button ? (
        <Actions>
          {onMap ? (
            <Button
              // com a aula de depois logo acima, "no mapa" precisa dizer qual sala
              label={after ? 'Ver sala atual no mapa' : 'Ver no mapa'}
              icon="location_on"
              variant="text"
              onPress={() =>
                navigation.navigate('Mapa', {
                  location: mapLocation(item, minutes),
                  subjectId: id,
                })
              }
            />
          ) : null}
          {button ? (
            <Button
              label={button.label}
              accessibilityLabel={`${button.label} de ${item.class.name}`}
              icon="edit"
              variant="text"
              onPress={() =>
                controls?.edit({ task: button.task, subjectId: id })
              }
            />
          ) : null}
        </Actions>
      ) : null}
    </Section>
  );
});
