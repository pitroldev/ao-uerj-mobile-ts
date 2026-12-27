import express, {
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { z } from 'zod';

import {
  BLOCKS,
  GATES,
  NOTICE_CAMPUSES,
  NOTICE_ID,
  NOTICE_KINDS,
  SAO_GONCALO_BLOCKS,
  SEEN_LIMIT,
  STATUS_IDS,
  retired,
  type NoticeCampus,
  type NoticeRequest,
  type NoticeView,
} from '../../../../modules/campus-now/domain.ts';
import type {
  CampusNow,
  Earned,
} from '../../../../modules/campus-now/ports.ts';
import type { StudentActor } from '../../../../modules/students/ports.ts';
import { NotFoundError } from '../../../../shared/errors.ts';
import type {
  CampusCommunityResponse,
  CampusEarned,
  CampusNotice,
  CampusNoticeResponse,
  CampusNoticeResultResponse,
  CampusNowResponse,
  CampusLive,
  WaitSummary,
  CampusPushStatusResponse,
  CampusYouResponse,
  OkResponse,
} from '../contract.ts';
import { body, parse, stringFor } from '../validation.ts';
import { actorOf } from './students.ts';

const enumField = <T extends string>(field: string, values: readonly T[]) =>
  z.enum(values as [T, ...T[]], {
    error: issue =>
      issue.input === undefined
        ? `${field} is required`
        : `${field} must be one of ${values.join(', ')}`,
  });

const floorField = stringFor('place.floor').max(2, 'place.floor is too long');

const placeSchema = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal('elevators') }),
    z.object({ type: z.literal('ru') }),
    z.object({ type: z.literal('gate'), gate: enumField('place.gate', GATES) }),
    z.object({
      type: z.literal('floor'),
      block: enumField('place.block', BLOCKS),
      floor: floorField,
    }),
    z.object({
      type: z.literal('room'),
      block: enumField('place.block', BLOCKS),
      floor: floorField,
      room: stringFor('place.room').max(12, 'place.room is too long'),
    }),
  ],
  {
    error: issue =>
      issue.input === undefined
        ? 'place is required'
        : 'place.type must be one of elevators, ru, gate, floor, room',
  },
);

const saoGoncaloPlaceSchema = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal('ru') }),
    z.object({
      type: z.literal('block'),
      block: enumField('place.block', SAO_GONCALO_BLOCKS),
    }),
    z.object({ type: z.literal('campus') }),
  ],
  {
    error: issue =>
      issue.input === undefined
        ? 'place is required'
        : 'place.type must be one of ru, block, campus',
  },
);

const noticeFields = {
  kind: enumField('kind', NOTICE_KINDS),
  status: enumField('status', STATUS_IDS),
};
const noticeSchemas: Record<NoticeCampus, z.ZodType<NoticeRequest>> = {
  maracana: body({ ...noticeFields, place: placeSchema }),
  'sao-goncalo': body({ ...noticeFields, place: saoGoncaloPlaceSchema }),
};

/**
 * São Gonçalo tem caminho próprio, em vez de um parâmetro: os apps de antes
 * não recebem lugares que não conhecem, e um servidor de antes responde 404
 * ao aviso de lá, em vez de guardá-lo como se fosse do Maracanã.
 */
const CAMPUS_PATH: Record<NoticeCampus, string> = {
  maracana: '/campus-now',
  'sao-goncalo': '/campus-now/sao-goncalo',
};

const watchSchema = body({
  source: z.union([z.literal('ru'), z.string().regex(NOTICE_ID)]),
  enabled: z.boolean(),
});
const waitSchema = body({
  command: z.enum(['start', 'finish', 'cancel', 'withdraw']),
});

const answerSchema = body({
  answer: enumField('answer', ['confirm', 'end'] as const),
});

const seenSchema = body({
  ids: z
    .array(stringFor('ids[]'), { error: 'ids must be an array' })
    .max(SEEN_LIMIT, `ids must contain at most ${SEEN_LIMIT} ids`),
});

/** O token do APNs: hoje 32 bytes (64 dígitos hex); a Apple avisa que pode crescer. */
const APNS_TOKEN = /^[0-9a-f]{64,200}$/;

const pushSchema = body({
  platform: z.literal('ios', { error: 'platform must be ios' }),
  token: stringFor('token')
    .trim()
    .toLowerCase()
    .regex(APNS_TOKEN, 'token must be the APNs token in hex'),
});

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthSchema = z.object({
  month: z
    .string({ error: 'month must be a string' })
    .regex(MONTH, 'month must be AAAA-MM')
    .optional(),
});

const noStore = (res: Response) => res.set('Cache-Control', 'no-store');
const iso = (date: Date) => date.toISOString();

function toCampusNotice(view: NoticeView): CampusNotice {
  return {
    id: view.id,
    campus: view.campus,
    kind: view.kind,
    status: view.status,
    place: view.place,
    createdAt: iso(view.createdAt),
    lastConfirmedAt: view.lastConfirmedAt ? iso(view.lastConfirmedAt) : null,
    expiresAt: iso(view.expiresAt),
    state: view.state,
    confirmations: view.confirmations,
    ends: view.ends,
    confirmed: view.confirmed,
    level: view.level,
    mine: view.mine,
    answer: view.answer,
    thanked: view.thanked,
    flagged: view.flagged,
    views: view.views,
    thanks: view.thanks,
  };
}

const toEarned = (earned: Earned): CampusEarned => ({
  points: earned.points,
  level: earned.level,
  levelAt: earned.levelAt,
  nextLevelAt: earned.nextLevelAt,
  earned: earned.earned,
});

/** O aluno da sessão (a rota só chega aqui com `session`). */
const actor = (res: Response): StudentActor => actorOf(res)!;

/** O id do aviso na rota; malformado, é o mesmo 404 de um que não existe. */
function noticeIdOf(req: Request): string {
  const id = String(req.params.id ?? '');
  if (!NOTICE_ID.test(id))
    throw new NotFoundError(
      'notice_not_found',
      'The notice is over, was removed or never existed',
    );
  return id;
}

/**
 * Agora no campus em `/aouerj/v2/campus-now`, só com a sessão de aluno.
 * Nada fica em cache no caminho (cada aluno vê o que respondeu); o servidor
 * guarda por poucos segundos a parte que é igual para todos. As gravações
 * contam por aluno (`studentLimit`), não pelo IP do Wi-Fi do campus.
 */
export function campusNowRoutes({
  campusNow,
  withDatabase,
  session,
  studentLimit,
}: {
  campusNow: CampusNow;
  withDatabase: RequestHandler;
  /** A sessão exigida (`requireStudentSession`). */
  session: RequestHandler;
  /** As gravações, por aluno, por minuto. */
  studentLimit: RequestHandler;
}) {
  const routes = express.Router();

  for (const campus of NOTICE_CAMPUSES) {
    const path = CAMPUS_PATH[campus];
    const main = campus === 'maracana';

    routes.get(path, session, withDatabase, async (req, res) => {
      // As versões anteriores rejeitam a lista inteira ao ler uma situação
      // desconhecida; elas só pedem a do Maracanã.
      const current = !main || req.query.live === '1';
      const [list, live] = await Promise.all([
        campusNow.list(actor(res), campus),
        main && current ? campusNow.live(actor(res)) : undefined,
      ]);
      noStore(res).json({
        live,
        notices: list.notices
          .filter(n =>
            current ? !retired.has(n.status) : n.status !== 'no_queue',
          )
          .map(toCampusNotice),
        helpersToday: list.helpersToday,
        you: list.you,
      } satisfies CampusNowResponse);
    });

    routes.post(
      `${path}/notices`,
      session,
      studentLimit,
      withDatabase,
      async (req, res) => {
        const result = await campusNow.report(
          { ...parse(noticeSchemas[campus], req.body), campus },
          actor(res),
        );
        noStore(res)
          .status(201)
          .json({
            notice: toCampusNotice(result.notice),
            merged: result.merged,
            replaced: result.replaced,
            you: toEarned(result.you),
          } satisfies CampusNoticeResultResponse);
      },
    );

    routes.get(`${path}/you`, session, withDatabase, async (req, res) => {
      const summary = await campusNow.you(actor(res), campus);
      noStore(res).json({
        you: summary.you,
        counts: summary.counts,
        week: summary.week,
        today: summary.today
          .filter(
            n => !main || req.query.live === '1' || n.status !== 'no_queue',
          )
          .map(toCampusNotice),
      } satisfies CampusYouResponse);
    });

    routes.get(`${path}/community`, session, withDatabase, async (req, res) => {
      const { month } = parse(monthSchema, req.query);
      const community = await campusNow.community(month ?? null, campus);
      noStore(res).json(community satisfies CampusCommunityResponse);
    });
  }

  routes.post(
    '/campus-now/watch',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const { source, enabled } = parse(watchSchema, req.body);
      noStore(res).json(
        (await campusNow.watch(
          source,
          enabled,
          actor(res),
        )) satisfies CampusLive,
      );
    },
  );
  routes.get('/campus-now/wait', session, withDatabase, async (_req, res) => {
    noStore(res).json((await campusNow.wait(actor(res))) satisfies WaitSummary);
  });
  routes.post(
    '/campus-now/wait',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const { command } = parse(waitSchema, req.body);
      noStore(res).json(
        (await campusNow.wait(actor(res), command)) satisfies WaitSummary,
      );
    },
  );

  // responder, agradecer, denunciar e "vistos" vão pelo id do aviso, que
  // vale nos dois campi
  routes.post(
    '/campus-now/notices/:id/answer',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const id = noticeIdOf(req);
      const { answer } = parse(answerSchema, req.body);
      const result = await campusNow.answer(id, answer, actor(res));
      noStore(res).json({
        notice: toCampusNotice(result.notice),
        you: toEarned(result.you),
      } satisfies CampusNoticeResponse);
    },
  );

  routes.post(
    '/campus-now/notices/:id/thanks',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const result = await campusNow.thank(noticeIdOf(req), actor(res));
      noStore(res).json({
        notice: toCampusNotice(result.notice),
        you: toEarned(result.you),
      } satisfies CampusNoticeResponse);
    },
  );

  routes.post(
    '/campus-now/notices/:id/flag',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      await campusNow.flag(noticeIdOf(req), actor(res));
      noStore(res).json({ status: 'ok' } satisfies OkResponse);
    },
  );

  routes.post(
    '/campus-now/seen',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const { ids } = parse(seenSchema, req.body);
      await campusNow.seen(
        ids.filter(id => NOTICE_ID.test(id)),
        actor(res),
      );
      noStore(res).json({ status: 'ok' } satisfies OkResponse);
    },
  );

  // o iPhone do aluno para os avisos em segundo plano; a leitura não conta
  // no limite (o app a faz ao abrir), o registro e o cancelamento contam
  routes.get('/campus-now/push', session, withDatabase, async (req, res) => {
    const status = await campusNow.pushStatus(actor(res));
    noStore(res).json({
      available: status.available,
      registered: status.registered,
    } satisfies CampusPushStatusResponse);
  });

  routes.post(
    '/campus-now/push',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      const device = parse(pushSchema, req.body);
      await campusNow.registerPush(device, actor(res));
      noStore(res).status(204).end();
    },
  );

  routes.post(
    '/campus-now/push/cancel',
    session,
    studentLimit,
    withDatabase,
    async (req, res) => {
      await campusNow.unregisterPush(actor(res));
      noStore(res).status(204).end();
    },
  );

  return routes;
}
