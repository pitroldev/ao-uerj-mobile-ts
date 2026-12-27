import React, { useEffect, useEffectEvent, useState } from 'react';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import { version } from '@/package.json';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';
import {
  BottomSheet,
  Button,
  IconTile,
  List,
  ListRow,
  Tag,
  snackbar,
} from '@components/ui';

import { APP_INFO, APP_INFO_VERSION_KEY } from './info';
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
  const { preferences, companion } = useAppServices();
  const { account } = useIdentity();
  const { campus } = useCampus();
  // sem os avisos no aparelho (sem o módulo nativo) ou com eles desligados
  // pelo aviso remoto
  const { supported, remoteDisabled, backgroundChecks } =
    useNotificationSettings().snapshot;
  const items = APP_INFO.filter(
    info =>
      (!info.needsNotifications || (supported && !remoteDisabled)) &&
      (!info.needsCompanion || companion.supported) &&
      (!campus || !info.campuses || info.campuses.includes(campus)),
  ).map(info => ({
    ...info,
    description:
      (!backgroundChecks && info.remindersOnly) ||
      (campus === 'sao-goncalo' && info.saoGoncalo) ||
      info.description,
  }));
  // Conta para a qual a folha foi aberta: trocar de conta já a esconde.
  const [shownFor, setShownFor] = useState<typeof account>(null);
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
          if (active) setShownFor(seenVersion !== version ? account : null);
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
      <List>
        {items.map(info => (
          <ListRow
            key={info.title}
            leading={<IconTile icon={info.icon ?? 'star'} />}
            title={info.title}
            meta={info.description}
            accessibilityLabel={`${info.title}${info.isNew ? ', novo' : ''}. ${
              info.description
            }`}
          >
            {info.isNew ? <Tag tone="accent" label="Novo" /> : null}
          </ListRow>
        ))}
      </List>
    </BottomSheet>
  );
};
