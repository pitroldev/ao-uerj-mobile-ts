import {
  demandText,
  isTight,
  missingText,
  slackText,
  updatedText,
} from '../ridText';

it('writes the update time without the year', () => {
  expect(updatedText(' 26/12/2026 14:32 ')).toBe('Atualizado em 26/12, 14:32');
  expect(updatedText('26/12/2026 às 9:05')).toBe('Atualizado em 26/12, 9:05');
  expect(updatedText(' 26/12/2026 ')).toBe('Atualizado em 26/12');
  expect(updatedText('ontem')).toBe('Atualizado em ontem');
  expect(updatedText('  ')).toBeUndefined();
});

it('says how many seats are missing', () => {
  expect(missingText(6)).toBe('Faltam 6 lugares');
  expect(missingText(1)).toBe('Falta 1 lugar');
  expect(missingText(null)).toBe('Fora das vagas');
});

it('says how far the last seat is', () => {
  const inside = (slack: number | null) => ({ kind: 'in' as const, slack });
  expect(slackText(inside(15))).toBe('Você está 15 lugares antes do limite.');
  expect(slackText(inside(4))).toBe('Você está 4 lugares antes do limite.');
  expect(slackText(inside(2))).toBe('Só 2 lugares de folga.');
  expect(slackText(inside(1))).toBe('Só 1 lugar de folga.');
  expect(slackText(inside(0))).toBe('Você está no último lugar com vaga.');
  expect(slackText(inside(null))).toBe('');
  expect([0, 3, 4].map(slack => isTight(inside(slack)))).toEqual([
    true,
    true,
    false,
  ]);
  expect(isTight(inside(null))).toBe(false);
});

it('counts requests and seats', () => {
  expect(demandText({ requested: 46, available: 40 })).toBe(
    '46 pedidos para 40 vagas',
  );
  expect(demandText({ requested: 1, available: 1 })).toBe(
    '1 pedido para 1 vaga',
  );
});
