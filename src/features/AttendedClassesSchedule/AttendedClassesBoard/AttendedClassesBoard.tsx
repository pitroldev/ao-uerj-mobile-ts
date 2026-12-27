import React from 'react';
import { View } from 'react-native';
import styled, { useTheme } from 'styled-components/native';
import { useNavigation } from '@react-navigation/native';

import {
  BottomSheet,
  Button,
  ListRow,
  ProgressBar,
  StatusLabel,
  Text,
} from '@components/ui';
import { hasMapLocation } from '@root/modules/campus-map/domain/parseLocation';
import { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { useSubjectLoads } from '@root/modules/academics/presentation/useSubjectLoads';
import {
  absenceLimit,
  absentSlots,
  attendanceSummary,
  slotCount,
} from '@root/modules/attendance/domain/attendance';
import { useAttendance } from '@root/modules/attendance/presentation/useAttendance';
import { roomButton } from '@root/modules/rooms/presentation/roomText';
import type {
  RoomControls,
  RoomRequest,
} from '@root/modules/rooms/presentation/useRooms';

import { attendanceTone, remainingText, usedText } from '../attendanceText';
import {
  classAddress,
  hasClassTime,
  isCanceled,
  locationText,
  meetingSummary,
  plural,
  WEEKDAY_SHORT,
  weekdayOf,
} from '../scheduleFormat';

type Subject = AttendedClassesSchedule['class'];

type Props = {
  visible: boolean;
  onClose: () => void;
  data: AttendedClassesSchedule[];
  /** Disciplina tocada na agenda: aparece destacada na lista. */
  focusId?: string | null;
  /**
   * "Faltas" numa disciplina: esta folha fecha, e quem a mostra abre a das
   * faltas em `onClosed` (no iOS, um modal não abre enquanto outro sai).
   */
  onAttendancePress?: (subject: Subject) => void;
  /** As salas de cada aula: dizem se falta anotar ou se dá para trocar. */
  roomsFor?: RoomControls['roomsFor'];
  /** "Anotar sala" numa disciplina: como nas faltas, esta folha fecha antes. */
  onRoomPress?: (request: RoomRequest) => void;
  /** A folha terminou de descer. */
  onClosed?: () => void;
};

/** Barra de faltas e contagem, na largura do texto da linha. */
const AbsenceLine = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md}px;
  margin-top: ${({ theme }) => theme.spacing.sm}px;
`;

const AbsenceBar = styled.View`
  flex: 1;
`;

/**
 * A sala da disciplina: uma linha, ou uma por dia quando elas mudam ("Ter:
 * Sala 5098 F · Pav. João Lyra Filho · 5º andar · Bloco F").
 */
function addresses(meetings: AttendedClassesSchedule[]): string[] {
  const lines = meetings.map(item => ({
    day: WEEKDAY_SHORT[weekdayOf(item)],
    text:
      (item.rooms && classAddress(item)) ||
      locationText(item.class.uerjLocation, item.class.id),
  }));
  return lines.every(({ text }) => text === lines[0].text)
    ? lines.slice(0, 1).map(({ text }) => text)
    : lines.map(({ day, text }) => `${day}: ${text}`);
}

/** Todas as salas da disciplina num texto só, para abrir no mapa. */
const allLocations = (meetings: AttendedClassesSchedule[]): string =>
  [
    ...new Set(
      meetings
        .map(item => item.class.uerjLocation)
        .filter(Boolean)
        .flatMap(location => location.split(' / ')),
    ),
  ].join(' / ');

/** "Ver no mapa", "Faltas" e a sala, lado a lado e alinhados ao texto. */
const Actions = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  margin-top: -${({ theme }) => theme.spacing.sm}px;
  padding: 0px ${({ theme }) => theme.layout.gutter - 12}px;
`;

/**
 * Folha "Disciplinas em Curso": as disciplinas da grade (ativas primeiro e,
 * no fim, as canceladas com o rótulo), com turma, horários, sala, sala
 * virtual e as faltas marcadas no aparelho. Tocar numa disciplina abre a
 * Pesquisa de Disciplinas.
 */
export const AttendedClassesBoard = React.memo(function AttendedClassesBoard({
  visible,
  onClose,
  data,
  focusId,
  onAttendancePress,
  roomsFor,
  onRoomPress,
  onClosed,
}: Props) {
  const safeData = data ?? [];
  const subjects = safeData.reduce((acc, c) => {
    if (c.class && !acc.some(s => s.id === c.class.id)) {
      acc.push(c.class);
    }
    return acc;
  }, [] as Subject[]);
  const active = subjects.filter(s => s.status !== 'CANCELED');

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      title="Disciplinas em Curso"
      meta={plural(active.length, 'ativa', 'ativas')}
    >
      <ClassesList
        data={safeData}
        subjects={subjects}
        focusId={focusId}
        onClose={onClose}
        onAttendancePress={onAttendancePress}
        roomsFor={roomsFor}
        onRoomPress={onRoomPress}
      />
    </BottomSheet>
  );
});

/** O conteúdo da folha: só monta aberta (lê as faltas e o histórico). */
function ClassesList({
  data,
  subjects,
  focusId,
  onClose,
  onAttendancePress,
  roomsFor,
  onRoomPress,
}: Pick<
  Props,
  | 'data'
  | 'focusId'
  | 'onClose'
  | 'onAttendancePress'
  | 'roomsFor'
  | 'onRoomPress'
> & { subjects: Subject[] }) {
  const navigation = useNavigation();
  const theme = useTheme();
  const { absences } = useAttendance();
  const { loads, loading } = useSubjectLoads();
  const active = subjects.filter(s => s.status !== 'CANCELED');
  const canceled = subjects.filter(s => s.status === 'CANCELED');

  function handleOnPress(item: Subject) {
    onClose();
    navigation.navigate('Pesquisa de Disciplinas', {
      subjectId: item.id,
      sourceRoute: 'Início',
    });
  }

  function renderAbsences(item: Subject, meetings: AttendedClassesSchedule[]) {
    const key = subjectKey(item.id);
    const summary = attendanceSummary(
      absentSlots(absences, key),
      absenceLimit(loads.get(key)?.workload),
    );
    const tone = attendanceTone(summary);
    const slotsPerClass = Math.max(
      0,
      ...meetings.map(c =>
        slotCount(c.start_time_in_minutes, c.end_time_in_minutes),
      ),
    );
    return {
      facts: (
        <StatusLabel
          tone={tone}
          label={remainingText(summary, slotsPerClass, loading)}
          lines={2}
        />
      ),
      bar: (
        <AbsenceLine>
          {summary.limit !== null ? (
            <AbsenceBar>
              <ProgressBar
                value={summary.limit ? summary.used / summary.limit : 1}
                tone={tone === 'neutral' ? 'accent' : tone}
                accessibilityLabel={`Faltas em ${item.name}: ${usedText(summary)}`}
              />
            </AbsenceBar>
          ) : null}
          <Text variant="meta" tone="muted" tabular>
            {`${usedText(summary)} de falta`}
          </Text>
        </AbsenceLine>
      ),
    };
  }

  function renderItem(item: Subject) {
    const { id, name } = item;
    const meetings = data.filter(c => c.class?.id === id && !isCanceled(c));
    const isItemCanceled = item.status === 'CANCELED';
    // estágio, TCC: sem aulas na grade, não há sala certa nem faltas por aula
    const timed = meetings.filter(hasClassTime);
    const untimed = !timed.length;
    const location = untimed ? item.uerjLocation : allLocations(timed);
    const room = hasMapLocation(location, id);
    const meta = isItemCanceled
      ? undefined
      : [
          ...meetingSummary(meetings),
          ...(untimed
            ? room
              ? [locationText(location, id)]
              : []
            : addresses(timed)),
          ...(item.avaLocation
            ? [`Sala virtual (AVA): ${item.avaLocation}`]
            : []),
        ];
    const absenceInfo =
      isItemCanceled || untimed ? null : renderAbsences(item, meetings);
    const hasMap = !isItemCanceled && room;
    const button =
      onRoomPress &&
      roomButton(timed.flatMap(meeting => roomsFor?.(meeting) ?? []));
    return (
      <React.Fragment key={id}>
        <ListRow
          title={name}
          code={id}
          subtitle={`Turma ${item.class}`}
          meta={meta}
          facts={
            isItemCanceled ? (
              <StatusLabel tone="neutral" icon="block" label="Cancelada" />
            ) : (
              absenceInfo?.facts
            )
          }
          highlighted={focusId === id}
          chevron
          onPress={() => handleOnPress(item)}
          accessibilityHint="Abre a Pesquisa de Disciplinas"
        >
          {absenceInfo?.bar}
        </ListRow>
        {hasMap ||
        button ||
        (!isItemCanceled && !untimed && onAttendancePress) ? (
          <Actions>
            {!isItemCanceled && !untimed && onAttendancePress ? (
              <Button
                label="Faltas"
                accessibilityLabel={`Marcar faltas em ${name}`}
                icon="event_busy"
                variant="text"
                onPress={() => {
                  onAttendancePress(item);
                  onClose();
                }}
              />
            ) : null}
            {hasMap ? (
              <Button
                label="Ver no mapa"
                accessibilityLabel={`Ver sala de ${name} no mapa`}
                icon="location_on"
                variant="text"
                onPress={() => {
                  onClose();
                  navigation.navigate('Mapa', { location, subjectId: id });
                }}
              />
            ) : null}
            {button ? (
              <Button
                label={button.label}
                accessibilityLabel={`${button.label} de ${name}`}
                icon="edit"
                variant="text"
                onPress={() => {
                  onRoomPress?.({ task: button.task, subjectId: id });
                  onClose();
                }}
              />
            ) : null}
          </Actions>
        ) : null}
      </React.Fragment>
    );
  }

  return (
    <View style={{ marginHorizontal: -theme.layout.gutter }}>
      {[...active, ...canceled].map(renderItem)}
    </View>
  );
}
