import { CompanionError } from '../../domain/companion';
import { companionErrorMessage } from '../companionText';
import { ROUTE_TEXT } from '../departureText';

it('mantém o transporte seguinte fora da escolha de trecho', () => {
  expect(Object.keys(ROUTE_TEXT)).toEqual(['station', 'bus']);
  expect(ROUTE_TEXT.station.detail).toContain('Metrô e trem');
  expect(ROUTE_TEXT.bus.spot).toBe('portao-5');
});

it('explica as recusas de tirar alguém', () => {
  expect(companionErrorMessage(new CompanionError('removed'), 'home')).toBe(
    'Quem abriu tirou você deste grupo.',
  );
  expect(companionErrorMessage(new CompanionError('removed'))).toBe(
    'Quem abriu tirou você daqui.',
  );
  expect(companionErrorMessage(new CompanionError('not_host'))).toBe(
    'Só quem abriu pode tirar alguém.',
  );
  expect(companionErrorMessage(new CompanionError('member_gone'))).toBe(
    'Essa pessoa já tinha saído.',
  );
  expect(companionErrorMessage(new CompanionError('full'), 'home')).toBe(
    'Esse grupo lotou. Confira a próxima saída.',
  );
});
