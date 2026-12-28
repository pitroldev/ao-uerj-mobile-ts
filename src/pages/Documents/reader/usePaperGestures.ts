import { useLayoutEffect, useState } from 'react';
import type { ViewStyle } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  held,
  pageInView,
  reach,
  READING_SCALE,
  zoomed,
  type PageFrame,
  type PaperView,
  type Stage,
} from './paper';

const ZOOM_MS = 220;

/**
 * O papel na mão do aluno: um dedo arrasta, dois aproximam e o toque duplo vai
 * e volta do tamanho de ler. Tudo na thread de UI; o React só sabe qual página
 * está na frente.
 */
export function usePaperGestures(
  stage: Stage,
  frames: readonly PageFrame[],
  still: boolean,
) {
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  /** O caminho do dedo que o papel já andou. */
  const walked = useSharedValue({ x: 0, y: 0 });
  const pinching = useSharedValue(false);
  const focal = useSharedValue({ x: 0, y: 0 });
  const [page, setPage] = useState(0);

  const view = (): PaperView => {
    'worklet';
    return { scale: scale.get(), x: x.get(), y: y.get() };
  };
  const place = (next: PaperView) => {
    'worklet';
    scale.set(next.scale);
    x.set(next.x);
    y.set(next.y);
  };
  const stop = () => {
    'worklet';
    cancelAnimation(scale);
    cancelAnimation(x);
    cancelAnimation(y);
  };

  // a tela girou: o papel volta para dentro da área
  useLayoutEffect(() => {
    const next = held({ scale: scale.get(), x: x.get(), y: y.get() }, stage);
    scale.set(next.scale);
    x.set(next.x);
    y.set(next.y);
  }, [scale, stage, x, y]);

  useAnimatedReaction(
    () => pageInView(view(), stage, frames),
    (now, before) => {
      if (now !== before) scheduleOnRN(setPage, now);
    },
  );

  const pan = Gesture.Pan()
    .minDistance(6)
    // o toque segura o papel que ainda corria
    .onBegin(() => {
      'worklet';
      stop();
    })
    .onStart(event => {
      'worklet';
      walked.set({ x: event.translationX, y: event.translationY });
    })
    .onUpdate(event => {
      'worklet';
      const before = walked.get();
      walked.set({ x: event.translationX, y: event.translationY });
      if (pinching.get() || event.numberOfPointers !== 1) return;
      const now = view();
      place(
        held(
          {
            scale: now.scale,
            x: now.x + event.translationX - before.x,
            y: now.y + event.translationY - before.y,
          },
          stage,
        ),
      );
    })
    .onFinalize((event, success) => {
      'worklet';
      if (!success || pinching.get() || still) return;
      const now = scale.get();
      x.set(
        withDecay({
          velocity: event.velocityX,
          clamp: [reach(stage.width * now, stage.width), 0],
        }),
      );
      y.set(
        withDecay({
          velocity: event.velocityY,
          clamp: [reach(stage.content * now, stage.height), 0],
        }),
      );
    });

  const pinch = Gesture.Pinch()
    .onStart(event => {
      'worklet';
      stop();
      pinching.set(true);
      focal.set({ x: event.focalX, y: event.focalY });
    })
    .onChange(event => {
      'worklet';
      if (!Number.isFinite(event.scaleChange) || event.scaleChange <= 0) return;
      const from = focal.get();
      focal.set({ x: event.focalX, y: event.focalY });
      const now = view();
      const next = zoomed(now, now.scale * event.scaleChange, from, stage);
      // os dois dedos também levam o papel com eles
      place(
        held(
          {
            scale: next.scale,
            x: next.x + event.focalX - from.x,
            y: next.y + event.focalY - from.y,
          },
          stage,
        ),
      );
    })
    .onFinalize(() => {
      'worklet';
      pinching.set(false);
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((event, success) => {
      'worklet';
      if (!success) return;
      stop();
      const now = view();
      const next = zoomed(
        now,
        now.scale > 1.05 ? 1 : READING_SCALE,
        { x: event.x, y: event.y },
        stage,
      );
      if (still) {
        place(next);
        return;
      }
      const timing = { duration: ZOOM_MS, easing: Easing.out(Easing.cubic) };
      scale.set(withTiming(next.scale, timing));
      x.set(withTiming(next.x, timing));
      y.set(withTiming(next.y, timing));
    });

  const style = useAnimatedStyle<ViewStyle>(() => ({
    transformOrigin: '0% 0%',
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { scale: scale.get() },
    ],
  }));

  return {
    gesture: Gesture.Simultaneous(pan, pinch, doubleTap),
    style,
    page,
  };
}
