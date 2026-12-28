import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  Easing,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import {
  zoomCamera,
  type Camera,
  type Insets,
} from '@root/modules/campus-map/domain/geometry';
import type { Bounds } from '@root/modules/campus-map/domain/types';
import {
  aim,
  between,
  covers,
  land,
  openView,
  sameCamera,
  settle,
  travel,
  type MapRequest,
} from './mapMotion';

/** Do campus até a sala: o bastante para o olho acompanhar. */
export const FLIGHT_MS = 460;
/** Os botões de zoom. */
const STEP_MS = 200;
/** O desenho de chegada é feito na partida: o voo espera esse quadro. */
const TAKEOFF_MS = 40;
/** Quanto o mapa ainda corre depois de solto, no máximo, em dp. */
const GLIDE_REACH = 110;
const GLIDE_MS = 340;
const GLIDE_SPEED = 260;

type Options = {
  request: MapRequest;
  width: number;
  height: number;
  insets: Insets;
  /** A largura do recorte no zoom mais perto e no mais longe, em metros. */
  minWidth: number;
  maxWidth: number;
  /** Até onde o centro da tela vai: o campus não some. */
  centreWithin: Bounds;
  /** Até onde há desenho: a tela não passa disso, se couber. */
  extent?: Bounds;
  /** Sem animação, para quem pede menos movimento. */
  still: boolean;
};

const EVERYWHERE: Bounds = [-Infinity, -Infinity, Infinity, Infinity];

/**
 * A posição num eixo: o meio da tela fica entre `from` e `to`, e as beiras,
 * entre `low` e `high`.
 */
function keep(
  value: number,
  size: number,
  from: number,
  to: number,
  low: number,
  high: number,
): number {
  'worklet';
  const least = Math.max(from - size / 2, low);
  const most = Math.min(to - size / 2, high - size);
  return least > most
    ? (least + most) / 2
    : Math.max(least, Math.min(most, value));
}

/** A câmera ao vivo: muda a cada quadro, na thread de UI. */
export type LiveCamera = { get: () => Camera };

/**
 * A câmera do mapa: os gestos movem o desenho pronto na thread de UI, e o
 * React só sabe onde ela parou. A tela pede um enquadramento, e a câmera voa
 * até lá.
 */
export function useMapCamera({
  request,
  width,
  height,
  insets,
  minWidth,
  maxWidth,
  centreWithin,
  extent = EVERYWHERE,
  still,
}: Options) {
  const [stored, setView] = useState(() => openView(request));
  let view = stored;
  if (
    request.focusKey !== stored.request.focusKey ||
    request.sceneKey !== stored.request.sceneKey ||
    !sameCamera(request.frame, stored.request.frame)
  ) {
    view = aim(stored, request, { width, height }, insets);
    setView(view);
  }
  const { settled, flight: epoch, quick, rasters } = view;
  const drawn = rasters[rasters.length - 1].camera;

  /** Onde a câmera está, sem contar o voo. */
  const rest = useSharedValue(settled);
  const origin = useSharedValue(settled);
  /** 0, na partida; 1, parada (ou na mão de quem arrasta). */
  const flight = useSharedValue(1);
  const live = useDerivedValue(() =>
    between(origin.get(), rest.get(), flight.get()),
  );
  const currentEpoch = useSharedValue(epoch);
  const latestEpoch = useRef(epoch);
  const raster = useSharedValue(drawn);
  const redrawing = useSharedValue(false);
  const panning = useSharedValue(false);
  const pinching = useSharedValue(false);
  const focal = useSharedValue({ x: 0, y: 0 });
  const panDown = useSharedValue<{ x: number; y: number } | null>(null);
  const panTranslation = useSharedValue({ x: 0, y: 0, pointers: 0 });

  const fly = useCallback(
    (to: Camera, number: number, duration: number) => {
      'worklet';
      const from = live.get();
      currentEpoch.set(number);
      // o gesto que estava no meio perde a vez
      panning.set(false);
      pinching.set(false);
      redrawing.set(false);
      cancelAnimation(flight);
      origin.set(from);
      rest.set(to);
      if (!duration) {
        flight.set(1);
        return;
      }
      flight.set(0);
      flight.set(
        withDelay(
          TAKEOFF_MS,
          withTiming(1, {
            duration,
            easing: Easing.bezier(0.3, 0, 0.1, 1),
          }),
        ),
      );
    },
    [currentEpoch, flight, live, origin, panning, pinching, redrawing, rest],
  );
  useLayoutEffect(() => {
    if (latestEpoch.current === epoch) return;
    latestEpoch.current = epoch;
    scheduleOnUI(fly, settled, epoch, still ? 0 : quick ? STEP_MS : FLIGHT_MS);
  }, [epoch, fly, quick, settled, still]);
  useLayoutEffect(() => {
    raster.set(drawn);
    redrawing.set(false);
  }, [drawn, raster, redrawing]);
  // o desenho de onde a câmera saiu fica até ela chegar
  const crowded = rasters.length > 1;
  useEffect(() => {
    if (!crowded) return;
    const timer = setTimeout(() => setView(land), TAKEOFF_MS + FLIGHT_MS + 60);
    return () => clearTimeout(timer);
  }, [crowded, epoch]);

  const commit = useCallback(
    (next: Camera, number: number) => {
      if (latestEpoch.current === number)
        setView(current => settle(current, next, width));
    },
    [width],
  );

  /** Segura a câmera no meio do voo, onde o dedo a pegou. */
  const grab = () => {
    'worklet';
    if (flight.get() >= 1) return;
    const now = live.get();
    cancelAnimation(flight);
    rest.set(now);
    flight.set(1);
  };
  /** A câmera dentro dos limites de posição. */
  const held = (next: Camera): Camera => {
    'worklet';
    const [left, top, right, bottom] = centreWithin;
    return {
      ...next,
      x: keep(next.x, next.width, left, right, extent[0], extent[2]),
      y: keep(next.y, next.height, top, bottom, extent[1], extent[3]),
    };
  };
  /** No meio do gesto, só refaz o desenho que acabou ou ficou muito borrado. */
  const refresh = (now: Camera) => {
    'worklet';
    if (redrawing.get()) return;
    const base = raster.get();
    const scale = base.width / now.width;
    if (scale < 2.2 && scale > 0.45 && covers(base, now, width)) return;
    redrawing.set(true);
    scheduleOnRN(commit, now, currentEpoch.get());
  };
  const movePan = (dx: number, dy: number) => {
    'worklet';
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) return;
    const current = rest.get();
    const unit = current.width / width;
    const next = held({
      ...current,
      x: current.x - dx * unit,
      y: current.y - dy * unit,
    });
    rest.set(next);
    refresh(next);
  };
  /** Solto em movimento, o mapa ainda corre um pouco. */
  const release = (velocityX = 0, velocityY = 0) => {
    'worklet';
    const now = rest.get();
    const speed = Math.hypot(velocityX, velocityY);
    if (still || !(speed > GLIDE_SPEED)) {
      scheduleOnRN(commit, now, currentEpoch.get());
      return;
    }
    const reach = Math.min(GLIDE_REACH, speed * 0.1) * (now.width / width);
    const to = held({
      ...now,
      x: now.x - (velocityX / speed) * reach,
      y: now.y - (velocityY / speed) * reach,
    });
    origin.set(now);
    rest.set(to);
    flight.set(0);
    flight.set(
      withTiming(
        1,
        { duration: GLIDE_MS, easing: Easing.out(Easing.cubic) },
        finished => {
          'worklet';
          if (finished) scheduleOnRN(commit, to, currentEpoch.get());
        },
      ),
    );
  };

  const pan = Gesture.Pan()
    .minDistance(6)
    .onBegin(event => {
      'worklet';
      panDown.set({ x: event.absoluteX, y: event.absoluteY });
    })
    // Os callbacks dos gestos rodam depois do render, na thread de UI.
    // oxlint-disable-next-line react/refs
    .onStart(event => {
      'worklet';
      grab();
      panning.set(true);
      panTranslation.set({
        x: event.translationX,
        y: event.translationY,
        pointers: event.numberOfPointers,
      });
      if (event.numberOfPointers !== 1 || pinching.get()) return;
      // o Android zera a translação na ativação: o caminho já andado sai da
      // posição do toque, e varia quando o desenho segura a entrada
      const down = panDown.get();
      movePan(
        down ? event.absoluteX - down.x : event.translationX,
        down ? event.absoluteY - down.y : event.translationY,
      );
    })
    // oxlint-disable-next-line react/refs
    .onUpdate(event => {
      'worklet';
      if (!panning.get()) return;
      const previous = panTranslation.get();
      panTranslation.set({
        x: event.translationX,
        y: event.translationY,
        pointers: event.numberOfPointers,
      });
      // o cursor anda também durante a pinça: a translação nativa compensa a
      // troca de dedos, e o que fica continua de onde estava
      if (event.numberOfPointers === 1 && !pinching.get())
        movePan(
          event.translationX - previous.x,
          event.translationY - previous.y,
        );
    })
    // oxlint-disable-next-line react/refs
    .onFinalize((event, success) => {
      'worklet';
      if (!panning.get()) return;
      const previous = panTranslation.get();
      // o fim pode trazer um último movimento, sem um `onUpdate` antes
      if (success && !pinching.get() && previous.pointers === 1)
        movePan(
          event.translationX - previous.x,
          event.translationY - previous.y,
        );
      panning.set(false);
      panDown.set(null);
      if (pinching.get()) return;
      if (success && previous.pointers === 1)
        release(event.velocityX, event.velocityY);
      else release();
    });

  const pinch = Gesture.Pinch()
    .onStart(event => {
      'worklet';
      grab();
      pinching.set(true);
      focal.set({ x: event.focalX, y: event.focalY });
    })
    // oxlint-disable-next-line react/refs
    .onChange(event => {
      'worklet';
      if (
        !pinching.get() ||
        !Number.isFinite(event.scaleChange) ||
        event.scaleChange <= 0
      )
        return;
      const current = rest.get();
      const previous = focal.get();
      const nextWidth = Math.max(
        minWidth,
        Math.min(maxWidth, current.width / event.scaleChange),
      );
      const nextHeight = (nextWidth * current.height) / current.width;
      const x =
        current.x +
        (previous.x * current.width - event.focalX * nextWidth) / width;
      const y =
        current.y +
        (previous.y * current.height - event.focalY * nextHeight) / height;
      focal.set({ x: event.focalX, y: event.focalY });
      const next = held({ x, y, width: nextWidth, height: nextHeight });
      rest.set(next);
      refresh(next);
    })
    // oxlint-disable-next-line react/refs
    .onFinalize(() => {
      'worklet';
      if (!pinching.get()) return;
      pinching.set(false);
      if (!panning.get()) release();
    });

  /** Os botões de zoom: em volta do meio da parte livre da tela. */
  const zoomBy = (factor: number) => {
    const centre = [
      (insets.left + (width - insets.left - insets.right) / 2) / width,
      (insets.top + (height - insets.top - insets.bottom) / 2) / height,
    ] as const;
    setView(current => ({
      ...travel(
        current,
        held(zoomCamera(current.settled, factor, minWidth, maxWidth, centre)),
        width,
      ),
      moved: true,
      quick: true,
    }));
  };
  /** Volta ao enquadramento da escolha. */
  const recentre = () =>
    setView(current => ({
      ...travel(current, current.request.frame, width),
      moved: false,
    }));

  return {
    view,
    live: live as LiveCamera,
    gesture: Gesture.Simultaneous(pan, pinch),
    zoomBy,
    recentre,
  };
}
