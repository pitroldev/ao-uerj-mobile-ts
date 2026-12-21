import express, { type RequestHandler } from 'express';
import { z } from 'zod';

import {
  DECLINES,
  REPLIES,
  ROUTES,
} from '../../../../modules/companion/departure.ts';
import type {
  Departures,
  DepartureStatus,
} from '../../../../modules/companion/departures.ts';
import {
  COMPANION_LIMITS,
  PHRASE_IDS,
  REPORT_REASONS,
} from '../../../../modules/companion/domain.ts';
import type { DepartureResponse } from '../contract.ts';
import { parse } from '../validation.ts';
import { actorOf } from './students.ts';

const ref = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
const actionSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('accept'),
    route: z.enum(ROUTES),
    at: z.iso.datetime({ offset: true }).transform(value => Date.parse(value)),
    name: z.string().trim().max(COMPANION_LIMITS.name),
    replace: ref.optional(),
  }),
  z.strictObject({ action: z.literal('cancel'), request: ref }),
  z.strictObject({ action: z.literal('leave'), request: ref }),
  z.strictObject({
    action: z.literal('say'),
    request: ref,
    phrase: z.enum(PHRASE_IDS),
  }),
  z.strictObject({
    action: z.literal('answer'),
    request: ref,
    reply: z.enum(REPLIES),
  }),
  z.strictObject({ action: z.literal('block'), request: ref, ref }),
  z.strictObject({
    action: z.literal('report'),
    request: ref,
    reason: z.enum(REPORT_REASONS),
  }),
  z.strictObject({
    action: z.literal('notify'),
    request: ref,
    token: z
      .string()
      .toLowerCase()
      .regex(/^[0-9a-f]{64,200}$/)
      .nullable(),
  }),
]);
const eventSchema = z.strictObject({
  event: z.enum(['seen', 'adjusted', 'declined', 'failed', ...DECLINES]),
});
function response({
  departure,
  pushAvailable,
}: DepartureStatus): DepartureResponse {
  return {
    pushAvailable,
    departure: departure
      ? { ...departure, at: new Date(departure.at).toISOString() }
      : null,
  };
}

export function departureRoutes({
  departures,
  session,
  withDatabase,
  studentLimit,
}: {
  departures: Departures;
  session: RequestHandler;
  withDatabase: RequestHandler;
  studentLimit: RequestHandler;
}) {
  const routes = express.Router();
  const path = '/companion/departure';
  routes.get(path, session, withDatabase, async (req, res) => {
    res
      .set('Cache-Control', 'no-store')
      .json(response(await departures.status(actorOf(res)!)));
  });
  routes.post(path, session, studentLimit, withDatabase, async (req, res) => {
    const action = parse(actionSchema, req.body);
    res
      .set('Cache-Control', 'no-store')
      .json(response(await departures.act(actorOf(res)!, action)));
  });
  routes.post(
    `${path}/events`,
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      await departures.record(parse(eventSchema, req.body).event);
      res.set('Cache-Control', 'no-store').status(204).end();
    },
  );
  return routes;
}
