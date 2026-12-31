import React, { useState } from 'react';
import styled from 'styled-components/native';

import {
  BottomSheet,
  Button,
  OptionList,
  Text,
  snackbar,
} from '@components/ui';
import { attempt } from '@root/shared/attempt';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import {
  REPORT_REASONS,
  type ReportReason,
} from '@root/modules/companion/domain/companion';
import {
  companionErrorMessage,
  REASON_TEXT,
} from '@root/modules/companion/presentation/companionText';

const Lede = styled(Text)`
  margin-top: ${({ theme }) => theme.spacing.xs}px;
  margin-bottom: ${({ theme }) => theme.spacing.lg}px;
`;

type Props = {
  visible: boolean;
  callId: string;
  title: string;
  /** Quem chamou: a denúncia dele não tira a chamada do ar. */
  host?: boolean;
  onClose: () => void;
  onReported: () => void;
};

/** O que acontece depois da denúncia, dito a quem denunciou. */
function reportedText(reason: ReportReason, host: boolean): string {
  if (host)
    return 'A moderação vai olhar. Se quiser, tire a pessoa em "Quem vai".';
  if (reason === 'harassment')
    return 'Saiu do ar para quem ainda não entrou. A moderação vai olhar.';
  return 'Se mais alguém de dentro denunciar, sai do ar. A moderação vai olhar.';
}

export function ReportSheet({
  visible,
  callId,
  title,
  host = false,
  onClose,
  onReported,
}: Props) {
  const { companion } = useAppServices();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    if (!reason) return;
    setSending(true);
    await attempt(
      async () => {
        await companion.report(callId, reason);
        snackbar.success('Denúncia enviada', reportedText(reason, host));
        onReported();
      },
      error => snackbar.error(companionErrorMessage(error)),
    ).finally(() => setSending(false));
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Denunciar"
      meta={title}
      swipeToClose={!sending}
      footer={[
        <Button
          key="cancel"
          variant="outline"
          label="Cancelar"
          disabled={sending}
          onPress={onClose}
        />,
        <Button
          key="send"
          label="Enviar"
          loading={sending}
          loadingLabel="Enviando…"
          disabled={!reason}
          onPress={() => {
            void send();
          }}
        />,
      ]}
    >
      <Lede tone="muted">
        Só a moderação pode identificar quem denunciou e quem estava no grupo.
        {host
          ? ' Para tirar alguém, use "Tirar" em Quem vai.'
          : ' Assédio tira do ar na hora; outro motivo, quando duas pessoas de dentro denunciam. Depois, se quiser, saia.'}{' '}
        Se for urgente, procure a segurança do campus.
      </Lede>
      <OptionList
        accessibilityLabel="Motivo"
        options={REPORT_REASONS.map(value => ({
          value,
          label: REASON_TEXT[value],
        }))}
        value={reason}
        onSelect={setReason}
      />
    </BottomSheet>
  );
}
