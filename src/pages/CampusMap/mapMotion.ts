import {
  revealCamera,
  type Camera,
  type Insets,
} from '@root/modules/campus-map/domain/geometry';
import type { Point } from '@root/modules/campus-map/domain/types';

/**
 * Para onde a câmera vai e quais desenhos ficam na tela enquanto isso. São
 * contas puras: quem anima é o `useMapCamera`, e quem desenha, o `MapLayer`.
 */

/** A margem do desenho em volta da tela, em dp: um arraste curto não redesenha. */
export const MAP_BUFFER_DP = 120;

type Size = { width: number; height: number };

/**
 * O desenho parado num recorte do mundo. A GPU o move com a câmera, e ele só
 * é refeito quando a câmera para longe dali.
 */
export type Raster = {
  id: number;
  camera: Camera;
  /** O que está desenhado: o campus fechado ou um andar. */
  sceneKey: string;
  /**
   * Como entra: de uma vez; aos poucos, no lugar do anterior (outro andar); ou
   * só na segunda metade do voo, quando já cobre a tela.
   */
  entrance: 'instant' | 'swap' | 'arrive';
};

/** O que cabe na tela: os pontos e os limites do zoom, em metros por dp. */
export type MapFrame = {
  points: readonly Point[];
  closest?: number;
  farthest?: number;
  /** A folga em volta dos pontos, em dp. */
  padding?: number;
};

/** O que a tela quer mostrar. */
export type MapAim = MapFrame & {
  /** Muda a cada escolha: a câmera vai até ela. */
  key: string;
  /**
   * A escolha veio do próprio desenho: a câmera fica onde está, e só anda se
   * isto estiver escondido. Vazio, ela não sai do lugar.
   */
  reveal?: readonly Point[];
};

/** O mesmo pedido, já com a câmera de que a tela precisa. */
export type MapRequest = {
  focusKey: string;
  sceneKey: string;
  frame: Camera;
  reveal?: readonly Point[];
};

export type MapView = {
  request: MapRequest;
  /** Onde a câmera estava quando a escolha mudou. */
  before: Camera;
  /** Onde ela está parada, ou para onde está indo. */
  settled: Camera;
  /** O dedo já tirou o mapa do enquadramento. */
  moved: boolean;
  /** De baixo para cima; o último é o de agora. */
  rasters: readonly Raster[];
  /** Quantos voos já houve: um gesto de antes não desfaz o de agora. */
  flight: number;
  /** O voo curto dos botões de zoom. */
  quick: boolean;
};

export const sameCamera = (a: Camera, b: Camera): boolean => {
  const slack = Math.min(a.width, b.width) * 0.001;
  return (
    Math.abs(a.x - b.x) < slack &&
    Math.abs(a.y - b.y) < slack &&
    Math.abs(a.width - b.width) < slack &&
    Math.abs(a.height - b.height) < slack
  );
};

/** O desenho cobre a tela inteira nesta câmera, com `reserve` dp de folga? */
export function covers(
  raster: Camera,
  camera: Camera,
  width: number,
  reserve = 0,
): boolean {
  'worklet';
  const margin = (MAP_BUFFER_DP * raster.width) / width;
  const spare = (reserve * camera.width) / width;
  return (
    raster.x - margin <= camera.x - spare &&
    raster.y - margin <= camera.y - spare &&
    raster.x + raster.width + margin >= camera.x + camera.width + spare &&
    raster.y + raster.height + margin >= camera.y + camera.height + spare
  );
}

/**
 * A câmera no meio de um voo. O zoom muda por fator (cada instante aproxima o
 * mesmo tanto) e o resto acompanha a largura, então o que não sai do lugar na
 * tela não balança.
 */
export function between(from: Camera, to: Camera, progress: number): Camera {
  'worklet';
  if (progress >= 1) return to;
  const ratio = to.width / from.width;
  const width = from.width * Math.pow(ratio, progress);
  const share =
    Math.abs(ratio - 1) < 0.001
      ? progress
      : (width - from.width) / (to.width - from.width);
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
    width,
    height: from.height + (to.height - from.height) * share,
  };
}

/** Onde pôr na tela um desenho feito para `base`, com a câmera em `now`. */
export function layerTransform(
  base: Camera,
  now: Camera,
  width: number,
  density = 1,
) {
  'worklet';
  const baseUnit = base.width / width;
  const unit = now.width / width;
  return [
    { translateX: (base.x - MAP_BUFFER_DP * baseUnit - now.x) / unit },
    { translateY: (base.y - MAP_BUFFER_DP * baseUnit - now.y) / unit },
    { scale: baseUnit / unit / density },
  ];
}

export function openView(request: MapRequest): MapView {
  return {
    request,
    before: request.frame,
    settled: request.frame,
    moved: false,
    rasters: [
      {
        id: 0,
        camera: request.frame,
        sceneKey: request.sceneKey,
        entrance: 'instant',
      },
    ],
    flight: 0,
    quick: false,
  };
}

/** Leva a câmera a outro lugar, com o desenho de lá pronto desde a partida. */
export function travel(
  view: MapView,
  to: Camera,
  width: number,
  sceneKey = view.rasters[view.rasters.length - 1].sceneKey,
): MapView {
  const top = view.rasters[view.rasters.length - 1];
  const still = sameCamera(to, view.settled);
  // o desenho novo já cobre a tela na partida: o antigo pode sair
  const covering = covers(to, view.settled, width);
  let rasters = view.rasters;
  if (sceneKey !== top.sceneKey)
    rasters = [
      top,
      {
        id: top.id + 1,
        camera: to,
        sceneKey,
        entrance: covering ? 'swap' : 'arrive',
      },
    ];
  else if (!still && covering)
    rasters = [...view.rasters.slice(0, -1), { ...top, camera: to }];
  else if (!still)
    rasters = [
      top,
      { id: top.id + 1, camera: to, sceneKey, entrance: 'instant' },
    ];
  return {
    ...view,
    settled: to,
    rasters,
    flight: still ? view.flight : view.flight + 1,
    quick: false,
  };
}

const ratio = ({ width, height }: Camera) => width / height;

/** A tela escolheu outra coisa, trocou o andar ou mudou de tamanho. */
export function aim(
  view: MapView,
  request: MapRequest,
  size: Size,
  insets: Insets,
): MapView {
  const refocused = request.focusKey !== view.request.focusKey;
  const reframed = !sameCamera(request.frame, view.request.frame);
  const before = refocused ? view.settled : view.before;
  const turned = Math.abs(ratio(before) - ratio(request.frame)) > 0.001;
  const next = {
    ...view,
    request,
    before,
    moved: refocused ? false : view.moved,
  };
  // o cartão muda de altura com a escolha: o enquadramento vai junto, a não
  // ser que o dedo já tenha levado o mapa para outro lugar
  const follows = refocused || turned || (reframed && !view.moved);
  const to = !follows
    ? view.settled
    : !request.reveal || turned
      ? request.frame
      : request.reveal.length
        ? revealCamera(before, request.reveal, size, insets)
        : before;
  return travel(next, to, size.width, request.sceneKey);
}

/** O dedo soltou o mapa: redesenha só se o desenho ficou longe ou borrado. */
export function settle(view: MapView, camera: Camera, width: number): MapView {
  const top = view.rasters[view.rasters.length - 1];
  const sharp =
    Math.abs(top.camera.width / camera.width - 1) < 0.01 &&
    covers(top.camera, camera, width, MAP_BUFFER_DP / 2);
  return {
    ...view,
    settled: camera,
    moved: true,
    rasters: sharp
      ? view.rasters
      : [...view.rasters.slice(0, -1), { ...top, camera }],
  };
}

/** O voo acabou: só o desenho de agora continua na tela. */
export const land = (view: MapView): MapView =>
  view.rasters.length > 1 ? { ...view, rasters: view.rasters.slice(-1) } : view;
