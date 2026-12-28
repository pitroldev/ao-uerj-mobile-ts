import React, { useState } from 'react';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'styled-components/native';

import {
  BlockedState,
  Button,
  Divider,
  EmptyState,
  ErrorState,
  Icon,
  List,
  ListRow,
  Notice,
  Section,
  StatusLabel,
  Text,
} from '@components/ui';
import { AttendanceSheet } from '@features/AttendedClassesSchedule/AttendanceSheet';
import {
  hasClassTime,
  isCanceled,
  locationText,
  meetingSummary,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import {
  EvaluationSheet,
  type EvaluationRequest,
} from '@features/Evaluations/EvaluationSheet';
import { RoomSheet } from '@features/Rooms/RoomSheet';
import { useSheetRequest } from '@hooks/useSheetRequest';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  isPortalBlocked,
  useGrades,
  useSchedule,
  useSubjectDetails,
} from '@root/modules/academics/presentation/queries';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { creditsAndHours } from '@root/modules/academics/presentation/subjectText';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import { useSubjectLoads } from '@root/modules/academics/presentation/useSubjectLoads';
import { hasMapLocation } from '@root/modules/campus-map/domain/parseLocation';
import { communityKeys } from '@root/modules/community/presentation/queryKeys';
import { useDisabledRoutes } from '@root/modules/delivery/presentation/FeatureGate';
import { upcomingEvaluations } from '@root/modules/evaluations/domain/evaluations';
import { gradesBySubject } from '@root/modules/evaluations/presentation/scheduleLookup';
import { useEvaluations } from '@root/modules/evaluations/presentation/useEvaluations';
import {
  useClassRooms,
  useRoomsRefresh,
  type RoomRequest,
} from '@root/modules/rooms/presentation/useRooms';
import type { RootDrawerParamList } from '@root/routes';
import { errorMessage } from '@root/shared/errors/AppError';
import { useHeaderBack } from '@templates/Header/headerStore';
import { ScreenPanel } from '@templates/ScreenPanel';

import { AbsencesSection } from './AbsencesSection';
import { About, Buttons, Rows } from './AttendedSubject.styles';
import { ClassSection } from './ClassSection';
import { EvaluationRow } from './EvaluationRow';
import { GradesSection } from './GradesSection';
import { MuralRow } from './MuralRow';
import { SubjectSkeleton } from './SubjectSkeleton';

/**
 * Uma disciplina em curso: a aula e a sala, as notas, as faltas, as provas e
 * o mural da turma. Abre pelo toque na aula do Início.
 */
export const AttendedSubjectPage = () => {
  const { params } = useRoute<RouteProp<RootDrawerParamList, 'Disciplina'>>();
  const subjectId = params?.subjectId ?? '';
  // outra disciplina começa do zero, com a rolagem no topo
  return <AttendedSubject key={subjectKey(subjectId)} subjectId={subjectId} />;
};

function AttendedSubject({ subjectId }: { subjectId: string }) {
  const navigation = useNavigation<NavigationProp<RootDrawerParamList>>();
  const theme = useTheme();
  const now = useNow();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  const { studentSession } = useAppServices();
  const { account } = useIdentity();
  const muralOff = useDisabledRoutes().has('Mural de Mensagens');
  const [pulling, setPulling] = useState(false);
  const [absencesOpen, setAbsencesOpen] = useState(false);
  const evaluationSheet = useSheetRequest<EvaluationRequest>();
  const roomSheet = useSheetRequest<RoomRequest>();

  const scheduleQuery = useSchedule();
  const gradesQuery = useGrades();
  const portalSchedule = scheduleQuery.data;
  const {
    schedule = [],
    controls,
    memory,
    canShare,
  } = useClassRooms(portalSchedule, roomSheet.open);
  const refreshRooms = useRoomsRefresh(portalSchedule);
  const { evaluations } = useEvaluations();
  const { loads, loading: loadingLoads } = useSubjectLoads();
  // de onde vem o professor da turma; sem a resposta, a linha fica sem ele
  const { data: details } = useSubjectDetails(subjectId || undefined);

  useHeaderBack(() => navigation.navigate('Início'), 'Voltar para o Início');

  const key = subjectKey(subjectId);
  const entries = schedule.filter(item => subjectKey(item.class.id) === key);
  // quem trocou de turma tem a cancelada e a nova: vale a nova
  const active = entries.filter(item => !isCanceled(item));
  const subject = (active[0] ?? entries[0])?.class;
  const timed = active.filter(hasClassTime);
  const load = loads.get(key);
  const grades = gradesQuery.data ?? [];
  const subjectGrades = gradesBySubject(grades);
  const ownGrades = subjectGrades.get(key);

  const queries = [scheduleQuery, gradesQuery];
  const hasData = portalSchedule !== undefined;
  const failed = queries.find(query => query.error && query.data !== undefined);
  const retry = () => {
    void Promise.all(
      queries.filter(query => query.error).map(query => query.refetch()),
    );
  };
  const reload = () =>
    Promise.all([
      ...queries.map(query => query.refetch()),
      queryClient.refetchQueries({
        queryKey: communityKeys.summary(account?.scope ?? 'signed-out', []),
        type: 'active',
      }),
    ]);
  const onRefresh = () => {
    // Sem conexão as consultas ficam pausadas e o refetch só termina quando a
    // rede volta: dispara sem prender o indicador, o aviso do topo explica.
    if (!online) {
      void reload();
      return;
    }
    setPulling(true);
    refreshRooms();
    void reload().finally(() => setPulling(false));
  };

  let content: React.ReactNode;
  if (scheduleQuery.isLoading) {
    content = <SubjectSkeleton />;
  } else if (!hasData) {
    if (isPortalBlocked(scheduleQuery.error))
      content = <BlockedState onRetry={retry} />;
    else if (scheduleQuery.error)
      content = (
        <ErrorState
          message={errorMessage(scheduleQuery.error)}
          onRetry={retry}
        />
      );
    // sem conexão e sem dados salvos: o aviso no topo explica
    else content = null;
  } else if (!subject) {
    content = (
      <EmptyState
        icon="menu_book"
        text="Esta disciplina não está na sua grade deste período."
      />
    );
  } else {
    const { id, name, class: classNumber, avaLocation, uerjLocation } = subject;
    const canceled = !active.length;
    const teachers = details?.classes
      ?.find(item => item.classNumber === Number(classNumber))
      ?.teachers?.filter(Boolean)
      .join(', ');
    // estágio, TCC, EAD: sem aula na grade, o lugar fica junto do nome
    const place =
      !canceled && !timed.length && hasMapLocation(uerjLocation, id);
    const about = canceled
      ? []
      : [
          ...meetingSummary(active),
          ...(place ? [locationText(uerjLocation, id)] : []),
          ...(avaLocation && !timed.length
            ? [`Sala virtual (AVA): ${avaLocation}`]
            : []),
        ];
    const noted = canceled
      ? []
      : evaluations.filter(evaluation => evaluation.subjectId === key);
    const upcoming = upcomingEvaluations(noted, now, subjectGrades);
    content = (
      <>
        <Text variant="titleL" accessibilityRole="header">
          {name}
        </Text>
        <About>
          <Text tone="muted">
            {[`Turma ${classNumber}`, teachers].filter(Boolean).join(' · ')}
          </Text>
          {about.map(line => (
            <Text key={line} tone="muted">
              {line}
            </Text>
          ))}
          {canceled ? (
            <StatusLabel tone="neutral" icon="block" label="Cancelada" />
          ) : null}
        </About>
        {place ? (
          <Buttons>
            <Button
              variant="text"
              size="sm"
              icon="location_on"
              label="Ver no mapa"
              accessibilityLabel={`Ver sala de ${name} no mapa`}
              onPress={() =>
                navigation.navigate('Mapa', {
                  location: uerjLocation,
                  subjectId: id,
                  sourceRoute: 'Disciplina',
                })
              }
            />
          </Buttons>
        ) : null}
        <ClassSection
          meetings={timed}
          now={now}
          evaluations={evaluations}
          rooms={controls}
        />
        {gradesQuery.error && !gradesQuery.data ? (
          <Section title="Notas">
            <Notice
              tone="warn"
              text="As notas não carregaram."
              onRetry={() => {
                void gradesQuery.refetch();
              }}
            />
          </Section>
        ) : ownGrades ? (
          <GradesSection grades={ownGrades} />
        ) : null}
        {timed.length ? (
          <AbsencesSection
            subject={subject}
            meetings={timed}
            workload={load?.workload}
            loading={loadingLoads}
            now={now}
            evaluations={noted}
            upcoming={upcoming}
            grades={subjectGrades}
            onOpen={() => setAbsencesOpen(true)}
            onEvaluation={evaluationSheet.open}
          />
        ) : null}
        <Rows>
          <List>
            <Divider inset={theme.layout.gutter} />
            {upcoming.map(evaluation => (
              <EvaluationRow
                key={evaluation.id}
                evaluation={evaluation}
                now={now}
                onPress={() =>
                  evaluationSheet.open({ kind: 'edit', id: evaluation.id })
                }
              />
            ))}
            {canceled ? null : (
              <ListRow
                leading={<Icon name="add" color={theme.colors.accent} />}
                title="Anotar prova ou trabalho"
                onPress={() =>
                  evaluationSheet.open({ kind: 'new', subjectId: key })
                }
              />
            )}
            {canceled || muralOff || !studentSession.supported ? null : (
              <MuralRow subjectId={id} schedule={schedule} />
            )}
            <ListRow
              leading={<Icon name="description" color={theme.colors.accent} />}
              title="Ementa e requisitos"
              code={id}
              subtitle={creditsAndHours(load?.credits, load?.workload)}
              chevron
              onPress={() =>
                navigation.navigate('Pesquisa de Disciplinas', {
                  subjectId: id,
                  sourceRoute: 'Disciplina',
                })
              }
            />
          </List>
        </Rows>
      </>
    );
  }

  return (
    <>
      <ScreenPanel
        refreshing={pulling && !scheduleQuery.isPaused}
        onRefresh={hasData ? onRefresh : undefined}
      >
        <QueryNotice
          isPaused={queries.some(query => query.isPaused)}
          isFetching={!pulling && queries.some(query => query.isFetching)}
          error={failed?.error ?? scheduleQuery.error}
          hasData={hasData}
          retry={retry}
          dataUpdatedAt={(failed ?? scheduleQuery).dataUpdatedAt || undefined}
        />
        {content}
      </ScreenPanel>
      <AttendanceSheet
        visible={absencesOpen}
        onClose={() => setAbsencesOpen(false)}
        subject={subject ?? null}
        data={schedule}
        focus={null}
        now={now}
      />
      {evaluationSheet.request ? (
        <EvaluationSheet
          key={`evaluation-${evaluationSheet.key}`}
          visible={evaluationSheet.visible}
          request={evaluationSheet.request}
          onClose={evaluationSheet.close}
          schedule={schedule}
          grades={grades}
          now={now}
        />
      ) : null}
      {roomSheet.request && portalSchedule ? (
        <RoomSheet
          key={`room-${roomSheet.key}`}
          visible={roomSheet.visible}
          request={roomSheet.request}
          onClose={roomSheet.close}
          portal={portalSchedule}
          memory={memory}
          canShare={canShare}
        />
      ) : null}
    </>
  );
}
