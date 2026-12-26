import React from 'react';

import { StatusLabel, Text } from '@components/ui';
import { SeatAlertSwitch } from '@features/SeatAlerts/SeatAlertSwitch';
import type { SubjectClassesSchedule } from '@root/modules/academics/domain/models';
import {
  classSeats,
  isFull,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import { useSeatAlerts } from '@root/modules/seat-alerts/presentation/useSeatAlerts';

import { groupSchedule, vacancyInfo, type VacancyInfo } from '../subjectFormat';
import {
  AlertSlot,
  Body,
  ClassBlock,
  ClassItem,
  Details,
  HeaderCell,
  HeaderNumber,
  HeaderRow,
  NumberCell,
  Teachers,
  TeachersRow,
  VacancyBar,
  VacancyCell,
  VacancyRow,
  VacancyTop,
} from './ClassesTable.styles';

type Props = {
  classes: SubjectClassesSchedule[];
  /** O código de `subjectKey` e o nome, para o aviso de vaga. */
  subjectId: string;
  subjectName: string;
};

/** Célula de vagas: "38/40", ponto + rótulo e a barra fina de 4dp. */
function Vacancy({ info }: { info: VacancyInfo }) {
  return (
    <VacancyCell>
      <VacancyTop>
        <Text variant="body" weight="semibold" tabular>
          {info.text}
        </Text>
        <StatusLabel tone={info.tone} label={info.label} />
      </VacancyTop>
      <VacancyBar
        thin
        value={info.fill}
        tone={info.tone === 'neutral' ? 'accent' : info.tone}
        accessibilityLabel={info.accessibilityLabel}
      />
    </VacancyCell>
  );
}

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

function ClassRow({ item }: { item: SubjectClassesSchedule }) {
  const uerj = item.vacancies?.uerj;
  const requested = vacancyInfo(
    'Solicitadas',
    uerj?.requestedTaken,
    uerj?.requestedAvailable,
  );
  const occupied = vacancyInfo('Ocupadas', uerj?.taken, uerj?.available);
  const teachers = item.teachers?.filter(Boolean) ?? [];
  const schedule = groupSchedule(item.schedule);
  const number = item.classNumber ?? '–';

  const summary = [
    `Turma ${number}`,
    requested.accessibilityLabel,
    occupied.accessibilityLabel,
    teachers.length
      ? `${teachers.length > 1 ? 'Docentes' : 'Docente'}: ${teachers.join(
          ', ',
        )}`
      : '',
    item.hasPreference ? 'Preferencial' : '',
    ...schedule.map(group => group.accessibilityLabel),
  ]
    .filter(Boolean)
    .join('. ');

  const hasTeacherLine = teachers.length > 0 || Boolean(item.hasPreference);

  return (
    <ClassBlock accessible accessibilityLabel={summary}>
      <NumberCell>
        <Text variant="headline" tabular>
          {number}
        </Text>
      </NumberCell>
      <Body>
        <VacancyRow>
          <Vacancy info={requested} />
          <Vacancy info={occupied} />
        </VacancyRow>
        <Details>
          {hasTeacherLine ? (
            <TeachersRow>
              {teachers.length ? (
                <Teachers>{teachers.join(', ')}</Teachers>
              ) : null}
              {item.hasPreference ? (
                <StatusLabel tone="accent" icon="star" label="Preferencial" />
              ) : null}
            </TeachersRow>
          ) : null}
          {schedule.map(group => (
            <Text key={group.text} variant="meta" tone="muted">
              {group.text}
            </Text>
          ))}
        </Details>
      </Body>
    </ClassBlock>
  );
}

/**
 * Turmas da disciplina como tabela compacta de fios (".tt"): número da turma,
 * vagas Solicitadas e Ocupadas (x/y, saúde com ponto + rótulo e barra fina) e,
 * na segunda linha, docentes, Preferencial e horários agrupados. A turma lotada
 * ganha o interruptor do aviso de vaga.
 */
export const ClassesTable = ({ classes, subjectId, subjectName }: Props) => {
  const alerts = useSeatAlerts();
  return (
    <>
      <HeaderRow
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <HeaderNumber>
          <Text variant="caption" tone="muted">
            Turma
          </Text>
        </HeaderNumber>
        <HeaderCell>
          <Text variant="caption" tone="muted">
            Solicitadas
          </Text>
        </HeaderCell>
        <HeaderCell $last>
          <Text variant="caption" tone="muted">
            Ocupadas
          </Text>
        </HeaderCell>
      </HeaderRow>
      {classes.map((item, index) => (
        <ClassItem key={`${item.classNumber ?? 'turma'}-${index}`}>
          <ClassRow item={item} />
          <ClassAlert
            item={item}
            subjectId={subjectId}
            subjectName={subjectName}
            alerts={alerts}
          />
        </ClassItem>
      ))}
    </>
  );
};
