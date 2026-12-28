import React, { useMemo } from 'react';

import {
  BlockedState,
  BottomSheet,
  Button,
  EmptyState,
  ErrorState,
  List,
  ListRow,
  Notice,
  SkeletonList,
  StatusLabel,
  Text,
} from '@components/ui';
import { joinPt } from '@features/AttendedClassesSchedule/scheduleFormat';
import type { PartialRID } from '@root/modules/academics/domain/models';
import { isRidRefusal } from '@root/modules/academics/domain/rules/partialRid';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  isPortalBlocked,
  useSubjectDetails,
  useSubjectDetailsList,
} from '@root/modules/academics/presentation/queries';
import { errorMessage } from '@root/shared/errors/AppError';

import {
  otherClasses,
  requestedTimes,
  type OtherClass,
  type RequestedClass,
} from './otherClasses';
import { demandText, plural } from './ridText';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** O pedido que ficou de fora. */
  subject: PartialRID;
  /** Todos os pedidos: a turma nova precisa caber junto com eles. */
  subjects: readonly PartialRID[];
  onOpenSubject: (subject: PartialRID) => void;
};

function seatsText({ free }: OtherClass): string | null {
  if (free === null) return null;
  return free > 0 ? plural(free, 'vaga', 'vagas') : 'Sem vaga';
}

function ClassRow({
  item,
  checking,
  divider,
}: {
  item: OtherClass;
  /** Os horários dos outros pedidos ainda estão chegando. */
  checking: boolean;
  divider?: boolean;
}) {
  const { classNumber, schedule, clashes, checked, free, demand } = item;
  const title = `Turma ${classNumber}`;
  const seats = seatsText(item);
  // sem vaga sobrando, a conta explica por quê
  const crowd = free === 0 && demand ? demandText(demand) : null;
  let fit: string | null = null;
  if (clashes.length) fit = `Bate com ${joinPt(clashes)}`;
  else if (checked) fit = 'Cabe na sua grade';
  return (
    <ListRow
      divider={divider}
      title={title}
      meta={[...schedule.map(({ text }) => text), crowd]}
      trailing={
        seats ? (
          <Text
            variant="body"
            weight="semibold"
            tone={free ? 'good' : 'bad'}
            tabular
          >
            {seats}
          </Text>
        ) : undefined
      }
      accessibilityLabel={[
        title,
        ...schedule.map(group => group.accessibilityLabel),
        fit,
        seats,
        crowd,
      ]
        .filter(Boolean)
        .join('. ')}
    >
      {fit ? (
        <StatusLabel
          tone={clashes.length ? 'warn' : 'good'}
          icon={clashes.length ? 'warning' : 'check'}
          label={fit}
          lines={3}
        />
      ) : checking ? (
        <Text variant="caption" weight="regular" tone="muted">
          Vendo se cabe na sua grade…
        </Text>
      ) : null}
    </ListRow>
  );
}

/**
 * As outras turmas da disciplina em que o aluno ficou de fora: o horário, as
 * vagas que sobram e se ela cabe junto com o resto do que ele pediu. Os
 * horários dos outros pedidos só são lidos com a folha aberta.
 */
export function OtherClassesSheet({
  visible,
  onClose,
  subject,
  subjects,
  onOpenSubject,
}: Props) {
  const query = useSubjectDetails(subject.id);
  const { own, others } = useMemo(() => {
    const key = subjectKey(subject.id);
    return {
      own: subjects.filter(item => subjectKey(item.id) === key),
      others: subjects.filter(
        item => subjectKey(item.id) !== key && !isRidRefusal(item.status),
      ),
    };
  }, [subject.id, subjects]);
  const ids = useMemo(
    () => [...new Set(others.map(item => item.id))],
    [others],
  );
  const details = useSubjectDetailsList(ids);
  const checking = details.some(item => item.isLoading);
  const requests: RequestedClass[] = others.map(item => ({
    name: item.name,
    times: requestedTimes(details[ids.indexOf(item.id)]?.data, item),
  }));
  const classes = query.data ? otherClasses(query.data, own, requests) : null;

  const retry = () => {
    void query.refetch();
  };
  let body: React.ReactNode;
  if (classes?.length) {
    body = (
      <List>
        {classes.map(item => (
          <ClassRow key={item.classNumber} item={item} checking={checking} />
        ))}
      </List>
    );
  } else if (classes) {
    body = (
      <EmptyState
        icon="event_busy"
        text="Não há outra turma desta disciplina no período."
      />
    );
  } else if (query.isPaused) {
    body = (
      <Notice
        kind="offline"
        text="Sem conexão. As turmas aparecem quando você se conectar."
        onRetry={retry}
      />
    );
  } else if (isPortalBlocked(query.error)) {
    body = <BlockedState onRetry={retry} />;
  } else if (query.error) {
    body = <ErrorState message={errorMessage(query.error)} onRetry={retry} />;
  } else {
    body = (
      <SkeletonList count={2} accessibilityLabel="Buscando as outras turmas…" />
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={subject.name}
      footer={
        <Button
          variant="outline"
          label="Ver a disciplina"
          onPress={() => {
            onClose();
            onOpenSubject(subject);
          }}
        />
      }
    >
      {body}
    </BottomSheet>
  );
}
