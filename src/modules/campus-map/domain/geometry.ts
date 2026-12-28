import type { Bounds, Point } from './types';

/** A rotation, never a mirror: F at the bottom and A on the right. */
export function mapPoint([x, y]: Point): Point {
  return [228.62 - x, 94.8 - y];
}

export function rectangleRing([x1, y1, x2, y2]: Bounds): Point[] {
  return [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ];
}

/** O retângulo do mundo (em metros) que aparece na tela. */
export type Camera = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };
/** O que os controles cobrem do mapa, em dp. */
export type Insets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};
export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export type FrameOptions = {
  /** O que os controles cobrem: os pontos cabem no que sobra. */
  insets?: Insets;
  /** A folga em volta dos pontos, em dp. */
  padding?: number;
  /** Os limites do zoom, em metros por dp. */
  closest?: number;
  farthest?: number;
};

/** A câmera que mostra os pontos na parte livre da tela. */
export function frameCamera(
  points: readonly Point[],
  { width, height }: Size,
  {
    insets = NO_INSETS,
    padding = 20,
    closest = 0,
    farthest = Infinity,
  }: FrameOptions = {},
): Camera {
  const xs = points.map(p => p[0]),
    ys = points.map(p => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  // numa tela baixa os controles podem cobrir quase tudo: sobra um mínimo
  const freeWidth = Math.max(80, width - insets.left - insets.right);
  const freeHeight = Math.max(80, height - insets.top - insets.bottom);
  const unit = Math.max(
    closest,
    Math.min(
      farthest,
      Math.max(
        w / Math.max(40, freeWidth - 2 * padding),
        h / Math.max(40, freeHeight - 2 * padding),
      ),
    ),
  );
  return {
    x: left + w / 2 - (insets.left + freeWidth / 2) * unit,
    y: top + h / 2 - (insets.top + freeHeight / 2) * unit,
    width: width * unit,
    height: height * unit,
  };
}

/** Anda só o preciso para a caixa ficar na parte livre da tela. */
export function revealCamera(
  camera: Camera,
  points: readonly Point[],
  { width }: Size,
  insets: Insets,
  // a placa de uma sala na beira também cabe
  padding = 40,
): Camera {
  const unit = camera.width / width;
  const xs = points.map(p => p[0]),
    ys = points.map(p => p[1]);
  /** Quanto andar num eixo; o que não cabe fica centrado. */
  const shift = (from: number, to: number, low: number, high: number) => {
    if (to - from > high - low) return (from + to - low - high) / 2;
    return from < low ? from - low : to > high ? to - high : 0;
  };
  return {
    ...camera,
    x:
      camera.x +
      shift(
        Math.min(...xs),
        Math.max(...xs),
        camera.x + (insets.left + padding) * unit,
        camera.x + camera.width - (insets.right + padding) * unit,
      ),
    y:
      camera.y +
      shift(
        Math.min(...ys),
        Math.max(...ys),
        camera.y + (insets.top + padding) * unit,
        camera.y + camera.height - (insets.bottom + padding) * unit,
      ),
  };
}

/** Dentro do contorno fechado (o prédio que foi tocado). */
export function isInside([x, y]: Point, ring: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i],
      [x2, y2] = ring[j];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1)
      inside = !inside;
  }
  return inside;
}

/**
 * `min` e `max`: a largura do recorte, em metros. `focus`: o ponto da tela
 * que não sai do lugar, em fração dela (o meio da parte livre).
 */
export function zoomCamera(
  camera: Camera,
  factor: number,
  min = 18,
  max = 1400,
  [fx, fy]: Point = [0.5, 0.5],
): Camera {
  const width = Math.max(min, Math.min(max, camera.width / factor));
  const height = (width * camera.height) / camera.width;
  return {
    x: camera.x + (camera.width - width) * fx,
    y: camera.y + (camera.height - height) * fy,
    width,
    height,
  };
}
