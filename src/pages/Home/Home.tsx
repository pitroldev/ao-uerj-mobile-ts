import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { View } from 'react-native';
import styled, {
  ThemeProvider,
  useTheme,
  type DefaultTheme,
} from 'styled-components/native';
import { parseName } from '@services/parser';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import {
  useGrades,
  useSchedule,
  usePartialRid,
  isPortalBlocked,
} from '@root/modules/academics/presentation/queries';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { RemoteNotices } from '@root/modules/delivery/presentation/RemoteNotices';
import {
  classesAt,
  maracanaClasses,
} from '@root/modules/campus/domain/presence';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import { ReminderPrompt } from '@root/modules/notifications/presentation/ReminderPrompt';
import { useGoodNewsMoment } from '@root/modules/notifications/presentation/useGoodNewsMoment';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import { useAttendance } from '@root/modules/attendance/presentation/useAttendance';
import {
  isSettled,
  type Evaluation,
  type ExamType,
} from '@root/modules/evaluations/domain/evaluations';
import { gradesBySubject } from '@root/modules/evaluations/presentation/scheduleLookup';
import { useEvaluations } from '@root/modules/evaluations/presentation/useEvaluations';
import {
  useClassRooms,
  useRoomsRefresh,
  type RoomRequest,
} from '@root/modules/rooms/presentation/useRooms';
import type {
  AttendedClassesSchedule,
  AttendedSubjectInfo,
} from '@root/modules/academics/domain/models';

import { ScreenPanel } from '@templates/ScreenPanel';
import { Button, EmptyState, ErrorState, Notice } from '@components/ui';

import { RIDBoard } from '@features/PartialRID/RIDBoard';
import { GradeBoard } from '@features/ClassGrades/GradeBoard';
import { NextClassCard } from '@features/AttendedClassesSchedule/NextClassCard';
import { ClassScheduleBoard } from '@features/AttendedClassesSchedule/ClassScheduleBoard';
import { AttendedClassesBoard } from '@features/AttendedClassesSchedule/AttendedClassesBoard';
import { AttendanceSheet } from '@features/AttendedClassesSchedule/AttendanceSheet';
import { RoomSheet } from '@features/Rooms/RoomSheet';
import {
  EvaluationSheet,
  type EvaluationRequest,
} from '@features/Evaluations/EvaluationSheet';
import { UpcomingEvaluations } from '@features/Evaluations/UpcomingEvaluations';
import {
  dateLabel,
  hasClassTime,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import { UntimedClasses } from '@features/AttendedClassesSchedule/UntimedClasses';
import { ClassCalendarAction } from '@features/ClassCalendar/ClassCalendarAction';
import { CompanionNow } from '@features/Companion/CompanionNow';
import { CampusContext } from '@features/CampusNow/CampusContext';
import { hasNotices } from '@root/modules/campus-now/domain/campusNow';
import { onCampusToday } from '@root/modules/campus-now/domain/nearby';
import { useCampusClasses } from '@root/modules/campus-now/presentation/useCampusNow';
import { CampusSection } from '@features/CampusNow/CampusSection';
import { HomeLayoutSheet } from '@features/HomeLayout/HomeLayoutSheet';
import {
  HOME_SECTIONS,
  visibleSections,
  type HomeSectionId,
} from '@root/modules/home/domain/homeLayout';
import { sectionTexts } from '@root/modules/home/presentation/homeLayoutText';
import { useHomeLayout } from '@root/modules/home/presentation/useHomeLayout';
import {
  isCurrentPartialRid,
  isPastPartialRid,
} from '@root/modules/academics/domain/rules/partialRid';
import { useNow } from '@features/AttendedClassesSchedule/useNow';

import { HomeBlocked } from './components/HomeBlocked';
import { HomeGreeting } from './components/HomeGreeting';
import { HomeHelp } from './components/HomeHelp';
import { HomePrompts } from './components/HomePrompts';
import { HomeSkeleton } from './components/HomeSkeleton';
import { styles } from './Home.styles';
import { useGradesFocus } from './useGradesFocus';

type ErrorControl = {
  key: string;
  label: string;
  callback: () => unknown;
};

type ClassesSheet = { visible: boolean; focusId: string | null };

/** A folha da avaliação; `key` muda a cada abertura e recomeça o formulário. */
type EvaluationState = {
  visible: boolean;
  key: number;
  request: EvaluationRequest | null;
};

/** A folha das salas, com a mesma `key` a cada abertura. */
type RoomState = {
  visible: boolean;
  key: number;
  request: RoomRequest | null;
};

type AttendanceState = {
  visible: boolean;
  subject: AttendedSubjectInfo | null;
  /** Aula tocada na agenda, com a pergunta "Você foi a esta aula?". */
  focus: { date: string; start: number } | null;
};

/** Densidade compacta: as seções mais juntas (o padrão é 30 e 10). */
const COMPACT_SECTION_GAP = 18;
const COMPACT_HEADER_GAP = 6;

/** "Personalizar o Início" no fim do conteúdo. */
const Customize = styled.View`
  margin-top: ${({ theme }) => theme.layout.sectionGap}px;
  align-items: center;
`;

const NOT_STARTED_TEXT = 'Parece que o período não se iniciou ainda.';
/** Com um RID de inscrição já encerrada, o período começou: a grade é que veio vazia. */
const NO_CLASSES_TEXT =
  'O Aluno Online não lista disciplinas em curso para você.';

export const HomePage = () => {
  const [classesSheet, setClassesSheet] = useState<ClassesSheet>({
    visible: false,
    focusId: null,
  });
  const [attendance, setAttendance] = useState<AttendanceState>({
    visible: false,
    subject: null,
    focus: null,
  });
  // "Faltas" e "Anotar sala" em Disciplinas em Curso: a folha pedida só abre
  // depois que a outra termina de descer (no iOS, um modal não abre enquanto
  // outro sai)
  const afterClasses = useRef<(() => void) | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [evaluationSheet, setEvaluationSheet] = useState<EvaluationState>({
    visible: false,
    key: 0,
    request: null,
  });
  const [roomSheet, setRoomSheet] = useState<RoomState>({
    visible: false,
    key: 0,
    request: null,
  });
  const openRooms = useCallback((request: RoomRequest) => {
    setRoomSheet(sheet => ({ visible: true, key: sheet.key + 1, request }));
  }, []);
  const closeRooms = useCallback(() => {
    setRoomSheet(sheet => ({ ...sheet, visible: false }));
  }, []);
  const now = useNow();
  // vaga confirmada ou aprovação achadas em segundo plano: um momento bom
  useGoodNewsMoment();
  // Personalizar o Início: seções, ordem, saudação, densidade e detalhes
  const {
    layout: homeLayout,
    change: changeLayout,
    reset: resetLayout,
  } = useHomeLayout();
  const [customizing, setCustomizing] = useState(false);
  const openCustomize = useCallback(() => setCustomizing(true), []);
  const closeCustomize = useCallback(() => setCustomizing(false), []);
  const appTheme = useTheme();
  const homeTheme = useMemo(
    () =>
      homeLayout.density === 'compact'
        ? // os tokens são literais (30, 10): a densidade troca só estes dois
          ({
            ...appTheme,
            layout: {
              ...appTheme.layout,
              sectionGap: COMPACT_SECTION_GAP,
              sectionHeaderGap: COMPACT_HEADER_GAP,
            },
          } as unknown as DefaultTheme)
        : appTheme,
    [appTheme, homeLayout.density],
  );
  const { keys: absenceKeys } = useAttendance();
  const { evaluations } = useEvaluations();
  const { notifications, companion, campusNow } = useAppServices();
  const { campus } = useCampus();
  const { status: remoteStatus } = useRemoteStatus();
  // "Já fiz" tocado na barra com o app aberto não muda o AppState: a cada
  // minuto do relógio da tela, o Início lê o que o aparelho guardou
  useEffect(() => {
    void notifications.consumeDone();
  }, [notifications, now]);

  const { account } = useIdentity();
  const online = useOnlineStatus();
  const scheduleQuery = useSchedule();
  const gradesQuery = useGrades();
  const ridQuery = usePartialRid();
  const {
    isLoading: loadingSchedule,
    error: scheduleError,
    refetch: scheduleRefresh,
  } = scheduleQuery;
  const {
    isLoading: loadingGrades,
    error: gradesError,
    refetch: gradesRefresh,
  } = gradesQuery;
  const {
    data: partialRID,
    isLoading: loadingRID,
    error: ridError,
    refetch: ridRefresh,
  } = ridQuery;
  // a sala que o aluno ou a turma anotou entra na grade que o Início mostra; a
  // do Aluno Online continua como veio (é dela que sai o que falta anotar)
  const portalSchedule = scheduleQuery.data;
  const {
    schedule,
    controls: roomControls,
    memory: roomsMemory,
    canShare,
  } = useClassRooms(portalSchedule, openRooms);
  const refreshRooms = useRoomsRefresh(portalSchedule);
  const currentSchedule = schedule ?? [];
  useCampusClasses(schedule);
  // sem a sessão de aluno, a Companhia agora e o Agora no campus não existem
  // neste aparelho. Antes de a pessoa dizer o campus, nada dele aparece; em
  // outro campus, o que é do Maracanã só entra para quem tem aula lá
  const restaurant = Boolean(
    remoteStatus?.restaurants?.some(item => item.campus === campus),
  );
  const atMaracana =
    campus === 'maracana' ||
    (campus !== null &&
      classesAt(currentSchedule, 'maracana', campus).length > 0);
  const availableSections = HOME_SECTIONS.filter(id => {
    if (id === 'companion') return companion.supported && atMaracana;
    if (id === 'campus')
      return (
        campus !== null &&
        (restaurant ||
          (campusNow.supported && (atMaracana || hasNotices(campus))))
      );
    return true;
  });
  const classGrades = gradesQuery.data ?? [];
  // a nota manda: a prova com nota (ou a PF que deixou de existir) sai da
  // semana e da próxima aula; o quadro de notas tem a regra própria
  const openEvaluations = useMemo(() => {
    const grades = gradesBySubject(classGrades);
    return evaluations.filter(item => !isSettled(item, grades));
  }, [evaluations, classGrades]);
  const isClassGradesAvailable = classGrades.some(({ grades }) =>
    Object.values(grades).some(
      grade => typeof grade === 'number' && Number.isFinite(grade),
    ),
  );
  const blockedError = [scheduleError, gradesError, ridError].find(
    isPortalBlocked,
  );
  const isBlocked = blockedError !== undefined;
  const {
    scrollRef,
    onGradesLayout,
    requested: gradesRequested,
  } = useGradesFocus({
    available: isClassGradesAvailable,
    // sem rede ou com erro, "Sem notas no período" seria mentira: espera
    settled: gradesQuery.isSuccess,
  });
  const firstName = parseName(account?.name ?? '', true).split(' ')[0] ?? '';
  const period =
    account?.period && account.period !== 'current'
      ? account.period
      : undefined;

  const isLoading = loadingSchedule || loadingGrades || loadingRID;
  const isPaused =
    !online ||
    scheduleQuery.isPaused ||
    gradesQuery.isPaused ||
    ridQuery.isPaused;

  const isScheduleAvailable = currentSchedule?.length > 0;
  const hasTimedClasses = currentSchedule.some(hasClassTime);
  const isPartialRidAvailable = isCurrentPartialRid(partialRID, now);
  const hasPastRid = isPastPartialRid(partialRID, now);

  const hasSomethingAvailable =
    isClassGradesAvailable || isPartialRidAvailable || isScheduleAvailable;

  const errors: ErrorControl[] = [];
  // o portal bloqueado não entra no "Ops, houve um erro": o aviso do topo já
  // diz que a UERJ fechou as consultas
  const failed = (error: unknown) => Boolean(error) && !isPortalBlocked(error);

  const isScheduleWithError = failed(scheduleError) && !isScheduleAvailable;
  if (isScheduleWithError) {
    errors.push({
      key: 'SCHEDULE',
      label: 'Grade de Horários',
      callback: scheduleRefresh,
    });
  }

  const isGradesWithError = failed(gradesError) && !isClassGradesAvailable;
  if (isGradesWithError) {
    errors.push({
      key: 'GRADES',
      label: 'Quadro de notas',
      callback: gradesRefresh,
    });
  }

  const isRIDWithError = failed(ridError) && !isPartialRidAvailable;
  if (isRIDWithError && !isScheduleAvailable) {
    errors.push({
      key: 'RID',
      label: 'RID Parcial',
      callback: ridRefresh,
    });
  }

  const hasAnyError = errors.length > 0;
  const hasTooManyErrors = errors.length >= 2;
  const errorText = `Ops, parece que houve um erro nos seguintes componentes: ${errors
    .map(e => e.label)
    .join(', ')}. Toque aqui para tentar novamente.`;

  const errorsCallback = () => {
    void Promise.all(errors.map(e => e.callback()));
  };

  const queries = [scheduleQuery, gradesQuery, ridQuery];
  /** Tenta de novo tudo o que falhou (com ou sem dados salvos). */
  const retryFailed = () => {
    void Promise.all(queries.filter(q => q.error).map(q => q.refetch()));
  };
  const refetchAll = async () =>
    await Promise.all(queries.map(q => q.refetch()));

  const onRefresh = () => {
    // Sem conexão o React Query pausa as consultas e o refetch só termina
    // quando a rede volta: dispara sem esperar e deixa o aviso do topo explicar.
    if (!online) {
      void refetchAll();
      return;
    }
    setRefreshing(true);
    refreshRooms();
    // `.finally` da promessa: o React Compiler 1.0 não compila try/finally.
    void refetchAll().finally(() => setRefreshing(false));
  };

  const openClasses = useCallback((item?: AttendedClassesSchedule) => {
    afterClasses.current = null;
    setClassesSheet({ visible: true, focusId: item?.class?.id ?? null });
  }, []);
  const closeClasses = useCallback(() => {
    setClassesSheet(sheet => ({ ...sheet, visible: false }));
  }, []);
  const openEndedClass = useCallback(
    (item: AttendedClassesSchedule, date: Date) => {
      setAttendance({
        visible: true,
        subject: item.class,
        focus: { date: toIsoDate(date), start: item.start_time_in_minutes },
      });
    },
    [],
  );
  const queueAttendance = useCallback((subject: AttendedSubjectInfo) => {
    afterClasses.current = () =>
      setAttendance({ visible: true, subject, focus: null });
  }, []);
  const queueRooms = useCallback(
    (request: RoomRequest) => {
      afterClasses.current = () => openRooms(request);
    },
    [openRooms],
  );
  const classesClosed = useCallback(() => {
    const next = afterClasses.current;
    afterClasses.current = null;
    next?.();
  }, []);
  const closeAttendance = useCallback(() => {
    setAttendance(sheet => ({ ...sheet, visible: false }));
  }, []);
  const openEvaluation = useCallback((request: EvaluationRequest) => {
    setEvaluationSheet(sheet => ({
      visible: true,
      key: sheet.key + 1,
      request,
    }));
  }, []);
  const editEvaluation = useCallback(
    (evaluation: Evaluation) =>
      openEvaluation({ kind: 'edit', id: evaluation.id }),
    [openEvaluation],
  );
  const annotateExam = useCallback(
    (subjectId: string, type: ExamType) =>
      openEvaluation({ kind: 'new', subjectId, type }),
    [openEvaluation],
  );
  const annotateOn = useCallback(
    (date: string) => openEvaluation({ kind: 'new', date }),
    [openEvaluation],
  );
  const closeEvaluation = useCallback(() => {
    setEvaluationSheet(sheet => ({ ...sheet, visible: false }));
  }, []);

  const greeting = (
    <>
      {homeLayout.greeting === 'none' ? null : (
        <HomeGreeting
          firstName={firstName}
          date={dateLabel(now)}
          style={homeLayout.greeting}
        />
      )}
      {/* a conta das lojas: ninguém confunde os dados com os de um aluno */}
      {account?.demo ? (
        <Notice
          tone="info"
          icon="visibility"
          text="Conta de demonstração. Os dados são fictícios."
          style={styles.demo}
        />
      ) : null}
    </>
  );

  // as seções na ordem do aluno; o atalho "Notas" mostra as notas mesmo
  // escondidas, para não abrir num Início que não as tem
  const sections = visibleSections(homeLayout, availableSections);
  if (gradesRequested && !sections.includes('grades'))
    sections.splice(
      homeLayout.order
        .filter(id => sections.includes(id) || id === 'grades')
        .indexOf('grades'),
      0,
      'grades',
    );

  const renderSection = (id: HomeSectionId): React.ReactNode => {
    switch (id) {
      case 'next-class':
        return hasTimedClasses ? (
          <>
            <NextClassCard
              data={currentSchedule}
              now={now}
              onPress={openClasses}
              evaluations={openEvaluations}
              showMap={homeLayout.nextClassMap}
              rooms={roomControls}
            />
            <ReminderPrompt style={styles.prompt} />
          </>
        ) : null;
      case 'companion':
        return isScheduleAvailable ? (
          <CompanionNow
            schedule={maracanaClasses(currentSchedule, campus)}
            now={now}
          />
        ) : null;
      case 'campus':
        return isScheduleAvailable && campus ? (
          <CampusSection schedule={currentSchedule} now={now} campus={campus} />
        ) : null;
      case 'evaluations':
        return isScheduleAvailable ? (
          <UpcomingEvaluations
            evaluations={evaluations}
            schedule={currentSchedule}
            grades={classGrades}
            now={now}
            onAdd={() => openEvaluation({ kind: 'new' })}
            onPress={editEvaluation}
            limit={homeLayout.evaluationLimit}
          />
        ) : null;
      case 'grades':
        return isClassGradesAvailable ? (
          <View onLayout={onGradesLayout} testID="home-grades">
            <GradeBoard
              data={classGrades}
              period={period}
              evaluations={evaluations}
              onAnnotate={annotateExam}
              onEvaluationPress={editEvaluation}
            />
          </View>
        ) : null;
      case 'week':
        return (
          <>
            <ClassScheduleBoard
              data={currentSchedule}
              now={now}
              onSubjectPress={openClasses}
              absences={absenceKeys}
              onEndedClassPress={openEndedClass}
              period={period}
              evaluations={openEvaluations}
              onEvaluationPress={editEvaluation}
              onAddEvaluation={annotateOn}
            />
            <ClassCalendarAction now={now} />
            <UntimedClasses
              data={currentSchedule}
              onSubjectPress={openClasses}
            />
          </>
        );
    }
  };

  if (isBlocked && !hasSomethingAvailable) {
    return (
      <>
        {/* a folha aberta no carregamento não some quando o bloqueio chega */}
        <HomePrompts schedule={scheduleQuery} />
        <ScreenPanel refreshing={refreshing && !isPaused} onRefresh={onRefresh}>
          <RemoteNotices style={styles.notice} />
          {greeting}
          <HomeBlocked onRetry={retryFailed} />
        </ScreenPanel>
      </>
    );
  }

  // Um único aviso de estado no topo (e não um por consulta): sem conexão,
  // portal bloqueado, falha ao atualizar ou a barra de "atualizando".
  const withData = queries.filter(q => q.data !== undefined);
  const updatedAts = withData.map(q => q.dataUpdatedAt).filter(Boolean);
  const oldestUpdate = updatedAts.length ? Math.min(...updatedAts) : undefined;
  const failedWithData = withData.find(q => q.error);
  let notice: React.ReactNode;
  if (isPaused) {
    notice = (
      <QueryNotice
        isPaused
        isFetching={false}
        error={null}
        hasData={withData.length > 0}
        dataUpdatedAt={oldestUpdate}
        retry={refetchAll}
      />
    );
  } else if (blockedError) {
    // os dados salvos seguem na tela, com a data da última leitura
    notice = (
      <QueryNotice
        isPaused={false}
        isFetching={false}
        error={blockedError}
        hasData
        dataUpdatedAt={oldestUpdate}
        retry={retryFailed}
      />
    );
  } else {
    notice = (
      <QueryNotice
        isPaused={false}
        isFetching={!refreshing && withData.some(q => q.isFetching)}
        error={failedWithData?.error ?? null}
        hasData={withData.length > 0}
        dataUpdatedAt={failedWithData?.dataUpdatedAt || oldestUpdate}
        retry={failedWithData ? failedWithData.refetch : refetchAll}
      />
    );
  }

  const showSkeleton = !hasSomethingAvailable && isLoading;
  const showError = hasAnyError && !isLoading;
  const showNotStarted =
    !hasSomethingAvailable && !hasAnyError && !isLoading && !isPaused;

  return (
    <>
      <HomePrompts schedule={scheduleQuery} />
      <ThemeProvider theme={homeTheme}>
        <ScreenPanel
          refreshing={refreshing && !isPaused}
          onRefresh={onRefresh}
          scrollRef={scrollRef}
        >
          <RemoteNotices style={styles.notice} />
          {notice}
          {greeting}
          {showSkeleton ? <HomeSkeleton /> : null}
          {showError ? (
            <>
              <ErrorState
                variant="card"
                message={errorText}
                onRetry={errorsCallback}
                style={styles.errorCard}
              />
              {hasTooManyErrors ? <HomeHelp /> : null}
            </>
          ) : null}
          {showNotStarted ? (
            <EmptyState
              icon="event_upcoming"
              text={hasPastRid ? NO_CLASSES_TEXT : NOT_STARTED_TEXT}
            />
          ) : null}
          <CampusContext
            enabled={
              sections.includes('campus') &&
              onCampusToday(currentSchedule, now, { home: campus })
            }
            poll={false}
          >
            {sections.map(id => (
              <React.Fragment key={id}>{renderSection(id)}</React.Fragment>
            ))}
          </CampusContext>
          {hasSomethingAvailable && !sections.length ? (
            <EmptyState
              icon="tune"
              title="Seu Início está vazio"
              text="Você escondeu todas as seções. Escolha de novo o que aparece aqui."
              action={{
                label: 'Personalizar o Início',
                icon: 'tune',
                onPress: openCustomize,
              }}
            />
          ) : null}
          {!isScheduleAvailable && isPartialRidAvailable && partialRID ? (
            <RIDBoard data={partialRID} />
          ) : null}
          {hasSomethingAvailable && sections.length ? (
            <Customize>
              <Button
                variant="text"
                size="sm"
                icon="tune"
                label="Personalizar o Início"
                onPress={openCustomize}
              />
            </Customize>
          ) : null}
        </ScreenPanel>
      </ThemeProvider>
      <AttendedClassesBoard
        visible={classesSheet.visible}
        focusId={classesSheet.focusId}
        onClose={closeClasses}
        onClosed={classesClosed}
        data={currentSchedule}
        onAttendancePress={queueAttendance}
        roomsFor={roomControls.roomsFor}
        onRoomPress={queueRooms}
      />
      <AttendanceSheet
        visible={attendance.visible}
        onClose={closeAttendance}
        subject={attendance.subject}
        data={currentSchedule}
        focus={attendance.focus}
        now={now}
      />
      <HomeLayoutSheet
        visible={customizing}
        onClose={closeCustomize}
        layout={homeLayout}
        available={availableSections}
        texts={sectionTexts(campus, { restaurant })}
        onChange={update => {
          void changeLayout(update);
        }}
        onReset={() => {
          void resetLayout();
        }}
      />
      {evaluationSheet.request ? (
        <EvaluationSheet
          key={evaluationSheet.key}
          visible={evaluationSheet.visible}
          request={evaluationSheet.request}
          onClose={closeEvaluation}
          schedule={currentSchedule}
          grades={classGrades}
          now={now}
        />
      ) : null}
      {roomSheet.request && portalSchedule ? (
        <RoomSheet
          key={roomSheet.key}
          visible={roomSheet.visible}
          request={roomSheet.request}
          onClose={closeRooms}
          portal={portalSchedule}
          memory={roomsMemory}
          canShare={canShare}
        />
      ) : null}
    </>
  );
};
