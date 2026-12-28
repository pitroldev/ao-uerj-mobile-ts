import React from 'react';
import { useTheme } from 'styled-components/native';

import {
  BottomSheet,
  Icon,
  List,
  ListRow,
  Switch,
  Text,
  type IconName,
} from '@components/ui';
import { useSheetExit } from '@hooks/useSheetExit';

import type { DocumentOption } from './documentOptions';

/** O que acontece depois que a folha desce. */
export type DocumentCommand = Exclude<DocumentOption, 'keep'>;

const ROWS: Record<
  DocumentOption,
  { icon: IconName; label: string; hint?: string; danger?: boolean }
> = {
  share: { icon: 'share', label: 'Compartilhar' },
  keep: {
    icon: 'download',
    label: 'Guardar no aparelho',
    hint: 'Abre sem internet',
  },
  renew: {
    icon: 'refresh',
    label: 'Atualizar',
    hint: 'Exclui este e emite outro hoje',
  },
  remove: { icon: 'delete', label: 'Excluir', danger: true },
  forget: { icon: 'delete', label: 'Apagar do aparelho', danger: true },
};

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: readonly DocumentOption[];
  /** Guardado no aparelho. */
  kept: boolean;
  /** O PDF está sendo guardado agora. */
  keeping: boolean;
  /** O portal está cuidando de um documento: o que precisa dele espera. */
  waiting: boolean;
  /** O PDF já está no celular: compartilhar e guardar não esperam. */
  ready: boolean;
  /** Guarda, ou apaga o que estava guardado. */
  onKeep: () => void;
  onCommand: (command: DocumentCommand) => void;
};

/** O que fazer com um documento, além de abrir. */
export function OptionsSheet({
  visible,
  onClose,
  title,
  options,
  kept,
  keeping,
  waiting,
  ready,
  onKeep,
  onCommand,
}: Props) {
  const theme = useTheme();
  const { leave, onClosed } = useSheetExit(visible, onClose);
  const waits = (option: DocumentOption) => {
    if (option === 'forget') return false;
    const local = option === 'share' || option === 'keep';
    return waiting && !(local && ready);
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      title={title}
    >
      <List>
        {options.map(option => {
          const { icon, label, hint, danger } = ROWS[option];
          const saving = option === 'keep' && keeping;
          const muted = waits(option) && !saving;
          const color = danger ? theme.status.bad.ink : theme.colors.accent;
          const row = {
            leading: (
              <Icon name={icon} color={muted ? theme.colors.inkMuted : color} />
            ),
            title: (
              <Text tone={muted ? 'muted' : danger ? 'bad' : 'ink'}>
                {label}
              </Text>
            ),
            subtitle: saving ? 'Guardando…' : hint,
            divider: false,
            disabled: muted || saving,
          };
          return option === 'keep' ? (
            <ListRow
              key={option}
              {...row}
              trailing={<Switch value={kept || saving} />}
              accessibilityRole="switch"
              accessibilityState={{ checked: kept || saving, busy: saving }}
              // sem o nome aqui, o Android troca o da linha por "ocupado" e não
              // o devolve quando acaba de guardar
              accessibilityLabel={`${label}, ${row.subtitle}`}
              onPress={onKeep}
            />
          ) : (
            <ListRow
              key={option}
              {...row}
              onPress={() => {
                // quem mostra o andamento é a linha, atrás da folha
                void leave().then(() => onCommand(option));
              }}
            />
          );
        })}
      </List>
    </BottomSheet>
  );
}
