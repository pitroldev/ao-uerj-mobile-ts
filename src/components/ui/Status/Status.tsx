import React from 'react';
import {
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import { formatGrade } from '@utils/formatGrade';
import { numberToColor } from '@utils/numberToColor';
import { Icon, type IconName } from '../Icon';
import { Text } from '../Text';
import { HEALTH_LABEL, healthTone, toneColors, type UiTone } from '../tones';

/* --------------------------------------------------------------- StatusLabel */

export type StatusLabelProps = {
  tone: UiTone;
  label: string;
  /** Ícone no lugar do ponto ("check" em "Encerrada", "star" em "Preferencial"). */
  icon?: IconName;
  /** Texto secundário com o ponto colorido (legendas). */
  muted?: boolean;
  /**
   * Linhas do rótulo antes de cortar. Padrão 1; com mais, o ponto fica na
   * altura da primeira linha (rótulos longos em colunas estreitas).
   */
  lines?: number;
  style?: StyleProp<ViewStyle>;
};

const Inline = styled.View<{ $wrap: boolean }>`
  flex-direction: row;
  align-items: ${({ $wrap }) => ($wrap ? 'flex-start' : 'center')};
  gap: 6px;
`;

/** Centraliza o marcador na primeira linha do `caption`, que cresce com a letra. */
const FirstLine = styled.View<{ $fontScale: number }>`
  height: ${({ theme, $fontScale }) =>
    theme.typography.caption.lineHeight * $fontScale}px;
  justify-content: center;
`;

const Dot = styled.View<{ $color: string; $size: number }>`
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: ${({ $size }) => $size / 2}px;
  background-color: ${({ $color }) => $color};
`;

const StatusIcon = styled.View`
  margin: 0px -2px;
`;

const Label = styled(Text)<{ $wrap: boolean }>`
  ${({ $wrap }) => ($wrap ? 'flex-shrink: 1;' : '')}
`;

/**
 * Status com ponto + rótulo (".st"): "● Bom na P1", "● Tarde". Nunca só cor:
 * o rótulo sempre acompanha o ponto.
 */
export function StatusLabel({
  tone,
  label,
  icon,
  muted = false,
  lines = 1,
  style,
}: StatusLabelProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const ink = toneColors(theme, tone).ink;
  const marker = icon ? (
    <StatusIcon>
      <Icon name={icon} size={theme.sizes.icon.xs} color={ink} />
    </StatusIcon>
  ) : (
    <Dot $color={ink} $size={7} />
  );
  const wrap = lines > 1;
  return (
    <Inline $wrap={wrap} style={style}>
      {wrap ? (
        <FirstLine $fontScale={fontScale || 1}>{marker}</FirstLine>
      ) : (
        marker
      )}
      <Label
        $wrap={wrap}
        variant="caption"
        weight={muted ? 'regular' : 'medium'}
        color={muted ? theme.colors.inkMuted : ink}
        numberOfLines={lines}
      >
        {label}
      </Label>
    </Inline>
  );
}

/* ----------------------------------------------------------------------- Tag */

export type TagProps = {
  label: string;
  /** Padrão `neutral`. */
  tone?: UiTone;
  icon?: IconName;
  /** Ponto antes do rótulo. */
  dot?: boolean;
  /** Só o contorno tracejado, sem fundo nem tom: o que ainda falta. */
  dashed?: boolean;
  style?: StyleProp<ViewStyle>;
};

const TagBox = styled.View<{
  $bg: string;
  $line: string | null;
  $dashed: boolean;
}>`
  flex-direction: row;
  align-items: center;
  align-self: flex-start;
  gap: 6px;
  min-height: ${({ theme }) => theme.sizes.tag}px;
  padding: 0px 8px;
  border-radius: ${({ theme }) => theme.radii.sm}px;
  border-top-right-radius: 0px;
  background-color: ${({ $bg }) => $bg};
  border-style: ${({ $dashed }) => ($dashed ? 'dashed' : 'solid')};
  ${({ theme, $line }) =>
    $line
      ? `border-width: ${theme.borders.hairline}px; border-color: ${$line};`
      : ''}
`;

/**
 * Etiqueta pastel pequena (".tag"): "Hoje", "Sem meta", "Trava de 140
 * créditos" (warn + lock). 24dp, canto cortado.
 */
export function Tag({
  label,
  tone = 'neutral',
  icon,
  dot = false,
  dashed = false,
  style,
}: TagProps) {
  const theme = useTheme();
  const { fieldBorder, ink } = theme.colors;
  const t = dashed
    ? { ink, bg: 'transparent', line: fieldBorder }
    : toneColors(theme, tone);
  return (
    <TagBox
      $bg={t.bg}
      $line={dashed || theme.name === 'dark' ? t.line : null}
      $dashed={dashed}
      style={style}
    >
      {icon ? (
        <Icon name={icon} size={theme.sizes.icon.sm} color={t.ink} />
      ) : null}
      {dot && !icon ? <Dot $color={t.ink} $size={6} /> : null}
      <Text variant="caption" color={t.ink}>
        {label}
      </Text>
    </TagBox>
  );
}

/* ---------------------------------------------------------------- CountBadge */

export type CountBadgeProps = {
  /** Quantas; com zero, nada aparece. */
  count: number;
  /** "2 mensagens novas". Sem ele, a linha em volta já diz a contagem. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const CountBox = styled.View`
  min-width: 20px;
  min-height: 20px;
  padding: 0px 6px;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background-color: ${({ theme }) => theme.colors.fill};
`;

/** Contador de novidades: o que o aluno ainda não viu ("2", "99+"). */
export function CountBadge({
  count,
  accessibilityLabel,
  style,
}: CountBadgeProps) {
  const theme = useTheme();
  if (count <= 0) return null;
  return (
    <CountBox
      style={style}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
    >
      <Text
        variant="caption"
        weight="semibold"
        color={theme.colors.onFill}
        tabular
      >
        {count > 99 ? '99+' : count}
      </Text>
    </CountBox>
  );
}

/* ----------------------------------------------------------------- GradeCell */

export { formatGrade };

export type GradeCellProps = {
  /** Nota de 0 a 10; `null`/`undefined` mostra "–". */
  value: number | null | undefined;
  /**
   * Tom explícito. Padrão: saúde da nota (≥7 bom, ≥5 atenção, abaixo
   * crítico). `info` é o da nota que falta e só ajuda.
   */
  tone?: 'good' | 'warn' | 'bad' | 'neutral' | 'info';
  /** `lg` para destaque (48×32, 15px). */
  size?: 'md' | 'lg';
  /**
   * Nota que ainda falta, no lugar onde vai entrar (a PF necessária): sem
   * fundo, com borda tracejada no tom.
   */
  target?: boolean;
  /** Rótulo acessível. Padrão "Nota 8,5, Bom" ou "sem nota". */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const GradeBox = styled.View<{
  $w: number;
  $h: number;
  $bg: string;
  $line: string | null;
  $dash: string | null;
}>`
  min-width: ${({ $w }) => $w}px;
  min-height: ${({ $h }) => $h}px;
  padding: 0px 6px;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.radii.sm}px;
  border-top-right-radius: 0px;
  background-color: ${({ $bg }) => $bg};
  ${({ theme, $line, $dash }) =>
    $dash
      ? `border-width: 1.5px; border-style: dashed; border-color: ${$dash};`
      : $line
        ? `border-width: ${theme.borders.hairline}px; border-color: ${$line};`
        : ''}
`;

/**
 * Célula de nota tingida (".gp"): fundo pastel da saúde e algarismos
 * tabulares. Acompanhe com um `StatusLabel` na linha, pois a cor sozinha não
 * basta.
 */
export function GradeCell({
  value,
  tone,
  size = 'md',
  target = false,
  accessibilityLabel,
  style,
}: GradeCellProps) {
  const theme = useTheme();
  const box =
    size === 'lg' ? theme.sizes.gradeCellLarge : theme.sizes.gradeCell;
  const empty = value == null || Number.isNaN(value);
  const health = empty ? null : (tone ?? healthTone(numberToColor(value, 10)));
  const t = health ? toneColors(theme, health) : null;
  const text = empty ? '–' : formatGrade(value);
  const dashed = target && t !== null;
  let label = 'sem nota';
  if (health) {
    if (dashed) label = `Nota necessária ${text}`;
    else if (health === 'info') label = `Nota ${text}`;
    else label = `Nota ${text}, ${HEALTH_LABEL[health]}`;
  }
  return (
    <GradeBox
      $w={box.width}
      $h={box.height}
      $bg={t && !dashed ? t.bg : 'transparent'}
      $line={t && !dashed && theme.name === 'dark' ? t.line : null}
      $dash={dashed ? t.ink : null}
      style={style}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Text
        variant={size === 'lg' ? 'body' : 'callout'}
        weight={empty ? 'regular' : 'semibold'}
        color={t ? t.ink : theme.colors.inkMuted}
        tabular
        numberOfLines={1}
      >
        {text}
      </Text>
    </GradeBox>
  );
}

/* --------------------------------------------------------------- ProgressBar */

export type ProgressBarProps = {
  /** Progresso de 0 a 1. */
  value: number;
  tone?: 'accent' | 'good' | 'warn' | 'bad';
  /** 4dp (dentro de células de vagas) em vez de 6dp. */
  thin?: boolean;
  /** Obrigatório para leitores de tela ("Obrigatórias", "Ocupadas: 40 de 45"). */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

const Track = styled.View<{ $h: number }>`
  height: ${({ $h }) => $h}px;
  border-radius: ${({ $h }) => $h / 2}px;
  background-color: ${({ theme }) => theme.colors.surfaceStrong};
  overflow: hidden;
`;

const Fill = styled.View<{ $h: number; $pct: number; $color: string }>`
  width: ${({ $pct }) => $pct * 100}%;
  height: 100%;
  border-radius: ${({ $h }) => $h / 2}px;
  background-color: ${({ $color }) => $color};
`;

/** Barra de progresso (".bar"): trilho `surfaceStrong` e preenchimento do tom. */
export function ProgressBar({
  value,
  tone = 'accent',
  thin = false,
  accessibilityLabel,
  style,
}: ProgressBarProps) {
  const theme = useTheme();
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const fill = tone === 'accent' ? theme.colors.accent : theme.status[tone].ink;
  const h = thin ? theme.sizes.progressBarThin : theme.sizes.progressBar;
  return (
    <Track
      $h={h}
      style={style}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
    >
      <Fill $h={h} $pct={pct} $color={fill} />
    </Track>
  );
}
