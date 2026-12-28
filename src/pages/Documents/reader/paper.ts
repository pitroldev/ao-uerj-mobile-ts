import type { PageSize } from '@root/modules/documents/domain/models';

/** Onde está o papel: o canto de cima, em dp da área de leitura, e a escala. */
export type PaperView = { scale: number; x: number; y: number };
/** A área de leitura, e a altura de todas as páginas em tamanho normal. */
export type Stage = { width: number; height: number; content: number };
/** Uma página no papel, em tamanho normal. */
export type PageFrame = { top: number; height: number };

const MAX_SCALE = 4;
/** O toque duplo: a letra de um documento fica do tamanho da do app. */
export const READING_SCALE = 2.2;

/** As páginas com a mesma largura, uma embaixo da outra. */
export function stackPages(
  sizes: readonly PageSize[],
  width: number,
  space: { top: number; between: number; bottom: number },
): { frames: PageFrame[]; content: number } {
  let top = space.top;
  const frames = sizes.map(size => {
    const frame = { top, height: (width * size.height) / size.width };
    top += frame.height + space.between;
    return frame;
  });
  return { frames, content: top - space.between + space.bottom };
}

/** Até onde o papel anda num sentido: nada, se ele cabe na área. */
export function reach(size: number, area: number): number {
  'worklet';
  return Math.min(0, area - size);
}

function between(value: number, least: number, most: number): number {
  'worklet';
  return Math.max(least, Math.min(most, value));
}

/** O papel nunca sai da área. */
export function held(view: PaperView, stage: Stage): PaperView {
  'worklet';
  const { scale } = view;
  return {
    scale,
    x: between(view.x, reach(stage.width * scale, stage.width), 0),
    y: between(view.y, reach(stage.content * scale, stage.height), 0),
  };
}

/** Muda a escala sem tirar do lugar o ponto que está sob os dedos. */
export function zoomed(
  view: PaperView,
  scale: number,
  point: { x: number; y: number },
  stage: Stage,
): PaperView {
  'worklet';
  const next = between(scale, 1, MAX_SCALE);
  const growth = next / view.scale;
  return held(
    {
      scale: next,
      x: point.x - (point.x - view.x) * growth,
      y: point.y - (point.y - view.y) * growth,
    },
    stage,
  );
}

/** A página no meio da área; no fim do papel, a última. */
export function pageInView(
  view: PaperView,
  stage: Stage,
  frames: readonly PageFrame[],
): number {
  'worklet';
  const end = reach(stage.content * view.scale, stage.height);
  if (end < 0 && view.y <= end + 1) return frames.length - 1;
  const middle = (stage.height / 2 - view.y) / view.scale;
  let page = 0;
  frames.forEach((frame, index) => {
    if (frame.top <= middle) page = index;
  });
  return page;
}
