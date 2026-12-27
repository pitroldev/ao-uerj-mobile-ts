import type { RoomDay } from '@root/modules/rooms/domain/rooms';

/*
 * As salas que a turma da demo já anotou, em Otimização Combinatória (terça e
 * quinta): na terça, um colega só, e o app pergunta se é isso; na quinta,
 * cinco já disseram o mesmo. Projeto Final I (sexta) fica sem ninguém, para o
 * aluno da demo anotar.
 */
const OPTIMIZATION = { subject: '10933', classNumber: 1, start: 740 };
const SEGMENTS = [{ from: OPTIMIZATION.start, rooms: ['6019 B'] }];

export const DEMO_ROOMS: readonly RoomDay[] = [
  {
    ...OPTIMIZATION,
    day: 2,
    options: [{ segments: SEGMENTS, others: 1, mine: false }],
  },
  {
    ...OPTIMIZATION,
    day: 4,
    options: [{ segments: SEGMENTS, others: 5, mine: false }],
  },
];
