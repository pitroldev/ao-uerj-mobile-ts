import express, { type RequestHandler, type Response } from 'express';
import { z } from 'zod';

import { ROOM_LIMITS, TERM } from '../../../../modules/rooms/domain.ts';
import type { Rooms } from '../../../../modules/rooms/ports.ts';
import { SUBJECT_CODE } from '../../../../modules/seat-alerts/domain.ts';
import type { StudentActor } from '../../../../modules/students/ports.ts';
import type { RoomsResponse } from '../contract.ts';
import { body, parse, stringFor } from '../validation.ts';
import { actorOf } from './students.ts';

const integer = (field: string, min: number, max: number) =>
  z
    .int({ error: `${field} must be a whole number` })
    .min(min, `${field} is too small`)
    .max(max, `${field} is too big`);

const minutes = (field: string) => integer(field, 0, 24 * 60 - 1);

const term = stringFor('term').regex(TERM, 'term must be like 2026.2');

const listSchema = z.object({ term });

/** O texto de cada sala é conferido no domínio (`checkRoom`). */
const segment = z.object(
  {
    from: minutes('from'),
    rooms: z
      .array(z.string({ error: 'each room must be a string' }), {
        error: 'rooms must be an array',
      })
      .max(
        ROOM_LIMITS.perDay,
        `rooms must contain at most ${ROOM_LIMITS.perDay} rooms`,
      ),
  },
  { error: 'each segment must be a JSON object' },
);

const answersSchema = body({
  term,
  until: stringFor('until')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'until must be a date like 2027-04-17')
    .optional(),
  answers: z
    .array(
      z.object(
        {
          subject: stringFor('subject').regex(
            SUBJECT_CODE,
            'subject must be the numeric code of the subject',
          ),
          class: integer('class', 0, ROOM_LIMITS.classNumber),
          day: integer('day', 1, 7),
          start: minutes('start'),
          segments: z
            .array(segment, { error: 'segments must be an array' })
            .max(
              ROOM_LIMITS.perDay,
              `segments must contain at most ${ROOM_LIMITS.perDay} segments`,
            ),
        },
        { error: 'each answer must be a JSON object' },
      ),
      { error: 'answers must be an array' },
    )
    .min(1, 'answers must not be empty')
    .max(
      ROOM_LIMITS.perRequest,
      `answers must contain at most ${ROOM_LIMITS.perRequest} classes`,
    ),
});

const noStore = (res: Response) => res.set('Cache-Control', 'no-store');

/** O aluno da sessão (a rota só chega aqui com `session`). */
const actor = (res: Response): StudentActor => actorOf(res)!;

/**
 * As salas que a turma anota, em `/aouerj/v2/rooms`, só com a sessão de
 * aluno. O que grava conta no limite por aluno; a leitura, não (o app lê a
 * lista ao abrir).
 */
export function roomRoutes({
  rooms,
  withDatabase,
  session,
  studentLimit,
}: {
  rooms: Rooms;
  withDatabase: RequestHandler;
  /** A sessão exigida (`requireStudentSession`). */
  session: RequestHandler;
  /** O que grava, por aluno, por minuto. */
  studentLimit: RequestHandler;
}) {
  const routes = express.Router();

  routes.get('/rooms', session, withDatabase, async (req, res) => {
    const asked = parse(listSchema, req.query);
    const days = await rooms.list(asked.term, actor(res));
    noStore(res).json({
      days: days.map(({ subject, classNumber, day, start, options }) => ({
        subject,
        class: classNumber,
        day,
        start,
        options,
      })),
    } satisfies RoomsResponse);
  });

  routes.post(
    '/rooms',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const { answers, until, ...given } = parse(answersSchema, req.body);
      await rooms.answer(
        {
          ...given,
          until: until ?? null,
          answers: answers.map(({ class: classNumber, ...answer }) => ({
            ...answer,
            classNumber,
          })),
        },
        actor(res),
      );
      noStore(res).status(204).end();
    },
  );

  return routes;
}
