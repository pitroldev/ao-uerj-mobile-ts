import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { AppState } from 'react-native';
import {
  useQuery,
  useQueryClient,
  useMutation,
  type QueryClient,
} from '@tanstack/react-query';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { isTransientError } from '@root/shared/errors/AppError';
import { useDelayedMoment } from '@root/modules/delivery/presentation/positiveMoments';
import type { CampusNowSnapshot } from '../application/CampusNow';
import {
  CampusNowError,
  type CampusNotice,
  type CommunitySummary,
  type Earned,
  type NoticeAnswer,
  type NoticeCampus,
  type NoticeList,
  type NoticeRequest,
  type NoticeResult,
  type YouSummary,
  type WaitCommand,
  type WaitSummary,
} from '../domain/campusNow';
import { roomClasses } from '../domain/nearby';
import { campusKeys } from './queryKeys';

/** Com a tela na frente, a lista anda a cada 30 s; no Início, a cada minuto. */
const LIST_POLL_MS = 30_000;
export const HOME_POLL_MS = 60_000;
/** O "Valeu" novo aparece na lista antes da folha de avaliação da loja. */
const THANKED_MOMENT_MS = 2_500;

const retry = (count: number, error: unknown) =>
  !(error instanceof CampusNowError) && isTransientError(error) && count < 2;

function useScope() {
  const { account } = useIdentity();
  return account?.scope ?? 'signed-out';
}

/**
 * As escolhas do aparelho (o que o aluno dispensou hoje, a primeira visita e
 * o que o celular já perguntou), relidas quando o app volta para a frente: a
 * verificação sem tela pode ter perguntado algo nesse meio-tempo.
 */
export function useCampusNowState(): CampusNowSnapshot {
  const { campusNow } = useAppServices();
  useEffect(() => {
    void campusNow.load();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void campusNow.load();
    });
    return () => subscription.remove();
  }, [campusNow]);
  return useSyncExternalStore(campusNow.subscribe, campusNow.getSnapshot);
}

/**
 * As salas da grade ficam no aparelho para a verificação sem tela, que não
 * entra no portal. Vale em qualquer campus: as salas antigas do Maracanã de
 * quem saiu de lá não podem seguir perguntando "ainda está lá?".
 */
export function useCampusClasses(
  schedule: readonly AttendedClassesSchedule[] | undefined,
) {
  const { campusNow } = useAppServices();
  const { account } = useIdentity();
  const classes = useMemo(
    () => (schedule ? roomClasses(schedule) : null),
    [schedule],
  );
  useEffect(() => {
    if (classes && account && campusNow.supported)
      void campusNow.rememberClasses(classes).catch(() => undefined);
  }, [account, campusNow, classes]);
}

/**
 * Os avisos que valem agora, quantos ajudaram hoje e os pontos do aluno.
 * Atualiza a cada `interval` enquanto `poll` (a tela na frente) e, quando a
 * tela volta para a frente (pelo menu, que não a desmonta), na hora se a
 * lista estiver vencida: "agora" não pode mostrar a lista de quando o aluno
 * saiu.
 */
export function useCampusNotices({
  campus = 'maracana',
  enabled = true,
  poll = true,
  interval = LIST_POLL_MS,
}: {
  campus?: NoticeCampus;
  enabled?: boolean;
  poll?: boolean;
  interval?: number;
} = {}) {
  const { campusNow } = useAppServices();
  const { account } = useIdentity();
  const scope = useScope();
  const query = useQuery<NoticeList>({
    queryKey: campusKeys.list(scope, campus),
    queryFn: ({ signal }) => campusNow.list(campus, { signal }),
    enabled: enabled && campusNow.supported && Boolean(account),
    refetchOnMount: current =>
      campus === 'maracana' && current.state.data && !current.state.data.live
        ? 'always'
        : true,
    refetchInterval: current =>
      !poll
        ? false
        : current.state.data?.live?.watches.some(
              w => w.answeredAt === null && w.expiresAt > Date.now(),
            )
          ? 15_000
          : interval,
    staleTime: LIST_POLL_MS / 2,
    retry,
  });
  // só na volta: o intervalo cuida do resto, sem uma busca a mais por ciclo
  const polling = useRef(poll);
  const { isStale, refetch } = query;
  useEffect(() => {
    const resumed = poll && !polling.current;
    polling.current = poll;
    if (resumed && enabled && campusNow.supported && account && isStale)
      void refetch();
  }, [poll, isStale, refetch, enabled, campusNow.supported, account]);
  // o que a tela já mostrou (o nível, o aviso confirmado) não vira aviso do
  // celular; um "Valeu" novo num aviso do aluno é um momento bom
  const { data } = query;
  const thankedMoment = useDelayedMoment(THANKED_MOMENT_MS);
  useEffect(() => {
    if (!enabled || !data) return;
    campusNow.observe(data).then(
      thanked => {
        if (thanked) thankedMoment();
      },
      () => undefined,
    );
  }, [campusNow, data, enabled, thankedMoment]);
  return query;
}

/** Os pontos, as contagens, a semana e os avisos de hoje do aluno no campus. */
export function useCampusYou({
  campus = 'maracana',
  enabled = true,
}: { campus?: NoticeCampus; enabled?: boolean } = {}) {
  const { campusNow } = useAppServices();
  const { account } = useIdentity();
  const scope = useScope();
  return useQuery<YouSummary>({
    queryKey: campusKeys.you(scope, campus),
    queryFn: ({ signal }) => campusNow.you(campus, { signal }),
    enabled: enabled && campusNow.supported && Boolean(account),
    staleTime: 60_000,
    retry,
  });
}

/** O campus somado: a semana e o mês (`month` AAAA-MM). */
export function useCampusCommunity(
  month: string,
  {
    campus = 'maracana',
    enabled = true,
  }: { campus?: NoticeCampus; enabled?: boolean } = {},
) {
  const { campusNow } = useAppServices();
  const { account } = useIdentity();
  const scope = useScope();
  return useQuery<CommunitySummary>({
    queryKey: campusKeys.community(scope, campus, month),
    queryFn: ({ signal }) => campusNow.community(campus, month, { signal }),
    enabled: enabled && campusNow.supported && Boolean(account),
    // trocar de mês mantém o resumo anterior na tela até o novo chegar; o de
    // outro campus, não
    placeholderData: (previous, query) =>
      query?.queryKey[3] === campus ? previous : undefined,
    staleTime: 5 * 60_000,
    retry,
  });
}

/** Troca (ou tira, se já não vale) um aviso na lista guardada do campus dele. */
function putNotice(
  queryClient: QueryClient,
  scope: string,
  notice: CampusNotice,
  { you, replaced = null }: { you?: Earned; replaced?: string | null } = {},
) {
  const key = campusKeys.list(scope, notice.campus);
  queryClient.setQueryData<NoticeList>(key, current => {
    if (!current) return current;
    const others = current.notices.filter(
      item => item.id !== notice.id && item.id !== replaced,
    );
    const index = current.notices.findIndex(item => item.id === notice.id);
    const notices =
      notice.state !== 'active'
        ? others
        : index >= 0
          ? current.notices
              .filter(item => item.id !== replaced)
              .map(item => (item.id === notice.id ? notice : item))
          : [notice, ...others];
    return {
      ...current,
      notices,
      you: you
        ? {
            points: you.points,
            level: you.level,
            levelAt: you.levelAt,
            nextLevelAt: you.nextLevelAt,
          }
        : current.you,
    };
  });
}

export type ActionOutcome = {
  notice: CampusNotice;
  /** Os pontos de antes, para dizer o que mudou (e o nível novo). */
  before: number | null;
  you: Earned;
};

/**
 * As ações do aluno (avisar, responder, agradecer, denunciar, dispensar),
 * com a lista guardada atualizada na hora: quem respondeu não espera a
 * próxima busca para ver o próprio voto.
 */
export function useCampusActions() {
  const { campusNow } = useAppServices();
  const queryClient = useQueryClient();
  const scope = useScope();

  // o nível vem nas duas listas; a mais nova é a de maior nível
  const levelBefore = useCallback(() => {
    const levels = queryClient
      .getQueriesData<NoticeList>({ queryKey: campusKeys.lists(scope) })
      .flatMap(([, data]) => (data ? [data.you.level] : []));
    return levels.length ? Math.max(...levels) : null;
  }, [queryClient, scope]);

  // os números de todos (quantos ajudaram hoje) e os do aluno vêm de novo
  const settle = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: campusKeys.yous(scope) });
    void queryClient.invalidateQueries({ queryKey: campusKeys.lists(scope) });
  }, [queryClient, scope]);

  const report = useCallback(
    async (
      request: NoticeRequest,
    ): Promise<NoticeResult & { before: number | null }> => {
      const before = levelBefore();
      const result = await campusNow.report(request);
      putNotice(queryClient, scope, result.notice, {
        you: result.you,
        replaced: result.replaced,
      });
      settle();
      return { ...result, before };
    },
    [campusNow, levelBefore, queryClient, scope, settle],
  );

  const answer = useCallback(
    async (id: string, value: NoticeAnswer): Promise<ActionOutcome> => {
      const before = levelBefore();
      try {
        const result = await campusNow.answer(id, value);
        putNotice(queryClient, scope, result.notice, { you: result.you });
        settle();
        return { ...result, before };
      } catch (error) {
        // acabou ou já respondido: a lista guardada está velha
        if (error instanceof CampusNowError)
          void queryClient.invalidateQueries({
            queryKey: campusKeys.lists(scope),
          });
        throw error;
      }
    },
    [campusNow, levelBefore, queryClient, scope, settle],
  );

  const thank = useCallback(
    async (id: string): Promise<ActionOutcome> => {
      const before = levelBefore();
      const result = await campusNow.thank(id);
      putNotice(queryClient, scope, result.notice, { you: result.you });
      settle();
      return { ...result, before };
    },
    [campusNow, levelBefore, queryClient, scope, settle],
  );

  const flag = useCallback(
    async (id: string) => {
      await campusNow.flag(id);
      queryClient.setQueriesData<NoticeList>(
        { queryKey: campusKeys.lists(scope) },
        current =>
          current
            ? {
                ...current,
                notices: current.notices.map(item =>
                  item.id === id ? { ...item, flagged: true } : item,
                ),
              }
            : current,
      );
    },
    [campusNow, queryClient, scope],
  );

  const skip = useCallback((id: string) => campusNow.skip(id), [campusNow]);

  const watch = useCallback(
    async (source: string, enabled: boolean) => {
      const key = campusKeys.list(scope, 'maracana');
      const change = async () => {
        const live = await campusNow.watch(source, enabled);
        await queryClient.cancelQueries({ queryKey: key });
        queryClient.setQueryData<NoticeList>(key, current =>
          current ? { ...current, live } : current,
        );
        return live;
      };
      // `.finally` da promessa: o React Compiler 1.0 não compila try/finally.
      return change().finally(() => {
        void queryClient.invalidateQueries({ queryKey: key });
      });
    },
    [campusNow, queryClient, scope],
  );
  return { report, answer, thank, flag, skip, watch };
}

/** As medições só são consultadas ao abrir a espera, nunca no mapa ou no Início. */
export function useWaitTime() {
  const { campusNow } = useAppServices();
  const scope = useScope();
  const client = useQueryClient();
  const queryKey = campusKeys.wait(scope);
  const query = useQuery<WaitSummary>({
    queryKey,
    queryFn: ({ signal }) => campusNow.wait(undefined, { signal }),
    enabled: campusNow.supported && scope !== 'signed-out',
    retry,
    refetchInterval: 60_000,
  });
  const change = useMutation({
    mutationFn: async (command: WaitCommand) => {
      await client.cancelQueries({ queryKey });
      return campusNow.wait(command);
    },
    onSuccess: data => client.setQueryData(queryKey, data),
    onError: () => {
      void client.invalidateQueries({ queryKey });
    },
  });
  return { query, change };
}
