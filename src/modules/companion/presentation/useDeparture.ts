import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { attempt } from '@root/shared/attempt';
import { AppError } from '@root/shared/errors/AppError';
import { CompanionError } from '../domain/companion';
import {
  closesAt,
  forgetAt,
  visibleDeparture,
  type DepartureAction,
  type DepartureStatus,
} from '../domain/departure';
import { companionErrorMessage } from './companionText';
import { useCompanionWatch } from './useCompanionWatch';

const POLL_MS = 8_000;

function reason(error: unknown, action: DepartureAction) {
  if (error instanceof CompanionError) {
    if (error.refusal === 'closed')
      return 'O prazo desta saída passou. Confira o próximo horário.';
    if (error.refusal === 'ended')
      return 'Seu pedido mudou. Confira como está a saída antes de continuar.';
  }
  if (error instanceof AppError && error.code === 'NETWORK') {
    if (action.action === 'answer')
      return 'Não deu para confirmar sua resposta. Confira a internet e tente de novo.';
    return 'Sem conexão. Não foi possível confirmar o pedido. Confira a internet e tente de novo.';
  }
  return companionErrorMessage(error, 'home');
}

export function useDeparture(now: Date, enabled = true) {
  const focused = useIsFocused();
  const { departures, identity } = useAppServices();
  const { account } = useIdentity();
  const scope = account?.scope;
  const client = useQueryClient();
  const key = ['companion', scope ?? 'signed-out', 'departure'] as const;
  const snapshot = useSyncExternalStore(
    departures.subscribe,
    departures.getSnapshot,
  );
  useEffect(() => {
    void departures.load();
  }, [departures, scope]);
  const hint = snapshot?.scope === scope ? snapshot?.hint : null;
  const active =
    hint &&
    forgetAt(hint.at, hint.phase) > now.getTime() &&
    hint.phase !== 'done';
  const [busy, setBusy] = useState(false);
  const [lastFailure, setFailure] = useState<{
    scope: string;
    request?: string;
    phase?: string;
    action: DepartureAction;
    message: string;
    retry: boolean;
  } | null>(null);
  const lock = useRef(false);
  const query = useQuery<DepartureStatus>({
    queryKey: key,
    queryFn: ({ signal }) => departures.status({ signal }),
    enabled: !!scope && focused && !busy && (enabled || !!active),
    refetchInterval: q => {
      const phase = q.state.data?.departure?.phase;
      return phase === 'waiting' || phase === 'formed' ? POLL_MS : false;
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    networkMode: 'always',
  });
  const departure = visibleDeparture(
    query.data?.departure ?? null,
    now.getTime(),
  );
  const watch = useCompanionWatch(focused ? query.data : undefined);
  const failure =
    lastFailure &&
    lastFailure.scope === scope &&
    lastFailure.request === departure?.request &&
    lastFailure.phase === departure?.phase
      ? lastFailure.action.action === 'accept' &&
        now.getTime() >= closesAt(lastFailure.action.at)
        ? {
            ...lastFailure,
            retry: false,
            message: 'O prazo desta saída passou. Confira o próximo horário.',
          }
        : lastFailure
      : null;
  const checking =
    departure?.phase === 'waiting' && now.getTime() >= closesAt(departure.at);
  const { refetch } = query;
  useEffect(() => {
    if (focused && checking) void refetch();
  }, [checking, focused, refetch]);

  /** A resposta de uma leitura anterior não pode desfazer um aceite. */
  async function send(action: DepartureAction): Promise<boolean> {
    if (lock.current || !scope) return false;
    lock.current = true;
    setBusy(true);
    setFailure(null);
    return attempt(
      async () => {
        await client.cancelQueries({ queryKey: key });
        const value = await departures.act(action);
        if (identity.getSnapshot().account?.scope !== scope) return false;
        await client.cancelQueries({ queryKey: key });
        client.setQueryData(key, value);
        return true;
      },
      async error => {
        if (identity.getSnapshot().account?.scope !== scope) return false;
        const conflict = error instanceof CompanionError;
        // Uma queda de conexão pode ocorrer depois de o servidor confirmar a saída.
        if (
          conflict ||
          (error instanceof AppError && error.code === 'NETWORK')
        ) {
          const latest = await refetch();
          if (identity.getSnapshot().account?.scope !== scope) return false;
          const current = latest.data?.departure;
          if (
            latest.isSuccess &&
            action.action === 'answer' &&
            current?.request === action.request &&
            current.reply
          )
            return current.reply === action.reply;
          if (
            latest.isSuccess &&
            action.action === 'accept' &&
            current &&
            (current.phase === 'waiting' || current.phase === 'formed') &&
            current.route === action.route &&
            current.at === action.at &&
            current.name === action.name
          )
            return true;
        }
        if (action.action === 'accept') departures.record('failed');
        setFailure({
          scope,
          request: departure?.request,
          phase: departure?.phase,
          action,
          message: reason(error, action),
          retry: !conflict,
        });
        return false;
      },
    ).finally(() => {
      lock.current = false;
      setBusy(false);
    });
  }
  return {
    query,
    watch,
    now: now.getTime(),
    departure,
    checking,
    busy,
    send,
    failure,
    clearFailure: () => setFailure(null),
    record: departures.record.bind(departures),
    hasHint: !!active,
    focused,
  };
}

export type DepartureController = ReturnType<typeof useDeparture>;
