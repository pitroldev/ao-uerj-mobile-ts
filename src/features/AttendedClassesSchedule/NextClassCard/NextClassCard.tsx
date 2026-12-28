import React from 'react';
import { ClassNotice } from '@features/CampusNow/CampusContext';
import { asksOne, ClassAnswer } from '@features/Rooms/ClassAnswer';
import { RoomNews } from '@features/Rooms/RoomNews';
import { useNavigation } from '@react-navigation/native';
import { hasMapLocation } from '@root/modules/campus-map/domain/parseLocation';

import {
  Card,
  Button,
  Section,
  SHIFT_LABEL,
  StatusLabel,
  Text,
  type IconName,
} from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
import { roomButton } from '@root/modules/rooms/presentation/roomText';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';

import {
  classRooms,
  duration,
  findNextClass,
  findNextClassToday,
  mapLocation,
  minutesOfDay,
  roomIndexAt,
  roomLine,
  shiftOf,
  slotRange,
  type NextClass,
} from '../scheduleFormat';
import {
  CardRow,
  Elapsed,
  examText,
  Later,
  RoomRow,
  roomTag,
  unbroken,
  When,
} from './ClassRows';
import { Actions, MetaRow, News, RowTag } from './NextClassCard.styles';

type Props = {
  /** A grade com as salas que valem (as do aluno, da turma e do portal). */
  data: AttendedClassesSchedule[];
  now: Date;
  /** Toque na aula: abre a tela da disciplina. */
  onPress: (item: AttendedClassesSchedule) => void;
  /** Provas e trabalhos anotados: a aula avisa quando tem prova nela. */
  evaluations?: readonly Evaluation[];
  /** O botão "Ver no mapa" abaixo do card (Personalizar o Início). */
  showMap?: boolean;
  /** Anotar a sala e responder à turma; sem isso, o card só mostra a sala. */
  rooms?: RoomControls;
};

const NO_EVALUATIONS: readonly Evaluation[] = [];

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
  const exam = examText(next, now, evaluations);
  const startsIn =
    after && next.inMinutes != null ? `em ${duration(next.inMinutes)}` : null;
  const label = `${[
    after ? `Depois: ${item.class.name}` : item.class.name,
    `${item.startTimeAlias} às ${item.endTimeAlias}`,
    startsIn,
    shownRoom,
    tag?.label.toLowerCase(),
    exam,
  ]
    .filter(Boolean)
    .join(', ')}. Ver a disciplina`;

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
          {unbroken(place)}
        </Text>
      ) : null}
      {tag ? <RowTag icon={tag.icon} label={tag.label} /> : null}
      {exam ? <RowTag tone="info" icon="event" label={exam} /> : null}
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
        {next.ongoing ? <Elapsed item={item} now={now} /> : null}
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
