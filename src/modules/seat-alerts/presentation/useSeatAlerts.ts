import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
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

/** Para quem espera vaga, a página lida há mais que isso não serve. */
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

/**
 * A página da disciplina com as vagas de agora. A que já passou da hora é lida
 * de novo no portal, e aí volta `null`.
 */
function useCurrentPage() {
  const queryClient = useQueryClient();
  const { account } = useIdentity();
  // só os textos: a conta muda de objeto a cada login, e quem depende daqui
  // leria o portal outra vez
  const scope = account?.scope;
  const period = account?.period;
  return useCallback(
    (subject: string): SubjectInfo | null => {
      if (scope === undefined || period === undefined) return null;
      const queryKey = academicKeys.details(scope, period, subject);
      const page = queryClient.getQueryState<SubjectInfo>(queryKey);
      if (page?.data && Date.now() - page.dataUpdatedAt < FRESH_PAGE_MS)
        return page.data;
      void queryClient.refetchQueries({ queryKey }, { cancelRefetch: false });
      return null;
    },
    [period, queryClient, scope],
  );
}

/**
 * A disciplina na tela. A vaga que o aluno vê nela não vira aviso, e quem
 * espera vaga nela vê as de agora ao abrir a página ou voltar para o app: a
 * cópia salva, que vale horas, mostraria lotada a turma que já abriu.
 */
export function useSubjectOnScreen(subjectId: string | undefined) {
  const { seatAlerts } = useAppServices().notifications;
  const currentPage = useCurrentPage();
  const alerts = useSeatAlerts();
  const subject = subjectId && subjectKey(subjectId);
  const waiting = alerts?.some(alert => alert.subjectId === subject) ?? false;
  useFocusEffect(
    useCallback(() => {
      if (!subject) return undefined;
      const close = seatAlerts?.viewing(subject);
      if (!waiting) return close;
      currentPage(subject);
      const listener = AppState.addEventListener('change', state => {
        if (state === 'active') currentPage(subject);
      });
      return () => {
        listener.remove();
        close?.();
      };
    }, [currentPage, seatAlerts, subject, waiting]),
  );
}

/** Liga e desliga o aviso de uma turma; as falhas aparecem no snackbar. */
export function useSeatAlertToggle(
  target: SeatAlertTarget & { subjectName: string },
) {
  const { seatAlerts } = useAppServices().notifications;
  const currentPage = useCurrentPage();

  /**
   * As vagas de agora vão para o servidor: a página na tela pode ser de horas
   * atrás, e a turma já ter vaga. A que é lida de novo chega a ele pela própria
   * leitura (createSeatAlerts).
   */
  const sendSeats = () => {
    const page = currentPage(target.subjectId);
    if (page) void seatAlerts?.observe(target.subjectId, page);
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
