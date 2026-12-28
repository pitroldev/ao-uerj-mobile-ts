import React from 'react';
import styled, { useTheme } from 'styled-components/native';

import { Icon, IconButton, LoadingBar, Text } from '@components/ui';

import type { DocumentStatus } from './documentText';

/** O alvo de toque dos três pontos, que fica por cima da linha. */
const OPTIONS_WIDTH = 48;

const Row = styled.View``;

const Open = styled.Pressable<{ $options: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.lg}px;
  min-height: 88px;
  padding: ${({ theme }) => theme.spacing.md}px;
  padding-left: ${({ theme }) => theme.layout.gutter}px;
  padding-right: ${({ theme, $options }) =>
    $options ? OPTIONS_WIDTH + theme.spacing.lg : theme.layout.gutter}px;
`;

const Words = styled.View`
  flex: 1;
  min-width: 0px;
`;

/** Fora do fluxo: a linha não muda de altura quando a barra aparece. */
const Working = styled(LoadingBar)`
  position: absolute;
  bottom: -8px;
`;

const Options = styled.View`
  position: absolute;
  top: 0px;
  right: ${({ theme }) => theme.spacing.sm}px;
  bottom: 0px;
  justify-content: center;
`;

const Line = styled.View`
  position: absolute;
  left: ${({ theme }) => theme.layout.gutter}px;
  right: 0px;
  bottom: 0px;
  height: ${({ theme }) => theme.borders.hairline}px;
  background-color: ${({ theme }) => theme.colors.rule};
`;

/** A folhinha: escrita quando o documento existe, tracejada para emitir. */
const Sheet = styled.View<{ $blank: boolean }>`
  width: 42px;
  height: 54px;
  align-items: ${({ $blank }) => ($blank ? 'center' : 'flex-start')};
  justify-content: ${({ $blank }) => ($blank ? 'center' : 'flex-start')};
  gap: 4px;
  padding: ${({ $blank }) => ($blank ? '0px' : '10px 7px 0px 7px')};
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-style: ${({ $blank }) => ($blank ? 'dashed' : 'solid')};
  border-color: ${({ theme }) => theme.colors.fieldBorder};
  border-radius: ${({ theme }) => theme.radii.sm}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme, $blank }) =>
    $blank ? 'transparent' : theme.colors.surface};
`;

const Stroke = styled.View<{ $width: number; $title?: boolean }>`
  width: ${({ $width }) => $width}%;
  height: ${({ $title }) => ($title ? 3 : 2)}px;
  border-radius: 1px;
  background-color: ${({ theme, $title }) =>
    $title ? theme.colors.accent : theme.colors.ruleStrong};
`;

function Paper({ written, offered }: { written: boolean; offered: boolean }) {
  const theme = useTheme();
  if (written)
    return (
      <Sheet $blank={false}>
        <Stroke $width={60} $title />
        <Stroke $width={100} />
        <Stroke $width={100} />
        <Stroke $width={100} />
        <Stroke $width={100} />
        <Stroke $width={70} />
      </Sheet>
    );
  return (
    <Sheet $blank>
      {offered ? <Icon name="add" color={theme.colors.accent} /> : null}
    </Sheet>
  );
}

type Props = {
  title: string;
  status: DocumentStatus;
  /** Já existe um PDF deste documento. */
  written: boolean;
  /** Dá para abrir ou emitir agora. */
  offered?: boolean;
  /** O que está acontecendo com ele ("Emitindo…"), no lugar da linha de baixo. */
  working?: string | null;
  disabled?: boolean;
  onOpen: () => void;
  /** Sem opções, sem os três pontos. */
  onOptions?: () => void;
  /** O `List` tira o fio da última linha. */
  divider?: boolean;
};

/** Um documento: o toque abre o PDF, e os três pontos, o resto. */
export function DocumentRow({
  title,
  status,
  written,
  offered = true,
  working = null,
  disabled = false,
  onOpen,
  onOptions,
  divider = true,
}: Props) {
  const theme = useTheme();
  return (
    <Row>
      <Open
        $options={Boolean(onOptions)}
        onPress={onOpen}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${working ?? status.text}`}
        accessibilityState={{ disabled, busy: working !== null }}
        style={({ pressed }) =>
          pressed && { backgroundColor: theme.colors.surfaceMuted }
        }
      >
        <Paper written={written} offered={offered} />
        <Words>
          <Text
            weight="semibold"
            variant="body"
            tone={offered ? 'ink' : 'muted'}
          >
            {title}
          </Text>
          {working ? (
            <>
              <Text variant="meta" tone="accent" weight="medium">
                {working}
              </Text>
              <Working />
            </>
          ) : (
            <Text
              variant="meta"
              tone={status.tone}
              weight={status.tone === 'muted' ? 'regular' : 'medium'}
            >
              {status.text}
            </Text>
          )}
        </Words>
      </Open>
      {onOptions && !working ? (
        <Options pointerEvents="box-none">
          <IconButton
            icon="more_vert"
            accessibilityLabel={`Opções: ${title}`}
            onPress={onOptions}
          />
        </Options>
      ) : null}
      {divider ? <Line /> : null}
    </Row>
  );
}
