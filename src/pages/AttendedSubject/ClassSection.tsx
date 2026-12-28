import React from 'react';
import { useNavigation } from '@react-navigation/native';

import { Button, Card, Section, Text } from '@components/ui';
import {
  CardRow,
  Elapsed,
  examText,
  RoomRow,
  roomTag,
  unbroken,
  When,
} from '@features/AttendedClassesSchedule/NextClassCard/ClassRows';
import {
  News,
  RowTag,
} from '@features/AttendedClassesSchedule/NextClassCard/NextClassCard.styles';
import {
  classAddress,
  classRooms,
  findNextClass,
  mapLocation,
  minutesOfDay,
  roomAt,
  roomIndexAt,
  roomLine,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
  weekdayOf,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import { asksOne, ClassAnswer } from '@features/Rooms/ClassAnswer';
import { RoomNews } from '@features/Rooms/RoomNews';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { hasMapLocation } from '@root/modules/campus-map/domain/parseLocation';
import type { Evaluation } from '@root/modules/evaluations/domain/evaluations';
import {
  roomButton,
  type RoomTask,
} from '@root/modules/rooms/presentation/roomText';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';

import { Buttons, Pencil, styles } from './AttendedSubject.styles';

type Props = {
  /** As aulas da disciplina na semana, com as salas que valem. */
  meetings: AttendedClassesSchedule[];
  now: Date;
  evaluations: readonly Evaluation[];
  rooms: RoomControls;
};

/**
 * A aula de agora ou a próxima, com a sala em destaque (o nome da disciplina
 * já é o título da tela). Os dias em outra sala ganham uma linha cada.
 */
export function ClassSection({
  meetings,
  now,
  evaluations,
  rooms: controls,
}: Props) {
  const navigation = useNavigation();
  const next = findNextClass(meetings, now);
  if (!next) return null;

  const { item } = next;
  const { id, name, avaLocation, uerjLocation } = item.class;
  const known = controls.roomsFor(item);
  const rooms = classRooms(item);
  const minutes = next.ongoing ? minutesOfDay(now) : item.start_time_in_minutes;
  const current = roomIndexAt(rooms, minutes);
  const { room, place } = rooms[current];
  const [building] = place.split(' · ');
  const tag = roomTag(known);
  const exam = examText(next, now, evaluations);
  const onMap = hasMapLocation(uerjLocation, id);
  const address = classAddress(item);
  const elsewhere = meetings.filter(
    meeting => meeting !== item && classAddress(meeting) !== address,
  );

  // a sala que só falta em outro dia é anotada na linha dele
  const missing = elsewhere.find(
    meeting => controls.roomsFor(meeting)?.from === 'nobody',
  );
  const noted = meetings
    .filter(meeting => meeting !== missing)
    .flatMap(meeting => controls.roomsFor(meeting) ?? []);
  // com um aviso ou uma pergunta na tela, a resposta vem primeiro
  const button =
    known && (known.news || asksOne(known)) ? null : roomButton(noted);
  const edit = (task: RoomTask) => controls.edit({ task, subjectId: id });
  // "Ver no mapa" e "Trocar sala" não cabem lado a lado: a troca é o lápis
  const pencil = onMap && button?.task === 'change';

  return (
    <Section
      title={next.ongoing ? 'Aula atual' : 'Próxima aula'}
      note={<When next={next} now={now} />}
      containerStyle={styles.first}
    >
      <Card padding={0}>
        {next.ongoing ? <Elapsed item={item} now={now} /> : null}
        <CardRow
          time={item.startTimeAlias}
          until={`até ${item.endTimeAlias}`}
          trailing={
            pencil ? (
              <Pencil
                icon="edit"
                accessibilityLabel={`${button.label} de ${name}`}
                onPress={() => edit(button.task)}
              />
            ) : null
          }
        >
          <Text
            variant="headline"
            tone={roomAt(item, minutes) ? 'ink' : 'muted'}
          >
            {unbroken(room)}
          </Text>
          {place ? (
            <Text variant="meta" tone="muted">
              {unbroken(place)}
            </Text>
          ) : null}
          {avaLocation ? (
            <Text variant="meta" tone="muted">
              {`Sala virtual (AVA): ${avaLocation}`}
            </Text>
          ) : null}
          {tag ? <RowTag icon={tag.icon} label={tag.label} /> : null}
          {exam ? <RowTag tone="info" icon="event" label={exam} /> : null}
          {onMap || (button && !pencil) ? (
            <Buttons>
              {onMap ? (
                <Button
                  variant="text"
                  size="sm"
                  icon="location_on"
                  label="Ver no mapa"
                  accessibilityLabel={`Ver sala de ${name} no mapa`}
                  onPress={() =>
                    navigation.navigate('Mapa', {
                      location: mapLocation(item, minutes),
                      subjectId: id,
                      sourceRoute: 'Disciplina',
                    })
                  }
                />
              ) : null}
              {button && !pencil ? (
                <Button
                  variant="text"
                  size="sm"
                  icon="edit"
                  label={button.label}
                  accessibilityLabel={`${button.label} de ${name}`}
                  onPress={() => edit(button.task)}
                />
              ) : null}
            </Buttons>
          ) : null}
        </CardRow>
        {rooms.slice(current + 1).map(later => (
          <RoomRow
            key={later.from}
            next={next}
            now={now}
            room={later}
            building={building}
          />
        ))}
        {known ? (
          <ClassAnswer rooms={known} subjectId={id} controls={controls} />
        ) : null}
        {elsewhere.map(meeting => (
          <DayRoom
            key={`${meeting.dayNumber}-${meeting.start_time_in_minutes}`}
            meeting={meeting}
            onNote={meeting === missing ? () => edit('note') : undefined}
          />
        ))}
      </Card>
      {known?.news ? (
        <News>
          <RoomNews rooms={known} subjectId={id} controls={controls} />
        </News>
      ) : null}
    </Section>
  );
}

/** A aula de outro dia, quando ela é em outra sala ou ainda não tem uma. */
function DayRoom({
  meeting,
  onNote,
}: {
  meeting: AttendedClassesSchedule;
  /** Anota a sala que falta; sem isso, a linha só informa. */
  onNote?: () => void;
}) {
  const [{ place }, second] = classRooms(meeting);
  const room = roomLine(meeting, { hours: true });
  const address = classAddress(meeting);
  const time = meeting.startTimeAlias;
  const said = `${WEEKDAY_NAMES[weekdayOf(meeting)]}, ${time}: ${address ?? room}`;
  return (
    <CardRow
      after
      time={WEEKDAY_SHORT[weekdayOf(meeting)]}
      until={time}
      // com um botão dentro, a linha não pode ser lida como uma coisa só
      accessibilityLabel={onNote ? undefined : said}
    >
      <Text variant="body" weight="semibold" tone={address ? 'ink' : 'muted'}>
        {unbroken(room)}
      </Text>
      {place && !second ? (
        <Text variant="meta" tone="muted">
          {unbroken(place)}
        </Text>
      ) : null}
      {onNote ? (
        <Buttons>
          <Button
            variant="text"
            size="sm"
            icon="edit"
            label="Anotar sala"
            accessibilityLabel={`Anotar sala de ${meeting.class.name}`}
            onPress={onNote}
          />
        </Buttons>
      ) : null}
    </CardRow>
  );
}
