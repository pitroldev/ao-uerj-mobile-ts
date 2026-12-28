import React, { memo, useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import styled, { useTheme } from 'styled-components/native';

import { Icon, Tag, Text, useReducedMotion } from '@components/ui';
import type { CourseSoFar } from '@root/modules/graduation/application/courseSoFar';
import type { GraduationPlanView } from '@root/modules/graduation/presentation/useGraduationPlan';

import {
  axisLabels,
  columnX,
  deadlineLabel,
  drawingFrame,
  LABEL,
  nearestStop,
  nowLabel,
  nowLeader,
  SLACK_HEIGHT,
  stackTop,
  type DrawingFrame,
  type DrawingLabel,
} from './drawingFrame';
import { plural, slackTag } from './planText';

/** Os textos do SVG acompanham a fonte do sistema até aqui. */
const MAX_SCALE = 1.4;
const CORNER = 3;
const STOP = 4.5;
const STEM = 2;
/** O alvo de toque do capelo. */
const TOUCH = 48;

const Head = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm}px;
  margin-bottom: ${({ theme }) => theme.spacing.md}px;
`;

const Area = styled.View<{ $height: number }>`
  height: ${({ $height }) => $height}px;
`;

const Disc = styled.View<{ $size: number }>`
  align-items: center;
  justify-content: center;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: ${({ $size }) => $size / 2}px;
  background-color: ${({ theme }) => theme.colors.fill};
`;

type PlanOption = GraduationPlanView['loadOptions'][number];

type Props = {
  /** O que o aluno já fez, para as colunas passadas e a de agora. */
  soFar: CourseSoFar;
  /** As formaturas que o capelo alcança, da mais cedo para a mais tarde. */
  options: readonly PlanOption[];
  /** A carga da formatura escolhida. */
  load: number;
  current: string | null;
  /** Períodos até o prazo da Síntese; `null` sem ela. */
  remaining: number | null;
  /** `false`: não deu para guardar a escolha. */
  onChoose: (option: PlanOption) => Promise<boolean>;
};

/**
 * O curso inteiro em um desenho: cada quadrado é uma disciplina, em colunas
 * por período. O capelo marca a formatura; arrastá-lo (ou tocar numa coluna)
 * divide de novo as que faltam.
 */
export function PlanDrawing({
  soFar,
  options,
  load,
  current,
  remaining,
  onChoose,
}: Props) {
  const theme = useTheme();
  const still = useReducedMotion();
  const { width: screen, fontScale } = useWindowDimensions();
  const scale = Math.min(Math.max(fontScale || 1, 1), MAX_SCALE);
  const [width, setWidth] = useState(screen - 2 * theme.layout.gutter);
  // a formatura debaixo do dedo, até o plano escolhido acompanhar
  const [held, setHeld] = useState<{ load: number; over: number } | null>(null);
  if (held && held.over !== load) setHeld(null);
  const shown = Math.max(
    0,
    options.findIndex(item => item.load === (held?.load ?? load)),
  );
  const option = options[shown];
  const { plan } = option;

  const plans = options.map(item =>
    item.plan.periods.map(period => period.subjects.length),
  );
  const input = { ...soFar, plans, deadline: remaining, width, scale };
  const frame = drawingFrame(input);
  const stops = plans.map(periods => columnX(frame, periods.length));

  const choose = (index: number) => {
    const next = options[index];
    if (!next) return;
    setHeld({ load: next.load, over: load });
    if (next.load === load) return;
    void onChoose(next).then(saved => {
      // o capelo volta para a formatura do plano
      if (!saved) setHeld(null);
    });
  };
  const preview = (index: number) =>
    setHeld({ load: options[index].load, over: load });

  // sem o período em curso não há data; sem nenhum período, nem quantos
  let title = '–';
  if (option.periods) {
    title =
      (current && option.last) ?? plural(option.periods, 'período', 'períodos');
  }
  const tag =
    option.slack === null || !option.periods ? null : slackTag(option.slack);
  const last = plan.periods[plan.periods.length - 1];
  const stem = stops[shown];
  const places = [...plan.periodOf]
    .map(([key, index]) => ({
      key,
      column: index + 1,
      row: plan.periods[index].subjects.findIndex(item => item.key === key),
    }))
    // na mesma ordem em qualquer divisão: só a posição de cada um muda
    .sort((a, b) => (a.key < b.key ? -1 : 1));

  return (
    <View>
      <Head>
        <View accessible accessibilityLabel={`Formatura em ${title}`}>
          <Text variant="meta" tone="muted">
            Formatura em
          </Text>
          <Text variant="display" tabular>
            {title}
          </Text>
        </View>
        {tag ? <Tag {...tag} /> : null}
      </Head>
      <Area
        $height={frame.height}
        testID="plan-drawing"
        onLayout={event => {
          const { width: measured } = event.nativeEvent.layout;
          if (measured) setWidth(Math.round(measured));
        }}
      >
        <Slack
          from={stem + frame.pitch / 2}
          to={frame.deadline?.x ?? 0}
          floor={frame.floor}
          still={still}
        />
        <Backdrop frame={frame} soFar={soFar} stops={stops} current={current} />
        <Words frame={frame} input={input} stem={stem} />
        {places.map(({ key, column, row }) => (
          <Square
            key={key}
            x={columnX(frame, column) - frame.box.width / 2}
            y={stackTop(frame, row + 1)}
            width={frame.box.width}
            height={frame.box.height}
            late={remaining !== null && column > remaining}
            still={still}
          />
        ))}
        <Pressable
          testID="plan-columns"
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={({ nativeEvent }: GestureResponderEvent) => {
            // as colunas passadas e a de agora não escolhem nada
            if (nativeEvent.locationX >= columnX(frame, 0) + frame.pitch / 2)
              choose(nearestStop(stops, nativeEvent.locationX));
          }}
        />
        <Cap
          stops={stops}
          shown={shown}
          size={frame.cap}
          reach={stackTop(frame, last?.subjects.length ?? 0)}
          still={still}
          value={[
            title,
            `até ${plural(option.load, 'disciplina', 'disciplinas')} por período`,
            tag?.label,
          ]
            .filter(Boolean)
            .join(', ')}
          onPreview={preview}
          onChoose={choose}
        />
      </Area>
    </View>
  );
}

/** Quem não quer animação vê tudo chegar na hora. */
const move = (still: boolean) => {
  'worklet';
  return {
    duration: still ? 0 : 250,
    easing: Easing.bezier(0.2, 0.8, 0.2, 1),
  };
};

type CapProps = {
  stops: readonly number[];
  shown: number;
  size: number;
  /** Até onde a haste desce: o alto da última coluna. */
  reach: number;
  still: boolean;
  value: string;
  onPreview: (index: number) => void;
  onChoose: (index: number) => void;
};

/** O capelo: acompanha o dedo e, solto, para na formatura mais perto. */
function Cap({
  stops,
  shown,
  size,
  reach,
  still,
  value,
  onPreview,
  onChoose,
}: CapProps) {
  const theme = useTheme();
  const target = stops[shown];
  const x = useSharedValue(target);
  const from = useSharedValue(target);
  const under = useSharedValue(shown);
  const dragging = useSharedValue(false);

  useEffect(() => {
    // na mão de quem arrasta, a posição é a do dedo
    if (dragging.get()) return;
    under.set(shown);
    x.set(withTiming(target, move(still)));
  }, [dragging, shown, still, target, under, x]);

  const choices = stops.length > 1;
  const pan = Gesture.Pan()
    .enabled(choices)
    .activeOffsetX([-4, 4])
    // na vertical, quem anda é a página
    .failOffsetY([-14, 14])
    .onStart(() => {
      'worklet';
      dragging.set(true);
      from.set(x.get());
    })
    .onUpdate(event => {
      'worklet';
      if (!dragging.get()) return;
      const at = Math.min(
        Math.max(from.get() + event.translationX, stops[0]),
        stops[stops.length - 1],
      );
      x.set(at);
      const nearest = nearestStop(stops, at);
      if (nearest === under.get()) return;
      under.set(nearest);
      scheduleOnRN(onPreview, nearest);
    })
    .onFinalize(() => {
      'worklet';
      if (!dragging.get()) return;
      dragging.set(false);
      x.set(withTiming(stops[under.get()], move(still)));
      scheduleOnRN(onChoose, under.get());
    });

  const place = useAnimatedStyle<ViewStyle>(() => ({
    transform: [{ translateX: x.get() - TOUCH / 2 }],
  }));
  const line = useAnimatedStyle<ViewStyle>(() => ({
    height: withTiming(Math.max(0, reach - 3 - size), move(still)),
    transform: [{ translateX: x.get() - STEM / 2 }],
  }));

  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.stem,
          { top: size, backgroundColor: theme.colors.fill },
          line,
        ]}
      />
      <GestureDetector gesture={pan}>
        <Animated.View
          testID="plan-cap"
          accessible
          accessibilityRole={choices ? 'adjustable' : 'image'}
          accessibilityLabel="Quando se formar"
          accessibilityValue={{ text: value }}
          accessibilityActions={choices ? ACTIONS : undefined}
          onAccessibilityAction={({ nativeEvent }: AccessibilityActionEvent) =>
            onChoose(shown + (nativeEvent.actionName === 'increment' ? 1 : -1))
          }
          style={[styles.cap, place]}
        >
          <Disc $size={size}>
            <Icon
              name="school"
              size={Math.round(size * 0.62)}
              color={theme.colors.onFill}
            />
          </Disc>
        </Animated.View>
      </GestureDetector>
    </>
  );
}

const ACTIONS = [
  { name: 'increment', label: 'Mais tarde' },
  { name: 'decrement', label: 'Mais cedo' },
];

/** Uma disciplina que falta: desliza para a coluna nova. */
const Square = memo(function Square({
  x,
  y,
  width,
  height,
  late,
  still,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Depois do prazo. */
  late: boolean;
  still: boolean;
}) {
  const theme = useTheme();
  const { bad } = theme.status;
  const place = useAnimatedStyle<ViewStyle>(() => ({
    transform: [
      { translateX: withTiming(x, move(still)) },
      { translateY: withTiming(y, move(still)) },
    ],
  }));
  return (
    <Animated.View
      testID="plan-subject"
      pointerEvents="none"
      style={[
        styles.square,
        {
          width,
          height,
          borderWidth: height < 6 ? 1 : 1.5,
          borderColor: late ? bad.ink : theme.colors.accent,
          backgroundColor: late ? bad.bg : theme.colors.accentSoft,
        },
        place,
      ]}
    />
  );
});

/** O chão verde: os períodos que sobram até o prazo. */
function Slack({
  from,
  to,
  floor,
  still,
}: {
  from: number;
  to: number;
  floor: number;
  still: boolean;
}) {
  const theme = useTheme();
  const place = useAnimatedStyle<ViewStyle>(() => ({
    left: withTiming(from, move(still)),
    width: withTiming(Math.max(0, to - from), move(still)),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.slack,
        {
          top: floor - SLACK_HEIGHT,
          backgroundColor: theme.status.good.bg,
        },
        place,
      ]}
    />
  );
}

/** Um quadrado com o canto superior direito reto, a assinatura do app. */
function squarePath(x: number, y: number, width: number, height: number) {
  const r = Math.min(CORNER, height / 3);
  return `M${x + r} ${y}H${x + width}V${y + height - r}a${r} ${r} 0 0 1 ${-r} ${r}H${
    x + r
  }a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}

function stackPath(frame: DrawingFrame, column: number, squares: number) {
  const x = columnX(frame, column) - frame.box.width / 2;
  return Array.from({ length: squares }, (_, row) =>
    squarePath(x, stackTop(frame, row + 1), frame.box.width, frame.box.height),
  ).join('');
}

/** O que não muda ao arrastar: o que já passou, o chão, as datas e as paradas. */
const Backdrop = memo(function Backdrop({
  frame,
  soFar,
  stops,
  current,
}: {
  frame: DrawingFrame;
  soFar: CourseSoFar;
  stops: readonly number[];
  current: string | null;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const { deadline, floor, width } = frame;
  const { semesters, years } = axisLabels(frame, current);
  const past = soFar.past
    .slice(frame.hidden)
    .map((squares, index) => stackPath(frame, frame.first + index, squares))
    .join('');
  const middle = frame.cap / 2;
  const cuts = [
    frame.hidden ? frame.left / 2 : null,
    deadline?.cut ?? null,
  ].filter((x): x is number => x !== null);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={frame.height}>
        <Path d={past} fill={theme.status.neutral.line} />
        <Path d={stackPath(frame, 0, soFar.now)} fill={c.fill} />
        <Line
          x1={0}
          x2={deadline && !deadline.inside ? deadline.x : width}
          y1={floor + 0.5}
          y2={floor + 0.5}
          stroke={c.fieldBorder}
          strokeWidth={1}
        />
        {deadline ? (
          <Line
            x1={deadline.x}
            x2={deadline.x}
            y1={deadline.top}
            y2={floor}
            stroke={c.inkMuted}
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        ) : null}
        {cuts.map(x => (
          <React.Fragment key={x}>
            <Path
              d={`M${x - 5} ${floor + 6}L${x + 1} ${floor - 18}H${x + 5}L${x - 1} ${floor + 6}z`}
              fill={c.background}
            />
            <Path
              d={`M${x - 5} ${floor + 6}L${x + 1} ${floor - 18}M${x - 1} ${floor + 6}L${x + 5} ${floor - 18}`}
              stroke={c.fieldBorder}
              strokeWidth={1}
              fill="none"
            />
          </React.Fragment>
        ))}
        {stops.length > 1 ? (
          <Line
            x1={stops[0]}
            x2={stops[stops.length - 1]}
            y1={middle}
            y2={middle}
            stroke={c.fieldBorder}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="0 5"
          />
        ) : null}
        {stops.map(x => (
          <Circle
            key={x}
            cx={x}
            cy={middle}
            r={STOP}
            fill={c.background}
            stroke={c.fieldBorder}
            strokeWidth={2}
          />
        ))}
        {semesters.map(label => (
          <Word
            key={label.x}
            label={label}
            size={LABEL * frame.scale}
            font={theme.fonts.regular}
            color={c.inkMuted}
          />
        ))}
        {years.map(label => (
          <Word
            key={label.x}
            label={label}
            size={LABEL * frame.scale}
            font={theme.fonts.medium}
            color={c.ink}
          />
        ))}
      </Svg>
    </View>
  );
});

/** "agora" e "prazo", menos o que a haste do capelo cobriria. */
function Words({
  frame,
  input,
  stem,
}: {
  frame: DrawingFrame;
  input: Parameters<typeof nowLabel>[1];
  stem: number;
}) {
  const theme = useTheme();
  const free = (label: DrawingLabel, from: number, to: number) =>
    label.to + 3 <= from || label.from - 3 >= to;
  const deadline = deadlineLabel(frame);
  const showsDeadline = deadline !== null && free(deadline, stem, stem);
  const now = nowLabel(frame, input);
  const showsNow =
    free(now, stem, stem) &&
    !(
      showsDeadline &&
      frame.deadline?.inside &&
      !free(now, deadline.from, deadline.to)
    );
  const leader = showsNow ? nowLeader(frame, input.now, now) : null;
  const size = LABEL * frame.scale;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={frame.width} height={frame.height}>
        {leader ? (
          <Line
            x1={leader.x}
            x2={leader.x}
            y1={leader.from}
            y2={leader.to}
            stroke={theme.colors.accent}
            strokeWidth={1}
          />
        ) : null}
        {showsNow ? (
          <Word
            label={now}
            size={size}
            font={theme.fonts.semibold}
            color={theme.colors.accent}
          />
        ) : null}
        {showsDeadline ? (
          <Word
            label={deadline}
            size={size}
            font={theme.fonts.medium}
            color={theme.colors.inkMuted}
          />
        ) : null}
      </Svg>
    </View>
  );
}

function Word({
  label,
  size,
  font,
  color,
}: {
  label: DrawingLabel;
  size: number;
  font: string;
  color: string;
}) {
  return (
    <SvgText
      x={label.x}
      y={label.y}
      fontSize={size}
      fontFamily={font}
      fill={color}
      textAnchor={label.anchor}
    >
      {label.text}
    </SvgText>
  );
}

const styles = StyleSheet.create({
  square: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: CORNER,
    borderTopRightRadius: 0,
  },
  slack: {
    position: 'absolute',
    height: SLACK_HEIGHT,
    borderTopRightRadius: 6,
  },
  stem: { position: 'absolute', left: 0, width: STEM },
  cap: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
  },
});
