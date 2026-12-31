import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ScrollViewInstance, View as NativeView } from 'react-native';
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import styled from 'styled-components/native';

import {
  Button,
  EmptyState,
  ErrorState,
  FootNote,
  IconTile,
  List,
  ListRow,
  Notice,
  Section,
  SkeletonList,
  Text,
  snackbar,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useHeaderBack } from '@templates/Header/headerStore';
import { useBackHandler } from '@hooks/useBackHandler';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import { RestaurantCard, ElevatorCard } from '@features/CampusNow/QuickReport';
import { WatchUpdate } from '@features/CampusNow/WatchButton';
import { attempt } from '@root/shared/attempt';
import { pendingInterest } from '@root/modules/campus-now/domain/live';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import { StillThereCard } from '@features/CampusNow/StillThereCard';
import {
  HowItWorksSheet,
  proofWaitText,
  type HowItWorksItem,
} from '@features/HowItWorks/HowItWorksSheet';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import { classesAt } from '@root/modules/campus/domain/presence';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import { useSchedule } from '@root/modules/academics/presentation/queries';
import { useRoomSchedule } from '@root/modules/rooms/presentation/useRooms';
import { QueryNotice } from '@root/modules/academics/presentation/QueryNotice';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';
import { useCanInvite } from '@root/modules/delivery/presentation/DeliveryProvider';
import { InviteLine } from '@root/modules/delivery/presentation/InviteLine';
import { InviteSheet } from '@root/modules/delivery/presentation/InviteSheet';
import {
  CAMPUS_INVITE,
  SAO_GONCALO_INVITE,
  type Invite,
} from '@root/modules/delivery/presentation/inviteText';
import { AppError } from '@root/shared/errors/AppError';
import {
  ENDS_TO_CLOSE,
  hasNotices,
  isLive,
  type CampusNotice,
  type NoticeAnswer,
  type NoticeCampus,
} from '@root/modules/campus-now/domain/campusNow';
import {
  askTarget,
  classSpots,
  nearReason,
  type ClassSpot,
} from '@root/modules/campus-now/domain/nearby';
import { leveledUp } from '@root/modules/campus-now/domain/progress';
import {
  boardText,
  campusNowErrorMessage,
  colleagues,
  levelName,
  levelText,
  mapTarget,
  noticeTitle,
  placeText,
  pointsText,
} from '@root/modules/campus-now/presentation/campusNowText';
import {
  useCampusActions,
  useCampusClasses,
  useCampusNotices,
  useCampusNowState,
} from '@root/modules/campus-now/presentation/useCampusNow';
import type { RootDrawerParamList } from '@root/routes';
import { AlertsView } from './AlertsView';
import { CampusFilter } from './CampusFilter';
import { WaitView } from './WaitView';
import { CommunityView } from './CommunityView';
import { NoticeMap } from './NoticeMap';
import { NoticeRow, type RowBusy } from './NoticeRow';
import { NoticeSheet } from '@features/CampusNow/NoticeSheet';
import { ReportSheet } from './ReportSheet';
import { useManualRefresh } from './useManualRefresh';
import { YouView } from './YouView';

const Live = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md}px;
  margin-bottom: ${({ theme }) => theme.spacing.md}px;
`;

const Helpers = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
  flex-shrink: 1;
`;

/** O ponto de "ao vivo": verde com gente ajudando, apagado sem ninguém. */
const Dot = styled.View<{ $live: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 4px;
  background-color: ${({ theme, $live }) =>
    $live ? theme.status.good.ink : theme.colors.inkSubtle};
`;

const Gap = styled.View`
  height: ${({ theme }) => theme.spacing.lg}px;
`;

const Notes = styled.View`
  margin-top: ${({ theme }) => theme.spacing.lg}px;
  gap: ${({ theme }) => theme.spacing.sm}px;
`;

type View = 'live' | 'you' | 'community' | 'alerts' | 'wait';

/** Em São Gonçalo, o app não sabe o caminho do aluno: nada é "perto". */
const NO_SPOTS: readonly ClassSpot[] = [];

/** O detalhe que sai do rodapé: abre por "Como funciona". */
const HOW_IT_WORKS: readonly HowItWorksItem[] = [
  {
    icon: 'verified',
    text: 'Só alunos da UERJ avisam, confirmados pela matrícula do login.',
  },
  {
    icon: 'visibility_off',
    text: 'Ninguém vê quem avisou: sem foto e sem nomes.',
  },
  { icon: 'flag', text: 'Se alguém denunciar, a moderação vê quem avisou.' },
  {
    icon: 'schedule',
    text: 'Cada aviso some sozinho. Cada "Continua" empurra o fim, e três "Acabou" encerram antes.',
  },
];

/** Por quanto tempo o aviso escolhido fica marcado na lista. */
const SELECTED_MS = 3000;

const VIEW_TITLES: Record<Exclude<View, 'live'>, string> = {
  alerts: 'Voltar para Agora no campus',
  wait: 'Voltar para Agora no campus',
  you: 'Voltar para Agora no campus',
  community: 'Voltar para Agora no campus',
};

/**
 * Agora no campus: o mapa com os avisos de todo mundo, a pergunta do momento
 * ("ainda está lá?", a quem a grade diz que vai passar por ali), a lista e o
 * "Avisar". "Você ajudou" e "Comunidade" abrem por cima, com a seta do
 * cabeçalho e o voltar do Android. Em São Gonçalo, o bandejão e a lista: sem
 * mapa, elevadores nem alertas. O filtro de campus só aparece para quem
 * estuda ou tem aula lá.
 */
export function CampusNowPage() {
  const route = useRoute<RouteProp<RootDrawerParamList, 'Agora no campus'>>();
  const navigation = useNavigation();
  const { campusNow } = useAppServices();
  const { campus: home } = useCampus();
  const schedule = useRoomSchedule(useSchedule().data);
  const requestedCampus = route.params?.campus;
  const [picked, setPicked] = useState<NoticeCampus | null>(
    requestedCampus ?? null,
  );
  const [handledCampus, setHandledCampus] = useState(requestedCampus);
  if (requestedCampus !== handledCampus) {
    setHandledCampus(requestedCampus);
    if (requestedCampus) setPicked(requestedCampus);
  }
  useEffect(() => {
    if (requestedCampus) navigation.setParams({ campus: undefined });
  }, [navigation, requestedCampus]);
  const campus = picked ?? (hasNotices(home) ? home : 'maracana');
  const chooses =
    campus === 'sao-goncalo' ||
    home === 'sao-goncalo' ||
    classesAt(schedule ?? [], 'sao-goncalo', home).length > 0;
  const requestedView = route.params?.view;
  const [view, setView] = useState<View>(requestedView ?? 'live');
  const [handledView, setHandledView] = useState(requestedView);
  if (requestedView !== handledView) {
    setHandledView(requestedView);
    if (requestedView) setView(requestedView);
  }
  useEffect(() => {
    if (requestedView) navigation.setParams({ view: undefined });
  }, [navigation, requestedView]);
  // a folha de avisar: 0 é fechada, e cada pedido do Início muda o número e
  // recomeça a folha. Fica aqui para não reabrir na volta de uma subtela
  const report = route.params?.report;
  const [reporting, setReporting] = useState(report ? 1 : 0);
  const [handledReport, setHandledReport] = useState(report);
  if (report !== handledReport) {
    setHandledReport(report);
    if (report) {
      setView('live');
      setReporting(key => key + 1);
    }
  }
  useEffect(() => {
    if (report) navigation.setParams({ report: undefined });
  }, [navigation, report]);

  const focused = useIsFocused();
  // a primeira visita liga os avisos do celular (se o aluno os quiser)
  useEffect(() => {
    if (focused) void campusNow.visit().catch(() => undefined);
  }, [campusNow, focused]);

  const close = () => setView('live');
  // quem sai e volta (pelo menu, pelo Início ou por um aviso do celular)
  // encontra a lista ao vivo do seu campus, com a pergunta do momento, e não a
  // subtela de antes
  useFocusEffect(
    useCallback(
      () => () => {
        setView('live');
        setPicked(null);
      },
      [],
    ),
  );
  useBackHandler(close, view !== 'live');
  useHeaderBack(
    view !== 'live' ? close : null,
    view !== 'live' ? VIEW_TITLES[view] : undefined,
  );

  const now = useNow();
  if (view === 'wait') return <WaitView now={now} />;
  if (view === 'alerts')
    return <AlertsView now={now.getTime()} onBack={close} />;
  if (view === 'you') return <YouView campus={campus} now={now.getTime()} />;
  if (view === 'community')
    return <CommunityView campus={campus} now={now.getTime()} />;
  return (
    <LiveView
      key={campus}
      campus={campus}
      filter={
        chooses ? <CampusFilter campus={campus} onChange={setPicked} /> : null
      }
      now={now}
      reporting={reporting}
      onReporting={open => setReporting(open ? 1 : 0)}
      onOpen={setView}
    />
  );
}

const showError = (error: unknown) =>
  snackbar.error(campusNowErrorMessage(error));

function LiveView({
  campus,
  filter,
  now,
  reporting,
  onReporting,
  onOpen,
}: {
  campus: NoticeCampus;
  /** A troca de campus, para quem estuda ou tem aula em São Gonçalo. */
  filter: React.ReactNode;
  now: Date;
  /** A folha de avisar: 0 é fechada; muda quando o Início a pede. */
  reporting: number;
  onReporting: (open: boolean) => void;
  onOpen: (view: Exclude<View, 'live'>) => void;
}) {
  const navigation = useNavigation();
  const { campusNow } = useAppServices();
  const focused = useIsFocused();
  const nowMs = now.getTime();
  const schedule = useRoomSchedule(useSchedule().data);
  const here = campus === 'maracana';
  const board = boardText(campus);
  const spots = useMemo(
    () => (here ? classSpots(schedule ?? [], now) : NO_SPOTS),
    [here, schedule, now],
  );
  useCampusClasses(schedule);

  const query = useCampusNotices({ campus, poll: focused });
  const refresh = useManualRefresh(query.refetch);
  const online = useOnlineStatus();
  const disabled = !online || query.isPaused || Boolean(query.error);
  const live = query.data?.live;
  const tracking =
    live?.watches.filter(item => pendingInterest(item, nowMs)) ?? [];
  const lastChange = live?.watches
    .filter(
      item =>
        item.reason !== 'request' &&
        item.reason !== 'queue' &&
        item.answeredAt !== null,
    )
    .sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0))[0];
  const state = useCampusNowState();
  const actions = useCampusActions();
  const { snapshot: alerts, settings } = useNotificationSettings();
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<React.ComponentRef<typeof NativeView>>(null);
  const selectedRef = useRef<React.ComponentRef<typeof NativeView>>(null);
  // o aviso escolhido no mapa (ou o que acabou de sair) fica marcado por um momento
  useEffect(() => {
    if (!selected) return;
    const frame = requestAnimationFrame(() => {
      const contentView = contentRef.current;
      if (!contentView) return;
      selectedRef.current?.measureLayout(contentView, (_x, y) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 42), animated: true });
      });
    });
    const timer = setTimeout(() => setSelected(null), SELECTED_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [selected]);
  const [details, setDetails] = useState<CampusNotice | null>(null);
  const route = useRoute<RouteProp<RootDrawerParamList, 'Agora no campus'>>();
  const requestedId = route.params?.noticeId;
  const closeDetails = () => {
    setDetails(null);
    if (requestedId) navigation.setParams({ noticeId: undefined });
  };
  useEffect(() => {
    if (
      requestedId &&
      query.data &&
      !query.isFetching &&
      !query.data.notices.some(n => n.id === requestedId)
    ) {
      navigation.setParams({ noticeId: undefined });
      snackbar.info('Esse aviso já saiu do ar.');
    }
  }, [requestedId, query.data, query.isFetching, navigation]);
  const [busy, setBusy] = useState<{ id: string; kind: RowBusy } | null>(null);
  // sem avisos, o convite: o Agora no campus depende de quem está lá
  const canInvite = useCanInvite();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [explaining, setExplaining] = useState(false);

  const notices = useMemo(
    () => (query.data?.notices ?? []).filter(notice => isLive(notice, nowMs)),
    [query.data, nowMs],
  );
  const ask = askTarget(notices, spots, {
    skipped: state.skipped,
    now: nowMs,
    prefer: state.asked,
  });
  // perto do aluno primeiro, depois os dele, os confirmados e os mais novos
  const ordered = useMemo(
    () =>
      notices
        .map(notice => ({ notice, near: nearReason(notice, spots) }))
        .sort(
          (a, b) =>
            Number(b.near !== null) - Number(a.near !== null) ||
            Number(b.notice.mine) - Number(a.notice.mine) ||
            Number(b.notice.confirmed) - Number(a.notice.confirmed) ||
            b.notice.createdAt - a.notice.createdAt,
        ),
    [notices, spots],
  );

  // o que apareceu na tela conta em "quantos viram" (uma vez por aviso)
  const visibleIds = useMemo(
    () => notices.filter(notice => !notice.mine).map(notice => notice.id),
    [notices],
  );
  useEffect(() => {
    if (focused && visibleIds.length)
      void campusNow.markSeen(visibleIds).catch(() => undefined);
  }, [campusNow, focused, visibleIds]);

  const levelUpText = (before: number | null, level: number) =>
    leveledUp(before === null ? null : { level: before }, { level })
      ? ` Você subiu para o nível ${level}, ${levelName(level)}.`
      : '';

  const answer = async (notice: CampusNotice, value: NoticeAnswer) => {
    setBusy({ id: notice.id, kind: value });
    await attempt(async () => {
      const result = await actions.answer(notice.id, value);
      const points = result.you.earned
        ? ` · ${pointsText(result.you.earned)}`
        : '';
      const up = levelUpText(result.before, result.you.level);
      if (notice.mine)
        snackbar.success(
          'Aviso encerrado',
          `Saiu ${board.off} para todo mundo. Valeu por avisar!`,
        );
      else if (value === 'confirm')
        snackbar.success(
          `Confirmado${points}`,
          `${colleagues(result.notice.confirmations)} ${result.notice.confirmations === 1 ? 'confirmou' : 'confirmaram'} até agora.${up}`,
        );
      else if (result.notice.state !== 'active')
        snackbar.success(
          `Acabou${points}`,
          `${result.notice.ends} disseram que acabou: o aviso saiu ${board.off}.${up}`,
        );
      else
        snackbar.success(
          `Anotado${points}`,
          `${result.notice.ends} de ${ENDS_TO_CLOSE} disseram que acabou.${up}`,
        );
    }, showError).finally(() => setBusy(null));
  };

  const thank = async (notice: CampusNotice) => {
    setBusy({ id: notice.id, kind: 'thanks' });
    await attempt(async () => {
      await actions.thank(notice.id);
      snackbar.success(
        'Valeu enviado',
        'Quem avisou recebe, sem saber que foi você.',
      );
    }, showError).finally(() => setBusy(null));
  };

  const skip = async (notice: CampusNotice) => {
    try {
      await actions.skip(notice.id);
      snackbar.info(
        'Tudo bem',
        'O app não pergunta de novo sobre esse aviso hoje.',
      );
    } catch {
      snackbar.error('Não foi possível salvar agora. Tente de novo.');
    }
  };

  const openMap = (notice: CampusNotice) => {
    closeDetails();
    navigation.navigate('Mapa', mapTarget(notice));
  };

  const select = (notice: CampusNotice) => {
    setSelected(notice.id);
    snackbar.info(
      noticeTitle(notice),
      `${placeText(notice)} · ${notice.confirmed ? 'confirmado' : 'novo, esperando confirmação'}`,
    );
  };

  const proofMissing =
    query.error instanceof AppError &&
    query.error.code === 'STUDENT_PROOF_UNAVAILABLE';
  const data = query.data;
  const helpers = data?.helpersToday ?? 0;
  // em São Gonçalo, o cartão do bandejão já diz tudo dele
  const listed = here
    ? ordered
    : ordered.filter(({ notice }) => notice.kind !== 'ru');

  let content: React.ReactNode;
  if (query.isLoading && !data) {
    content = (
      <SkeletonList count={3} accessibilityLabel="Carregando os avisos…" />
    );
  } else if (proofMissing && !data) {
    content = (
      <EmptyState
        icon="lock"
        title="Confirmando que você é aluno"
        text={proofWaitText()}
        action={{
          label: 'Tentar de novo',
          icon: 'refresh',
          onPress: () => {
            void query.refetch();
          },
        }}
      />
    );
  } else if (!data) {
    content = (
      <ErrorState
        message={campusNowErrorMessage(query.error)}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  } else {
    content = (
      <>
        {here ? (
          <Live>
            <Helpers
              accessible
              accessibilityLabel={
                helpers
                  ? `${colleagues(helpers)} ${helpers === 1 ? 'ajudou' : 'ajudaram'} hoje`
                  : 'Nenhum aviso hoje ainda'
              }
            >
              <Dot $live={helpers > 0} />
              {helpers ? (
                <Text variant="meta" tone="muted">
                  <Text variant="meta" weight="semibold" tabular>
                    {helpers.toLocaleString('pt-BR')}
                  </Text>
                  {` ${helpers === 1 ? 'colega ajudou' : 'colegas ajudaram'} hoje`}
                </Text>
              ) : (
                <Text variant="meta" tone="muted">
                  Nenhum aviso hoje ainda
                </Text>
              )}
            </Helpers>
            {live ? (
              <Button
                variant="text"
                size="xs"
                icon="notifications"
                label={
                  tracking.length ? `Alertas (${tracking.length})` : 'Alertas'
                }
                onPress={() => onOpen('alerts')}
              />
            ) : (
              <Button
                variant="text"
                size="xs"
                icon="verified"
                label={`Nível ${data.you.level}`}
                onPress={() => onOpen('you')}
                accessibilityLabel={`${levelText(data.you.level)}, ${data.you.points} pontos. Ver o que você ajudou`}
              />
            )}
          </Live>
        ) : (
          <RestaurantCard
            campus={campus}
            notices={notices}
            now={nowMs}
            disabled={disabled}
            onDetails={setDetails}
          />
        )}
        {lastChange ? (
          <>
            <WatchUpdate item={lastChange} now={nowMs} disabled={disabled} />
            <Gap />
          </>
        ) : null}
        {live ? (
          <>
            <RestaurantCard
              notices={notices}
              live={live}
              now={nowMs}
              disabled={disabled}
              onDetails={setDetails}
              onWait={() => onOpen('wait')}
            />
            <Gap />
            <ElevatorCard
              notices={notices}
              live={live}
              now={nowMs}
              disabled={disabled}
            />
            <Gap />
          </>
        ) : null}
        {ask && !disabled ? (
          <>
            <StillThereCard
              notice={ask.notice}
              near={ask.near}
              now={nowMs}
              busy={
                busy?.id === ask.notice.id && busy.kind !== 'thanks'
                  ? busy.kind
                  : null
              }
              onAnswer={(notice, value) => {
                void answer(notice, value);
              }}
              onSkip={notice => {
                void skip(notice);
              }}
            />
            <Gap />
          </>
        ) : null}
        {here && notices.length ? (
          <NoticeMap notices={notices} selected={selected} onSelect={select} />
        ) : null}
        <Section
          title="Avisos agora"
          first={here && !notices.length && !ask && !live}
          note={listed.length ? String(listed.length) : undefined}
        >
          {listed.length ? (
            <List>
              {listed.map(({ notice, near }) => (
                <NoticeRow
                  key={notice.id}
                  notice={notice}
                  now={nowMs}
                  near={near}
                  highlighted={notice.id === selected}
                  rowRef={notice.id === selected ? selectedRef : undefined}
                  disabled={disabled}
                  busy={busy?.id === notice.id ? busy.kind : null}
                  onAnswer={(item, value) => {
                    void answer(item, value);
                  }}
                  onThank={item => {
                    void thank(item);
                  }}
                  onMore={setDetails}
                />
              ))}
            </List>
          ) : (
            <>
              <EmptyState
                icon="campaign"
                title="Sem avisos recentes"
                text={
                  here
                    ? 'Ainda não temos informações suficientes sobre o campus. Está por lá? Conte o que viu.'
                    : 'Está por lá? Conte o que viu.'
                }
              />
              {canInvite ? (
                <InviteLine
                  text={
                    here
                      ? 'Quanto mais gente, mais avisos no caminho.'
                      : 'Quanto mais gente, mais avisos.'
                  }
                  onPress={() =>
                    setInvite(here ? CAMPUS_INVITE : SAO_GONCALO_INVITE)
                  }
                />
              ) : null}
            </>
          )}
        </Section>

        <Section title="Você e o campus" dense>
          <List>
            <ListRow
              leading={<IconTile icon="verified" tone="accent" />}
              title="Você ajudou"
              subtitle={`${levelText(data.you.level)} · ${data.you.points.toLocaleString('pt-BR')} pontos`}
              chevron
              onPress={() => onOpen('you')}
            />
            <ListRow
              leading={<IconTile icon="groups" tone="accent" />}
              title="Comunidade"
              subtitle="O campus na semana e no mês, somando todo mundo"
              chevron
              onPress={() => onOpen('community')}
            />
          </List>
        </Section>

        <Notes>
          {here &&
          alerts.supported &&
          alerts.campusInBackground &&
          alerts.ready &&
          alerts.preferences.campusAlerts &&
          alerts.permission !== null &&
          alerts.permission !== 'granted' ? (
            <Notice
              tone="info"
              icon="notifications"
              text='Ligue os avisos do app para receber o "ainda está lá?" quando um aviso estiver no caminho da sua aula.'
              action={{
                label:
                  alerts.permission === 'blocked'
                    ? 'Abrir configurações'
                    : 'Ligar avisos',
                onPress: () => {
                  void (alerts.permission === 'blocked'
                    ? settings.openSettings()
                    : settings.requestPermission());
                },
              }}
            />
          ) : null}
          <FootNote icon="schedule" text="Cada aviso some sozinho." />
          <FootNote
            icon="lock"
            text="Ninguém vê quem avisou."
            link={{
              label: 'Como funciona',
              onPress: () => setExplaining(true),
            }}
          />
        </Notes>
      </>
    );
  }

  return (
    <>
      <ScreenPanel
        scrollRef={scrollRef}
        scrollProps={{ innerViewRef: contentRef }}
        {...refresh}
        footer={
          data ? (
            <Button
              icon="campaign"
              label="Avisar"
              disabled={disabled}
              onPress={() => onReporting(true)}
              accessibilityHint="Avisa os colegas sobre algo no campus, em dois toques"
            />
          ) : undefined
        }
      >
        {filter}
        <QueryNotice
          portal={false}
          isPaused={query.isPaused}
          isFetching={false}
          error={proofMissing || !data ? null : query.error}
          hasData={data !== undefined}
          dataUpdatedAt={query.dataUpdatedAt}
          retry={query.refetch}
        />
        {content}
      </ScreenPanel>
      {reporting && data && !disabled ? (
        <ReportSheet
          key={`report-${reporting}`}
          visible
          campus={campus}
          live={Boolean(live)}
          onClose={() => onReporting(false)}
          spots={spots}
          notices={notices}
          now={nowMs}
          onReport={actions.report}
          onSee={notice => {
            onReporting(false);
            setSelected(notice.id);
          }}
        />
      ) : null}
      <NoticeSheet
        notice={
          notices.find(n => n.id === (details?.id ?? requestedId)) ?? null
        }
        live={live}
        disabled={disabled}
        now={nowMs}
        onClose={closeDetails}
        onMap={openMap}
      />
      <InviteSheet invite={invite} onClose={() => setInvite(null)} />
      <HowItWorksSheet
        visible={explaining}
        onClose={() => setExplaining(false)}
        items={HOW_IT_WORKS}
      />
    </>
  );
}
