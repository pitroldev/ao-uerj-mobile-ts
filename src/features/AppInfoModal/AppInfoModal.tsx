import React, { useEffect, useEffectEvent, useState } from 'react';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { version } from '@/package.json';
import { BottomSheet, Button, snackbar } from '@components/ui';

import { AppInfoList } from './AppInfoList';
import { APP_INFO_VERSION_KEY } from './info';
import { Description } from './AppInfoModal.styles';

type Props = {
  /** Espera a vez: outra folha está aberta ou prestes a abrir. */
  hold?: boolean;
  onOpen?: () => void;
  /** A folha terminou de descer. */
  onClosed?: () => void;
};

/**
 * Folha "Funcionalidades exclusivas", mostrada uma vez por versão do app:
 * o que o AO UERJ faz além do Aluno Online.
 */
export const AppInfoModal = ({ hold = false, onOpen, onClosed }: Props) => {
  const { preferences } = useAppServices();
  const { account } = useIdentity();
  // Conta para a qual a folha foi aberta: trocar de conta já a esconde.
  const [shownFor, setShownFor] = useState<typeof account>(null);
  // continua a mesma enquanto a folha desce, para a lista não mudar na saída
  const [seen, setSeen] = useState<string | null>(null);
  const visible = account != null && shownFor === account && !hold;
  const opened = useEffectEvent(() => onOpen?.());
  useEffect(() => {
    if (visible) opened();
  }, [visible]);
  useEffect(() => {
    let active = true;
    if (account)
      void preferences
        .read<string>(account.scope, APP_INFO_VERSION_KEY)
        .then(seenVersion => {
          if (!active) return;
          setSeen(seenVersion);
          setShownFor(seenVersion !== version ? account : null);
        })
        .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [account, preferences]);
  const handleClose = () => {
    setShownFor(null);
    if (account)
      void preferences
        .write(account.scope, APP_INFO_VERSION_KEY, version)
        .catch(() =>
          snackbar.error('Não foi possível salvar esta preferência.'),
        );
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      onClosed={onClosed}
      title="Funcionalidades exclusivas"
      footer={<Button label="Entendi" onPress={handleClose} />}
    >
      <Description tone="muted">
        O que o AO UERJ faz além do Aluno Online:
      </Description>
      <AppInfoList seen={seen} />
    </BottomSheet>
  );
};
