import { offsetToShow } from '../offsetToShow';

const area = (y: number, height: number) => ({ y, height });
const piece = (top: number, height: number) => ({ top, height });

it('stays where it is while the piece is in view', () => {
  expect(offsetToShow(piece(100, 80), area(0, 400))).toBeNull();
  expect(offsetToShow(piece(300, 80), area(250, 400))).toBeNull();
});

it('goes down until the end of the piece fits', () => {
  // o campo ficou 60 abaixo do pé da área, mais a folga
  expect(offsetToShow(piece(300, 160), area(0, 400))).toBe(68);
  // e também quando a pergunta aparece embaixo do campo
  expect(offsetToShow(piece(300, 210), area(68, 400))).toBe(118);
});

it('goes up when the piece is above the area', () => {
  expect(offsetToShow(piece(40, 80), area(200, 400))).toBe(32);
  expect(offsetToShow(piece(0, 80), area(200, 400))).toBe(0);
});

it('shows the start of a piece that does not fit', () => {
  expect(offsetToShow(piece(300, 260), area(0, 150))).toBe(292);
});
