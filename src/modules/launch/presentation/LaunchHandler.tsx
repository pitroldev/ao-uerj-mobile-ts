import { useCallback, useEffect, useRef } from 'react';
import type { QueryClient } from '@tanstack/react-query';

import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { navigate } from '@services/rootNavigation';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import { showsAccount } from '@root/modules/identity/domain/identityState';
import {
  needsAccount,
  targetSubject,
  type LaunchTarget,
} from '../domain/launchTarget';

function openScreen(target: LaunchTarget) {
  switch (target) {
    case 'home':
      navigate('Início');
      return;
    case 'grades':
      navigate('Início', { focus: 'grades' });
      return;
    case 'map':
      navigate('Mapa');
      return;
    case 'documents':
      navigate('Emissão de Documentos');
      return;
    case 'companion':
      navigate('Companhia agora');
      return;
    case 'campus':
      navigate('Agora no campus');
      return;
    default:
      navigate('Pesquisa de Disciplinas', {
        subjectId: targetSubject(target) ?? undefined,
      });
  }
}

type Access = {
  /** Navegação montada e conta já restaurada (com ou sem login). */
  known: boolean;
  signedIn: boolean;
  owner: { scope: string; period: string } | null;
};

/**
 * O aviso de vaga abre a página da disciplina lida de novo: a cópia salva
 * pode ser de antes de a vaga abrir.
 */
function refreshSubject(
  queryClient: QueryClient,
  { owner }: Access,
  target: LaunchTarget,
) {
  const subject = targetSubject(target);
  if (!subject || !owner) return;
  void queryClient.invalidateQueries({
    queryKey: academicKeys.details(owner.scope, owner.period, subject),
  });
}

function allowed(access: Access, target: LaunchTarget) {
  return access.known && (access.signedIn || !needsAccount(target));
}

/**
 * Aberturas vindas de fora do app (aviso tocado, atalho do ícone, widget):
 * abre a tela do destino quando a navegação estiver pronta e, se a tela pede
 * conta, depois do login (na abertura a conta ainda é restaurada).
 */
export function LaunchHandler({ ready }: { ready: boolean }) {
  const { launches, queryClient } = useAppServices();
  const { status, account } = useIdentity();
  // a conta salva já aparece na abertura: o destino abre com os dados salvos
  const signedIn = showsAccount({ status, account });
  const known = ready && (status !== 'restoring' || signedIn);
  const access = useRef<Access>({
    known: false,
    signedIn: false,
    owner: null,
  });
  const pending = useRef<LaunchTarget | null>(null);
  const open = useCallback(
    (target: LaunchTarget) => {
      refreshSubject(queryClient, access.current, target);
      openScreen(target);
    },
    [queryClient],
  );

  useEffect(() => {
    access.current = { known, signedIn, owner: account };
    const target = pending.current;
    if (!target || !allowed(access.current, target)) return;
    pending.current = null;
    open(target);
  }, [account, known, open, signedIn]);

  // o destino da abertura é lido uma vez; as aberturas seguintes chegam por evento
  useEffect(() => {
    if (!launches) return;
    let active = true;
    const receive = (target: LaunchTarget) => {
      if (allowed(access.current, target)) open(target);
      else pending.current = target;
    };
    void launches.consume().then(target => {
      if (active && target) receive(target);
    });
    const unsubscribe = launches.subscribe(receive);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [launches, open]);

  return null;
}
