import React from 'react';
import { View } from 'react-native';

import { StatusLabel, Text } from '@components/ui';
import { SeatAlertSwitch } from '@features/SeatAlerts/SeatAlertSwitch';
import type { SubjectClassesSchedule } from '@root/modules/academics/domain/models';
import { groupSchedule } from '@root/modules/academics/presentation/classSchedule';
import {
  classSeats,
  isFull,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import { useSeatAlerts } from '@root/modules/seat-alerts/presentation/useSeatAlerts';

import { requestsText, seatInfo } from '../subjectFormat';
import {
  AlertSlot,
  ClassHead,
  ClassItem,
  Details,
  SeatCount,
  SeatDrawing,
} from './ClassList.styles';
import { Seats } from './Seats';

type Props = {
  classes: SubjectClassesSchedule[];
  /** O código de `subjectKey` e o nome, para o aviso de vaga. */
  subjectId: string;
  subjectName: string;
};

/** O aviso de vaga da turma lotada (ou já ligado); fora disso, nada. */
function ClassAlert({
  item,
  subjectId,
  subjectName,
  alerts,
}: Omit<Props, 'classes'> & {
  item: SubjectClassesSchedule;
  /** Os avisos do aluno; `null` onde não há como avisar. */
  alerts: ReturnType<typeof useSeatAlerts>;
}) {
  const [seats] = classSeats({ classes: [item] });
  if (!alerts || !seats) return null;
  const { classNumber } = seats;
  const full = isFull(seats);
  const alert = alerts.find(
    other => other.subjectId === subjectId && other.classNumber === classNumber,
  );
  if (!full && !alert) return null;
  return (
    <AlertSlot>
      <SeatAlertSwitch
        target={{ subjectId, subjectName, classNumber }}
        full={full}
        alert={alert}
      />
    </AlertSlot>
  );
}

const NO_SEATS = 'Vagas não informadas';

/** A turma inteira num bloco só, para quem ouve a tela. */
function ClassInfo({ item }: { item: SubjectClassesSchedule }) {
  const seats = seatInfo(item);
  const requests = requestsText(item);
  const teachers = (item.teachers ?? []).filter(Boolean).join(', ');
  const schedule = groupSchedule(item.schedule);
  const number = `Turma ${item.classNumber ?? '–'}`;
  const people = [teachers, requests].filter(Boolean).join(' · ');

  return (
    <View
      accessible
      accessibilityLabel={[
        number,
        item.hasPreference ? 'Preferencial' : null,
        seats?.accessibilityLabel ?? NO_SEATS,
        ...schedule.map(group => group.accessibilityLabel),
        teachers,
        requests,
      ]
        .filter(Boolean)
        .join('. ')}
    >
      <ClassHead>
        <Text variant="meta" tone="muted">
          {number}
        </Text>
        {item.hasPreference ? (
          <StatusLabel tone="accent" icon="star" label="Preferencial" />
        ) : null}
      </ClassHead>
      {seats ? (
        <SeatCount>
          <Text variant="display" tone={seats.full ? 'bad' : 'ink'} tabular>
            {seats.headline}
          </Text>
          {seats.detail ? (
            <Text variant="body" tone="muted" tabular>
              {seats.detail}
            </Text>
          ) : null}
        </SeatCount>
      ) : (
        <Text variant="body" tone="muted">
          {NO_SEATS}
        </Text>
      )}
      {seats?.seats ? (
        <SeatDrawing>
          <Seats taken={seats.seats.taken} total={seats.seats.total} />
        </SeatDrawing>
      ) : null}
      {schedule.length || people ? (
        <Details>
          {schedule.map(group => (
            <Text key={group.text} variant="body" weight="medium">
              {group.text}
            </Text>
          ))}
          {people ? (
            <Text variant="meta" tone="muted">
              {people}
            </Text>
          ) : null}
        </Details>
      ) : null}
    </View>
  );
}

/**
 * As turmas da disciplina: quantas vagas sobram, uma cadeira para cada lugar,
 * o horário, quem dá a aula e quantos pediram. A turma lotada ganha o
 * interruptor do aviso de vaga.
 */
export function ClassList({ classes, subjectId, subjectName }: Props) {
  const alerts = useSeatAlerts();
  return classes.map((item, index) => (
    <ClassItem
      key={`${item.classNumber ?? 'turma'}-${index}`}
      $last={index === classes.length - 1}
    >
      <ClassInfo item={item} />
      <ClassAlert
        item={item}
        subjectId={subjectId}
        subjectName={subjectName}
        alerts={alerts}
      />
    </ClassItem>
  ));
}
