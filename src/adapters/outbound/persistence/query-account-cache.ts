import {
  dehydrate,
  hydrate,
  type DehydratedState,
  type QueryClient,
} from '@tanstack/react-query';
import type { AccountDataLifecycle } from '@root/modules/identity/application/ports';
import type { KeyValueStorage } from './storage';

export const MAX_CACHE_AGE = 7 * 24 * 60 * 60 * 1000;
/**
 * Com o cache cifrado (cofre do Android), o que muda pouco vale o período
 * inteiro, mesmo com uma greve no meio: o aluno sem internet ou com o portal
 * fora do ar por semanas continua com a grade, as notas e o histórico.
 */
export const LONG_CACHE_AGE = 180 * 24 * 60 * 60 * 1000;
const LONG_LIVED = new Set([
  'schedule',
  'grades',
  'history',
  'complementary-activities',
  'curriculum',
  'synthesis',
  'universal-subjects',
]);

/** Validade de cada consulta no disco: o RID e os detalhes seguem com 7 dias. */
export function longLivedCacheAge(queryKey: readonly unknown[]): number {
  return LONG_LIVED.has(queryKey[3] as string) ? LONG_CACHE_AGE : MAX_CACHE_AGE;
}

type Options = {
  /** Validade de cada consulta no disco (padrão: 7 dias para todas). */
  maxAge?: (queryKey: readonly unknown[]) => number;
};

/** A lista curta de cada campus pode ser lida ao reabrir sem rede. Os demais
 * dados temporários, incluindo medições individuais, ficam fora do disco. */
const CAMPUS_MAX_AGE = 30 * 60_000;
export function createQueryAccountCache(
  queryClient: QueryClient,
  storage: KeyValueStorage,
  clearPreferences: (scope: string) => Promise<void> = async () => {},
  { maxAge = () => MAX_CACHE_AGE }: Options = {},
) {
  let scope: string | null = null;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writes: Promise<void> = Promise.resolve();
  const key = (account: string) => `ao:v2:academic-cache:${account}`;
  const isCampusList = (keyParts: readonly unknown[]) =>
    keyParts[0] === 'campus-now' &&
    keyParts.length === 4 &&
    keyParts[2] === 'list';
  const isAccountQuery = (queryKey: readonly unknown[], account: string) =>
    queryKey[1] === account &&
    (queryKey[0] === 'academics' || isCampusList(queryKey));
  const validFor = (queryKey: readonly unknown[]) =>
    isCampusList(queryKey) ? CAMPUS_MAX_AGE : maxAge(queryKey);

  function flush(): Promise<void> {
    if (timer) clearTimeout(timer);
    timer = undefined;
    const account = scope;
    const version = revision;
    if (!account) return writes;
    const state = dehydrate(queryClient, {
      shouldDehydrateMutation: () => false,
      shouldDehydrateQuery: query =>
        isAccountQuery(query.queryKey, account) &&
        query.state.data !== undefined &&
        Date.now() - query.state.dataUpdatedAt <= validFor(query.queryKey),
    });
    // A failed background refresh must not erase the last successful data,
    // and errors/request objects must never be serialized to disk.
    state.queries = state.queries.map(query => ({
      queryKey: query.queryKey,
      queryHash: query.queryHash,
      dehydratedAt: query.dehydratedAt,
      state: {
        ...query.state,
        // Só o último quadro dos avisos. Pedidos e alertas voltam da conta ao reconectar.
        data:
          isCampusList(query.queryKey) &&
          typeof query.state.data === 'object' &&
          query.state.data !== null
            ? { ...query.state.data, live: undefined }
            : query.state.data,
        status: 'success',
        fetchStatus: 'idle',
        error: null,
        errorUpdatedAt: 0,
        fetchFailureCount: 0,
        fetchFailureReason: null,
      },
    }));
    writes = writes
      .catch(() => undefined)
      .then(async () => {
        if (scope !== account || revision !== version) return;
        await storage.setItem(
          key(account),
          JSON.stringify({ version: 2, savedAt: Date.now(), state }),
        );
      });
    return writes;
  }

  const unsubscribe = queryClient.getQueryCache().subscribe(event => {
    if (!scope || !isAccountQuery(event.query.queryKey, scope)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void flush().catch(() => undefined);
    }, 200);
  });

  const lifecycle: AccountDataLifecycle = {
    async activate(account) {
      const version = ++revision;
      scope = account;
      const raw = await storage.getItem(key(account));
      if (!raw || scope !== account || revision !== version) return;
      try {
        const cached = JSON.parse(raw) as {
          version: number;
          savedAt: number;
          state: DehydratedState;
        };
        if (cached.version !== 2 || !Number.isFinite(cached.savedAt)) return;
        const queries = cached.state.queries.filter(
          query =>
            isAccountQuery(query.queryKey, account) &&
            Number.isFinite(query.state.dataUpdatedAt) &&
            Date.now() - query.state.dataUpdatedAt <= validFor(query.queryKey),
        );
        // Restored queries have no observer until their screen opens. With a
        // gcTime they would be collected and the next flush would rewrite the
        // cache without them; the disk validity above is what expires them.
        hydrate(
          queryClient,
          { mutations: [], queries },
          { defaultOptions: { queries: { gcTime: Infinity } } },
        );
      } catch {
        await storage.removeItem(key(account));
      }
    },
    async clear(account) {
      const activeAccount = scope;
      ++revision;
      scope = null;
      if (timer) clearTimeout(timer);
      timer = undefined;
      await queryClient.cancelQueries();
      queryClient.clear();
      await writes.catch(() => undefined);
      const owners = new Set(
        [account, activeAccount].filter(
          (value): value is string => value !== null,
        ),
      );
      await Promise.all(
        [...owners].flatMap(owner => [
          storage.removeItem(key(owner)),
          clearPreferences(owner),
        ]),
      );
    },
  };
  return {
    lifecycle,
    flush,
    dispose() {
      unsubscribe();
      if (timer) clearTimeout(timer);
    },
  };
}
