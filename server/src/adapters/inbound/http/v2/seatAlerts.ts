import express, { type RequestHandler, type Response } from 'express';
import { z } from 'zod';

import {
  SEAT_ALERT_LIMITS,
  SUBJECT_CODE,
} from '../../../../modules/seat-alerts/domain.ts';
import type {
  SeatAlerts,
  SeatAlertsView,
} from '../../../../modules/seat-alerts/ports.ts';
import type { StudentActor } from '../../../../modules/students/ports.ts';
import type { SeatAlertsResponse, SeatTurnResponse } from '../contract.ts';
import { body, parse, requiredText, stringFor } from '../validation.ts';
import { actorOf } from './students.ts';

/** O token do APNs: hoje 32 bytes (64 dígitos hex); a Apple avisa que pode crescer. */
const APNS_TOKEN = /^[0-9a-f]{64,200}$/;

const integer = (field: string, max: number) =>
  z
    .int({ error: `${field} must be a whole number` })
    .min(0, `${field} must not be negative`)
    .max(max, `${field} is too big`);

const subject = stringFor('subject').regex(
  SUBJECT_CODE,
  'subject must be the numeric code of the subject',
);
const classNumber = integer('class', SEAT_ALERT_LIMITS.classNumber);
const device = {
  platform: z.literal('ios', { error: 'platform must be ios' }),
  token: stringFor('token')
    .trim()
    .toLowerCase()
    .regex(APNS_TOKEN, 'token must be the APNs token in hex'),
};

const alertSchema = body({
  subject,
  name: requiredText('name', { max: SEAT_ALERT_LIMITS.name }),
  class: classNumber,
  device: z
    .object(device, { error: 'device must be a JSON object' })
    .optional(),
});
const cancelSchema = body({ subject, class: classNumber });
const deviceSchema = body(device);
const readingSchema = body({
  subject,
  classes: z
    .array(
      z.object({
        class: classNumber,
        available: integer('available', SEAT_ALERT_LIMITS.seats),
        taken: integer('taken', SEAT_ALERT_LIMITS.seats),
      }),
      { error: 'classes must be an array' },
    )
    .max(
      SEAT_ALERT_LIMITS.classes,
      `classes must contain at most ${SEAT_ALERT_LIMITS.classes} classes`,
    ),
  seen: z.boolean({ error: 'seen must be true or false' }),
});
const turnSchema = body({
  read: z.boolean({ error: 'read must be true or false' }),
});

const noStore = (res: Response) => res.set('Cache-Control', 'no-store');

/** O aluno da sessão (a rota só chega aqui com `session`). */
const actor = (res: Response): StudentActor => actorOf(res)!;

const toResponse = ({
  alerts,
  watched,
}: SeatAlertsView): SeatAlertsResponse => ({
  alerts: alerts.map(alert => ({
    subject: alert.subject,
    name: alert.name,
    class: alert.classNumber,
    expiresAt: alert.expiresAt.toISOString(),
    seats: alert.seats && {
      available: alert.seats.available,
      taken: alert.seats.taken,
      readAt: alert.seats.readAt.toISOString(),
      openedAt: alert.seats.openedAt?.toISOString() ?? null,
    },
  })),
  watched,
});

/**
 * O aviso de vaga em `/aouerj/v2/seat-alerts`, só com a sessão de aluno: os
 * avisos de cada um, as vagas que os celulares leram e a vez de ler em
 * segundo plano. O que grava conta no limite por aluno; a leitura da lista,
 * não (o app a faz ao abrir uma disciplina).
 */
export function seatAlertRoutes({
  seatAlerts,
  withDatabase,
  session,
  studentLimit,
}: {
  seatAlerts: SeatAlerts;
  withDatabase: RequestHandler;
  /** A sessão exigida (`requireStudentSession`). */
  session: RequestHandler;
  /** O que grava, por aluno, por minuto. */
  studentLimit: RequestHandler;
}) {
  const routes = express.Router();

  routes.get('/seat-alerts', session, withDatabase, async (req, res) => {
    noStore(res).json(toResponse(await seatAlerts.mine(actor(res))));
  });

  routes.post(
    '/seat-alerts',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const asked = parse(alertSchema, req.body);
      const view = await seatAlerts.ask(
        {
          subject: asked.subject,
          name: asked.name,
          classNumber: asked.class,
          device: asked.device ?? null,
        },
        actor(res),
      );
      noStore(res).json(toResponse(view));
    },
  );

  routes.post(
    '/seat-alerts/cancel',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const cancelled = parse(cancelSchema, req.body);
      const view = await seatAlerts.cancel(
        { subject: cancelled.subject, classNumber: cancelled.class },
        actor(res),
      );
      noStore(res).json(toResponse(view));
    },
  );

  // a saída da conta: o iPhone não pode seguir recebendo os avisos dela
  routes.post(
    '/seat-alerts/leave',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      await seatAlerts.dropStudent(actor(res).studentId);
      noStore(res).status(204).end();
    },
  );

  routes.post(
    '/seat-alerts/device',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      await seatAlerts.setDevice(parse(deviceSchema, req.body), actor(res));
      noStore(res).status(204).end();
    },
  );

  routes.post(
    '/seat-alerts/readings',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const reading = parse(readingSchema, req.body);
      const view = await seatAlerts.report(
        {
          subject: reading.subject,
          classes: reading.classes.map(item => ({
            number: item.class,
            available: item.available,
            taken: item.taken,
          })),
          seen: reading.seen,
        },
        actor(res),
      );
      noStore(res).json(toResponse(view));
    },
  );

  routes.post(
    '/seat-alerts/turn',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const { read, ...view } = await seatAlerts.takeTurn(
        parse(turnSchema, req.body),
        actor(res),
      );
      noStore(res).json({
        ...toResponse(view),
        read,
      } satisfies SeatTurnResponse);
    },
  );

  return routes;
}
