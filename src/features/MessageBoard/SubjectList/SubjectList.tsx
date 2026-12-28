import React, { useMemo, useState } from 'react';

import { useIdentity } from '@root/app/providers/AppServicesProvider';
import {
  isPortalBlocked,
  useSchedule,
} from '@root/modules/academics/presentation/queries';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import type { AttendedSubjectInfo } from '@root/modules/academics/domain/models';
import {
  AppError,
  errorMessage,
  isTransientError,
} from '@root/shared/errors/AppError';
import {
  BlockedState,
  EmptyState,
  ErrorState,
  List,
  ListHeading,
  ListRow,
  SkeletonList,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';

import { attendedSubjects } from '../muralSubjects';
import { useMural, type Conversation } from '../useMural';
import { useToday } from '../useToday';
import { Missing, Quiet } from './SubjectList.styles';
import { ThreadRow } from './ThreadRow';

type Props = { onSubjectPress: (item: AttendedSubjectInfo) => void };
type Talking = Conversation & { last: NonNullable<Conversation['last']> };

const isTalking = (item: Conversation): item is Talking => item.last !== null;

/** A mensagem mais nova em cima, como em qualquer app de conversa. */
const byNewest = (left: Talking, right: Talking) =>
  Date.parse(right.last.createdAt) - Date.parse(left.last.createdAt);

/** O banimento e a falta da confirmação de aluno dizem o que houve. */
const missingText = (error: unknown) =>
  error instanceof AppError && !isTransientError(error)
    ? errorMessage(error)
    : 'As últimas mensagens não carregaram.';

/** Lista do mural: primeiro, onde tem mensagem. */
export const SubjectList = ({ onSubjectPress }: Props) => {
  const query = useSchedule();
  const subjects = useMemo(() => attendedSubjects(query.data), [query.data]);
  const { conversations, query: summary } = useMural(subjects);
  const { account } = useIdentity();
  const today = useToday();
  const online = useOnlineStatus();
  const [pulling, setPulling] = useState(false);
  const hasData = query.data !== undefined;
  const retry = () => {
    void query.refetch();
  };
  const reload = () => Promise.all([query.refetch(), summary.refetch()]);
  const onRefresh = () => {
    // Sem conexão a consulta fica pausada e o refetch só termina quando a rede
    // volta: dispara sem prender o indicador, o aviso do topo explica.
    if (!online) {
      void reload();
      return;
    }
    setPulling(true);
    void reload().finally(() => setPulling(false));
  };

  /** O nome da disciplina; com duas turmas dela, a turma também. */
  const nameOf = ({ name, class: classNumber }: AttendedSubjectInfo) =>
    subjects.filter(subject => subject.name === name).length > 1
      ? `${name} · Turma ${classNumber}`
      : name;

  let content: React.ReactNode;
  if (query.isLoading || (!conversations && summary.isFetching)) {
    content = (
      <SkeletonList count={5} accessibilityLabel="Carregando disciplinas…" />
    );
  } else if (isPortalBlocked(query.error) && !hasData) {
    content = <BlockedState onRetry={retry} />;
  } else if (query.error && !hasData) {
    content = (
      <ErrorState
        message={errorMessage(query.error)}
        icon="error"
        onRetry={retry}
      />
    );
  } else if (!hasData) {
    // sem conexão e sem dados salvos: o aviso no topo explica
    content = null;
  } else if (subjects.length === 0) {
    content = (
      <EmptyState
        icon="forum"
        text="Parece que você não está inscrito em nenhuma disciplina no momento."
      />
    );
  } else {
    const talking = (conversations ?? []).filter(isTalking).sort(byNewest);
    const quiet = conversations
      ? conversations
          .filter(item => !isTalking(item))
          .map(({ subject }) => subject)
      : subjects;
    content = (
      <>
        {summary.error ? (
          <Missing
            tone="warn"
            text={missingText(summary.error)}
            onRetry={() => {
              void summary.refetch();
            }}
          />
        ) : null}
        {talking.length ? (
          <List lastDivider>
            {talking.map(({ subject, last, unread }) => (
              <ThreadRow
                key={`${subject.id}-${subject.class}`}
                name={nameOf(subject)}
                last={last}
                unread={unread}
                now={today}
                accountName={account?.name}
                onPress={() => onSubjectPress(subject)}
              />
            ))}
          </List>
        ) : null}
        {quiet.length ? (
          <Quiet $apart={talking.length > 0}>
            <List>
              {conversations ? (
                <ListHeading title="Ainda sem mensagens" />
              ) : null}
              {quiet.map(subject => (
                <ListRow
                  key={`${subject.id}-${subject.class}`}
                  title={nameOf(subject)}
                  titleWeight="regular"
                  dense
                  chevron
                  accessibilityHint="Abre o mural da turma"
                  onPress={() => onSubjectPress(subject)}
                />
              ))}
            </List>
          </Quiet>
        ) : null}
      </>
    );
  }

  return (
    <ScreenPanel
      refreshing={pulling && !query.isPaused}
      onRefresh={hasData ? onRefresh : undefined}
      updating={conversations !== null && summary.isFetching && !pulling}
    >
      <QueryNotice
        isPaused={query.isPaused}
        isFetching={query.isFetching && !pulling}
        error={query.error}
        hasData={hasData}
        retry={retry}
        dataUpdatedAt={query.dataUpdatedAt || undefined}
      />
      {content}
    </ScreenPanel>
  );
};
