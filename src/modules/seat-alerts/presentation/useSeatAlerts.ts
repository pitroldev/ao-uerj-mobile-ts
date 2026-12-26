import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { snackbar } from '@components/ui';
import type { SubjectInfo } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import { systemTexts } from '@root/modules/notifications/presentation/systemTexts';
import type { SeatAlertsSnapshot } from '../application/SavedSeatAlerts';
import type { SeatAlert, SeatAlertTarget } from '../domain/seatAlerts';
import { seatErrorText } from './seatAlertText';

/** A página lida há mais que isso é lida de novo ao ligar o aviso. */
const FRESH_PAGE_MS = 5 * 60 * 1000;

const NOTHING: SeatAlertsSnapshot = { scope: null, alerts: [] };
const nothing = () => NOTHING;
const noSubscription = () => () => undefined;

/**
 * Os avisos de vaga do aluno. `null` onde não há como avisar: aparelho sem a
 * sessão de aluno ou recurso desligado pelo aviso remoto.
 */
export function useSeatAlerts(): readonly SeatAlert[] | null {
  const { seatAlerts } = useAppServices().notifications;
  const { account } = useIdentity();
  const { status } = useRemoteStatus();
  const snapshot = useSyncExternalStore(
    seatAlerts?.subscribe ?? noSubscription,
    seatAlerts?.getSnapshot ?? nothing,
  );
  const scope = account?.scope;
  useEffect(() => {
    if (scope) void seatAlerts?.load();
  }, [seatAlerts, scope]);
  if (
    !seatAlerts ||
    isFeatureDisabled(status, 'seat-alerts') ||
    isFeatureDisabled(status, 'notifications')
  )
    return null;
  return snapshot.scope === scope ? snapshot.alerts : NOTHING.alerts;
}

/** Com a disciplina na tela, a vaga que o aluno vê nela não vira aviso. */
export function useSubjectOnScreen(subjectId: string | undefined) {
  const { seatAlerts } = useAppServices().notifications;
  useFocusEffect(
    useCallback(
      () =>
        subjectId ? seatAlerts?.viewing(subjectKey(subjectId)) : undefined,
      [seatAlerts, subjectId],
    ),
  );
}

/** Liga e desliga o aviso de uma turma; as falhas aparecem no snackbar. */
export function useSeatAlertToggle(
  target: SeatAlertTarget & { subjectName: string },
) {
  const { seatAlerts } = useAppServices().notifications;
  const { account } = useIdentity();
  const queryClient = useQueryClient();

  /**
   * As vagas de agora vão para o servidor: a página na tela pode ser de horas
   * atrás, e a turma já ter vaga.
   */
  const sendSeats = () => {
    if (!account || !seatAlerts) return;
    const queryKey = academicKeys.details(
      account.scope,
      account.period,
      target.subjectId,
    );
    const page = queryClient.getQueryState<SubjectInfo>(queryKey);
    if (page?.data && Date.now() - page.dataUpdatedAt < FRESH_PAGE_MS)
      void seatAlerts.observe(target.subjectId, page.data);
    // a página nova chega ao servidor pela leitura (createSeatAlerts)
    else void queryClient.refetchQueries({ queryKey });
  };

  return useMutation({
    mutationFn: async (on: boolean) => {
      if (on) return seatAlerts?.ask(target);
      await seatAlerts?.cancel(target);
      return undefined;
    },
    onSuccess: result => {
      if (result === 'on') sendSeats();
      if (result === 'denied')
        snackbar.error(
          'Não foi possível ligar o aviso.',
          systemTexts().returnDeniedHint,
        );
    },
    onError: (error, on) =>
      snackbar.error(
        `Não foi possível ${on ? 'ligar' : 'desligar'} o aviso.`,
        seatErrorText(error),
      ),
  });
}
