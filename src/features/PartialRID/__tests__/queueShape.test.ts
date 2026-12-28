import { labelSpots, queueShape, sharedLength, YOU } from '../queueShape';

const queue = (requested: number, available: number, position: number) => ({
  requested,
  available,
  position,
});

it('draws one dot for each request and hollow ones for the free seats', () => {
  const shape = queueShape(queue(24, 30, 20), 300, 30);
  expect(shape.dot).not.toBeNull();
  // 10 dp por pessoa: o aluno cobre a bolinha dele e mais nenhuma
  expect(shape.people).toHaveLength(23);
  expect(shape.free).toHaveLength(6);
  expect(shape.people[0]).toBe(5);
  expect(shape.you).toBe(195);
  // sobra vaga: não há limite para marcar
  expect(shape.limit).toBeNull();
});

it('marks the last seat only when there are more requests than seats', () => {
  const shape = queueShape(queue(52, 35, 41), 520, 52);
  expect(shape.limit).toBe(350);
  expect(shape.you).toBe(405);
  expect(shape.free).toEqual([]);
});

it('keeps the student on the right side of the last seat', () => {
  const inside = queueShape(queue(52, 40, 40), 260, 52);
  expect(inside.limit).toBe(200);
  expect(inside.you).toBeLessThanOrEqual(200 - YOU);
  const outside = queueShape(queue(52, 40, 41), 260, 52);
  expect(outside.you).toBeGreaterThanOrEqual(200 + YOU);
});

it('leaves room around the student', () => {
  const { people, you } = queueShape(queue(60, 40, 12), 280, 60);
  expect(Math.min(...people.map(x => Math.abs(x - you)))).toBeGreaterThan(YOU);
});

it('becomes a band when the dots do not fit', () => {
  const shape = queueShape(queue(300, 60, 280), 280, 60);
  expect(shape.dot).toBeNull();
  expect(shape.people).toEqual([]);
  expect(shape.limit).toBeCloseTo(56);
  expect(shape.requestedEnd).toBeCloseTo(280);
  expect(shape.you).toBeLessThan(280);
});

it('compares the queues in one scale, without a huge one shrinking the others', () => {
  expect(sharedLength([queue(46, 40, 38), queue(24, 30, 20)])).toBe(46);
  expect(sharedLength([queue(300, 60, 3), queue(24, 30, 20)])).toBe(60);
  expect(sharedLength([])).toBe(1);
  // a comum continua legível ao lado da enorme
  const small = queueShape(queue(24, 30, 20), 300, 60);
  expect(small.availableEnd).toBe(150);
  expect(queueShape(queue(300, 60, 3), 300, 60).requestedEnd).toBe(300);
});

it('keeps the two labels apart and inside the drawing', () => {
  const labels = { limit: 56, you: 28 };
  expect(labelSpots({ limit: 200, you: 240 }, 300, labels)).toEqual({
    limit: 144,
    you: 233.5,
  });
  // poucas vagas: "5 vagas" encosta na margem e "você" espera ela acabar
  expect(labelSpots({ limit: 25, you: 40 }, 300, labels)).toEqual({
    limit: 0,
    you: 64,
  });
  // o último da fila não passa da borda
  expect(labelSpots({ limit: 200, you: 298 }, 300, labels).you).toBe(272);
  // com a letra enorme, fica só o das vagas
  expect(
    labelSpots({ limit: 200, you: 240 }, 260, { limit: 180, you: 90 }).you,
  ).toBeNull();
});
