import React from 'react';

import { BottomSheet, Button, Text } from '@components/ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Também há uma cópia no aparelho, que sai junto. */
  kept: boolean;
  removing: boolean;
  disabled: boolean;
  onConfirm: () => void;
};

/** Excluir no portal não tem volta: confirma antes. */
export function RemovalSheet({
  visible,
  onClose,
  title,
  kept,
  removing,
  disabled,
  onConfirm,
}: Props) {
  // no meio da exclusão, a folha espera a resposta do portal
  const close = () => {
    if (!removing) onClose();
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title="Excluir documento?"
      swipeToClose={!removing}
      footer={[
        <Button
          key="cancel"
          label="Cancelar"
          variant="outline"
          disabled={removing}
          onPress={close}
        />,
        <Button
          key="confirm"
          label="Excluir"
          loading={removing}
          loadingLabel="Excluindo…"
          disabled={disabled}
          onPress={onConfirm}
        />,
      ]}
    >
      <Text weight="semibold">{title}</Text>
      <Text tone="muted">
        {`Sai do Aluno Online${kept ? ' e do aparelho' : ''}, e não dá para desfazer.`}
      </Text>
    </BottomSheet>
  );
}
