import { SECTION_TEXT, sectionTexts } from '../homeLayoutText';

it('names the campus section after what each campus has there', () => {
  const campusText = (...args: Parameters<typeof sectionTexts>) =>
    sectionTexts(...args).campus;
  expect(sectionTexts('maracana', { restaurant: false })).toBe(SECTION_TEXT);
  expect(sectionTexts(null, { restaurant: false })).toBe(SECTION_TEXT);
  expect(campusText('zona-oeste', { restaurant: true })).toEqual({
    title: 'Zona Oeste',
    description: 'O horário do bandejão',
    icon: 'restaurant',
  });
  expect(campusText('sao-goncalo', { restaurant: false })).toMatchObject({
    title: 'Agora no campus',
    description: 'Avisos em São Gonçalo, só quando há',
  });
  // sem nada lá: só as aulas no Maracanã
  expect(campusText('lapa', { restaurant: false })).toMatchObject({
    title: 'Agora no Maracanã',
    description: 'Avisos nos dias em que você tem aula lá',
  });
  expect(sectionTexts('lapa', { restaurant: false }).week).toBe(
    SECTION_TEXT.week,
  );
});
