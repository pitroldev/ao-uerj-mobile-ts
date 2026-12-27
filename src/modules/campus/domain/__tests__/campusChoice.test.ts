import {
  campusQuestion,
  chooseCampus,
  normalizeCampusChoice,
  skipCampus,
} from '../campusChoice';

const FFP = ['FFP04-1', 'FFP04-2', 'FFP01-3'];
const CAXIAS = ['FEBF07-1', 'FEBF06-2'];

it('reads the saved choice without trusting its format', () => {
  expect(
    normalizeCampusChoice({
      campus: 'lapa',
      declined: ['resende', 'resende', 'marte', 3],
    }),
  ).toEqual({ campus: 'lapa', declined: ['resende'] });
  expect(normalizeCampusChoice({ campus: null })).toEqual({
    campus: null,
    declined: [],
  });
  for (const broken of [null, 'lapa', [], {}, { campus: 'marte' }])
    expect(normalizeCampusChoice(broken)).toBeNull();
});

it('asks once, with the guess of the classes', () => {
  expect(campusQuestion(null, FFP)).toEqual({ guess: 'sao-goncalo' });
  const answered = chooseCampus(null, 'sao-goncalo', FFP);
  expect(answered).toEqual({ campus: 'sao-goncalo', declined: [] });
  expect(campusQuestion(answered, FFP)).toBeNull();
});

it('remembers the guess that was wrong, and does not ask it again', () => {
  const answered = chooseCampus(null, 'maracana', FFP);
  expect(answered).toEqual({ campus: 'maracana', declined: ['sao-goncalo'] });
  expect(campusQuestion(answered, FFP)).toBeNull();
  // se um dia escolher o campus que tinha recusado, ele deixa de ser recusado
  expect(chooseCampus(answered, 'sao-goncalo', FFP)).toEqual({
    campus: 'sao-goncalo',
    declined: [],
  });
});

it('asks again only when the whole term points to another campus', () => {
  const home = chooseCampus(null, 'sao-goncalo', FFP);
  expect(campusQuestion(home, [...FFP, ...CAXIAS])).toBeNull();
  expect(campusQuestion(home, [])).toBeNull();
  expect(campusQuestion(home, CAXIAS)).toEqual({ guess: 'caxias' });
  // "Outro campus" e o mesmo de antes: fica recusado
  const kept = chooseCampus(home, 'sao-goncalo', CAXIAS);
  expect(campusQuestion(kept, CAXIAS)).toBeNull();
});

it('keeps the guess when the student closes the question', () => {
  expect(skipCampus(null, FFP)).toEqual({
    campus: 'sao-goncalo',
    declined: [],
  });
  // na mudança, vale o campus que já valia
  const home = chooseCampus(null, 'sao-goncalo', FFP);
  const closed = skipCampus(home, CAXIAS);
  expect(closed).toEqual({ campus: 'sao-goncalo', declined: ['caxias'] });
  expect(campusQuestion(closed, CAXIAS)).toBeNull();
});

it('without a guess, asks with the list and waits for one after it is closed', () => {
  expect(campusQuestion(null, [])).toEqual({ guess: null });
  const closed = skipCampus(null, []);
  expect(closed).toEqual({ campus: null, declined: [] });
  expect(campusQuestion(closed, [])).toBeNull();
  // a grade do período saiu
  expect(campusQuestion(closed, FFP)).toEqual({ guess: 'sao-goncalo' });
});
