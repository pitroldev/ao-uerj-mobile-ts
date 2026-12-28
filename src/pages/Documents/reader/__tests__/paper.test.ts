import {
  held,
  pageInView,
  READING_SCALE,
  stackPages,
  zoomed,
  type Stage,
} from '../paper';

const A4 = { width: 595, height: 842 };
const SPACE = { top: 24, between: 12, bottom: 24 };
const { frames, content } = stackPages([A4, A4, A4], 358, SPACE);
const STAGE: Stage = { width: 390, height: 700, content };
const START = { scale: 1, x: 0, y: 0 };

it('stacks the pages at the same width, each with its own height', () => {
  const page = (358 * 842) / 595;
  const wide = { width: 842, height: 595 };
  expect(stackPages([A4, wide], 358, SPACE)).toEqual({
    frames: [
      { top: 24, height: page },
      { top: 24 + page + 12, height: (358 * 595) / 842 },
    ],
    content: 24 + page + 12 + (358 * 595) / 842 + 24,
  });
});

it('keeps the paper inside the area', () => {
  expect(held({ scale: 1, x: 30, y: 80 }, STAGE)).toEqual(START);
  expect(held({ scale: 1, x: -30, y: -9999 }, STAGE)).toEqual({
    scale: 1,
    x: 0,
    y: 700 - content,
  });
  // um papel mais curto que a tela não anda
  const short = { ...STAGE, content: 400 };
  expect(held({ scale: 1, x: 0, y: -50 }, short)).toEqual(START);
});

it('zooms around the fingers and never past the limits', () => {
  const point = { x: 195, y: 350 };
  const near = zoomed(START, 2, point, STAGE);
  expect(near).toEqual({ scale: 2, x: -195, y: -350 });
  // o ponto do papel sob os dedos é o mesmo de antes
  expect((point.x - near.x) / near.scale).toBe(point.x);
  expect((point.y - near.y) / near.scale).toBe(point.y);
  expect(zoomed(near, 9, point, STAGE).scale).toBe(4);
  expect(zoomed(near, 0.2, point, STAGE)).toEqual(START);
});

it('zooming on a corner stops at the edge of the paper', () => {
  const corner = zoomed(START, READING_SCALE, { x: 0, y: 0 }, STAGE);
  expect(corner).toEqual({ scale: READING_SCALE, x: 0, y: 0 });
});

it('knows which page is in front', () => {
  expect(pageInView(START, STAGE, frames)).toBe(0);
  const second = { scale: 1, x: 0, y: -frames[1].top };
  expect(pageInView(second, STAGE, frames)).toBe(1);
  expect(
    pageInView({ scale: 2, x: 0, y: -2 * frames[1].top }, STAGE, frames),
  ).toBe(1);
  // no fim do papel, é a última, mesmo que ela não chegue ao meio
  const end = { scale: 1, x: 0, y: 700 - content };
  expect(pageInView(end, STAGE, frames)).toBe(2);
  // cabe tudo na tela: a primeira
  const one = stackPages([A4], 358, SPACE);
  expect(
    pageInView(START, { ...STAGE, content: one.content }, one.frames),
  ).toBe(0);
});
