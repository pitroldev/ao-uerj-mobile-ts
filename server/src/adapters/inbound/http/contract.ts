/**
 * O contrato da API (`/aouerj` e `/schedules`): o que o app manda e o que
 * recebe. Só tipos, sem import nenhum, para que o app (React Native) e o
 * servidor (Node) usem o mesmo arquivo. Os nomes dos campos são os dos
 * servidores antigos, que os apps já publicados ainda mandam.
 */

/** Erro de qualquer rota. */
export type ApiError = { error: string; message: string };

/** `GET /portal-status`: o Aluno Online visto daqui, sem dado de aluno. */
export type PortalState = 'up' | 'down' | 'unknown';
export type PortalStatusResponse = {
  state: PortalState;
  /** Desde quando está nesse estado (ISO). */
  since: string | null;
  /** A última consulta ao portal (ISO). */
  checkedAt: string | null;
};

/** `GET /health`: o processo e o banco. */
export type HealthResponse = {
  online: true;
  database: string;
  timestamp: string;
};

/**
 * `GET /status`: a versão no ar e como estão as partes, para consultar (e
 * para a implantação conferir o commit). Sem dado de aluno. Responde 503
 * enquanto o banco não está conectado.
 */
export type StatusResponse = {
  status: 'ok' | 'degraded';
  release: {
    /** O commit implantado (`null` fora da implantação automática). */
    commit: string | null;
    /** A cor da implantação azul/verde. */
    color: 'blue' | 'green' | null;
    startedAt: string;
    uptimeSeconds: number;
  };
  database: string;
  portal: PortalStatusResponse;
  generator: { running: number; queued: number };
  timestamp: string;
};

/** `POST /messages/get`: a conversa de uma turma num período. */
export type MessageThreadRequest = {
  /** Código da disciplina. */
  disciplina: string;
  /** "2026.1". */
  periodo: string;
  turma: string;
};

/** `POST /messages/post`. */
export type PostMessageRequest = MessageThreadRequest & {
  fullName: string;
  message: string;
};

/** Uma mensagem do mural, como o banco a devolve. */
export type MuralMessage = PostMessageRequest & {
  _id: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * `POST /v2/mural/summary`: a lista do mural, uma linha por turma. `since` é a
 * data (ISO) da última mensagem que o aluno viu, que só o aparelho dele sabe;
 * sem ela, nenhuma conta como nova.
 */
export type MuralSummaryRequest = {
  threads: (MessageThreadRequest & { since?: string })[];
};

/** Na ordem do pedido. */
export type MuralSummaryResponse = {
  threads: (MessageThreadRequest & {
    last: MuralMessage | null;
    /** As que o aluno ainda não viu, sem as dele. Para em 100. */
    unread: number;
  })[];
};

/** `GET /docentes`: os nomes, em ordem alfabética. */
export type TeacherListResponse = { docentes: string[] };

/** Uma turma de um docente, como o banco a guarda. */
export type TeacherClass = { turma: string | number; local?: string | null };

/** Um docente da busca, com as disciplinas e turmas que o banco guarda. */
export type Teacher = {
  _id: string;
  docente: string;
  /** Por código de disciplina: o nome e as turmas. */
  disciplinas?: Record<string, { disciplina: string; turmas: TeacherClass[] }>;
  createdAt?: string;
  updatedAt?: string;
};

/** `GET /docentes/:name`: até 50 docentes cujo nome contém o texto. */
export type TeacherSearchResponse = { docentes: Teacher[] };

/**
 * `POST /reportError`. `html` guarda anexos em arquivo no servidor: desde a
 * 2.0 o app manda só um JSON de diagnóstico, nunca a página do portal.
 */
export type ErrorReportRequest = {
  page: string;
  description?: string;
  email?: string;
  html?: string[];
};

/** `POST /suggestions` (apps antigos; o atual não manda). */
export type SuggestionRequest = {
  name: string;
  content: string;
  email?: string;
};

/** A resposta das gravações sem corpo próprio (relato e sugestão). */
export type OkResponse = { status: 'ok' };

/** Um relato na listagem de administração (`GET /reportError`). */
export type ErrorReportRecord = {
  _id: string;
  page: string;
  description?: string;
  email?: string;
  filesID: string[];
  createdAt: string;
  updatedAt: string;
};

export type ErrorReportListResponse = { reports: ErrorReportRecord[] };

/** Uma sugestão na listagem de administração (`GET /suggestions`). */
export type SuggestionRecord = {
  _id: string;
  name: string;
  content: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
};

/** Um horário na semana: dia de 0 a 6 e minutos desde a meia-noite (fim exclusivo). */
export type ScheduleInterval = {
  week_day: number;
  start_time_in_minutes: number;
  end_time_in_minutes: number;
};

/** O que o aluno quer primeiro; a grade com mais disciplinas vem sempre antes. */
export type SchedulePriority =
  | 'MOST_SUBJECTS_POSSIBLE'
  | 'MAX_CREDITS'
  | 'MAX_WORKLOAD'
  | 'MIN_WORKLOAD'
  | 'MAX_DAY_WORKLOAD'
  | 'MIN_DAY_WORKLOAD'
  | 'LIVES_FAR_AWAY'
  | 'MIN_GAPS'
  | 'MANDATORY_CLASSES'
  | 'CRITICAL_FIRST'
  | 'MOST_BLOCKED_FIRST';

/** Uma disciplina do pedido ao gerador. */
export type GeneratorSubject = {
  id: string;
  name: string;
  /** "MANDATORY" conta para `MANDATORY_CLASSES`. */
  type: string;
  credits: number;
  /** A carga horária no período, em horas. */
  total_workload: number;
  prerequisites: string[];
  /** O portal deixa cursá-la em choque de horário. */
  allow_conflict: boolean;
  recomended_period?: number;
  minimum_credits?: number;
  /** Sem estes dois, `CRITICAL_FIRST` e `MOST_BLOCKED_FIRST` não mudam a ordem. */
  criticality?: number;
  blocks?: number;
};

/** Uma turma do pedido ao gerador. */
export type GeneratorClass = {
  /** O número da turma. */
  id: string;
  name: string;
  /** "PREFERRED" ou "REGULAR". */
  type: string;
  teachers: string[];
  vacancies_amount: number;
  subject_id: string;
  schedules: ScheduleInterval[];
  selected_by_user?: boolean;
};

/** `POST /schedules/generate`. */
export type GenerateSchedulesRequest = {
  preferences: {
    min_subject_amount: number;
    max_subject_amount: number;
    priority: SchedulePriority[];
    /** Horários em que o aluno não pode. */
    busy_schedules?: ScheduleInterval[];
    /** Horário de almoço: um trecho livre de `minimum_minutes` dentro da janela, em cada dia com aula. */
    lunch_break?: {
      start_time_in_minutes: number;
      end_time_in_minutes: number;
      minimum_minutes: number;
    };
  };
  classes: GeneratorClass[];
  subjects: GeneratorSubject[];
};

/** Uma turma da grade: a do pedido, com a disciplina junto. */
export type GeneratedClass = GeneratorClass & { subject: GeneratorSubject };

/** Uma grade gerada. */
export type GeneratedScheduleResponse = {
  /** Disciplinas e horários; duas turmas no mesmo horário dão a mesma grade. */
  hash: string;
  /** Na ordem das turmas do pedido. */
  schedule: GeneratedClass[];
  total_week_days: number;
  total_credits: number;
  total_workload: number;
  /** Do servidor antigo; sempre `false` (uma grade abaixo do mínimo não sai). */
  fails: { subject_amount: boolean };
  /** O tempo livre entre as aulas de cada dia, somado na semana. */
  total_gaps_in_minutes: number;
};

/** A resposta de `POST /schedules/generate`: as até 5 melhores, em ordem. */
export type GenerateSchedulesResponse = {
  data: GeneratedScheduleResponse[];
  /** `false` quando o tempo acabou antes de ver todas as combinações. */
  exhaustive: boolean;
};

/** `GET /schedules/health`. */
export type GeneratorHealthResponse = {
  online: true;
  running: number;
  queued: number;
};

/*
 * API v2 (`/aouerj/v2`): as rotas de aluno exigem
 * `Authorization: PrivateToken token="…"` (Privacy Pass, RFC 9577). Sem token
 * válido: 401 `unauthenticated`, com o desafio em `WWW-Authenticate`; sem
 * chave no servidor: 503 `student_access_unavailable`; sem o banco: 503
 * `database_unavailable`.
 */

/** `GET /aouerj/v2/auth` com um token válido (que fica gasto). */
export type StudentAuthResponse = { authenticated: true };

/*
 * A emissão (`/aouerj/v2/tokens`), sem token. Os bytes vão em base64url com
 * o `=` do fim (a entrada aceita sem). Sem chave privada ou sem quem ateste:
 * 503 `token_issuance_unavailable`; a Play Integrity fora do ar: 503
 * `attestation_unavailable`.
 */

/**
 * `GET /aouerj/v2/tokens/challenge`: o desafio (36 bytes, uso único, até
 * `expiresAt`) e a chave com que o app cega os pedidos (o SPKI da RFC 9578).
 */
export type TokenChallengeResponse = {
  challenge: string;
  /** ISO 8601. */
  expiresAt: string;
  tokenKey: string;
};

/**
 * `POST /aouerj/v2/tokens`. O app passa à Play Integrity (pedido standard) o
 * `requestHash` = SHA-256, em hex minúsculo, de "AO UERJ token issuance v1"
 * (ASCII), do desafio, da instalação e dos pedidos, nessa ordem.
 */
export type TokenIssuanceRequest = {
  challenge: string;
  /** 32 bytes ao acaso, criados uma vez por instalação. */
  installation: string;
  /** O token da Play Integrity sobre o `requestHash`. */
  integrityToken: string;
  /** Os TokenRequest da RFC 9578 (259 bytes cada), até o tamanho do lote. */
  tokenRequests: string[];
};

/**
 * A resposta do lote: as assinaturas cegas (256 bytes cada), na ordem dos
 * pedidos. Recusas: 403 `invalid_challenge` (pedir outro desafio), 403
 * `attestation_failed`, 422 `invalid_token_request` (cegar com a `tokenKey`
 * do desafio) e 429 `issuance_limit_reached`, com `Retry-After`.
 */
export type TokenIssuanceResponse = {
  tokenKey: string;
  tokenResponses: string[];
};

/*
 * A Companhia agora (`/aouerj/v2/companion`). O servidor não sabe quem é
 * ninguém: abrir, entrar e denunciar de fora gastam um token de aluno; a
 * lista pede o passe de aluno (`X-Student-Pass`, uma hora de leituras por
 * token); dentro da chamada, a chave de membro (`X-Member-Key`) que a
 * entrada devolveu, que vale só nela. Os horários vão em ISO 8601. Sair
 * (`POST …/calls/:id/leave`, com a chave) responde `OkResponse`; quem
 * chamou e sai encerra a chamada para todos.
 *
 * Quem chamou tira alguém com `POST …/calls/:id/members/:ref/remove` (com a
 * chave de quem chamou), que responde `CompanionCallResponse`; o `ref` é o
 * apelido que só os membros veem.
 *
 * Erros: 404 `call_not_found` (acabou, saiu do ar ou nunca existiu), 403
 * `not_a_member`, 403 `removed_from_call` (quem chamou tirou esta pessoa),
 * 403 `not_the_host`, 404 `member_not_found`, 409 `cannot_remove_host`, 409
 * `call_full`, `call_closed` ou `call_ended`, 422 `note_not_allowed`
 * (telefone, @ ou link no recado), 401 `invalid_pass` (passe vencido: pedir
 * outro), 429 `rate_limited` e 503 `companion_full` (o teto do campus).
 */

export type CompanionKind = 'lunch' | 'home';
export type CompanionSpot = 'ru' | 'lago' | 'concha' | 'portao-1' | 'portao-5';
export type CompanionDestination = 'metro' | 'trem' | 'onibus';
export type CompanionPhrase = 'on_my_way' | 'at_spot' | 'late' | 'home_safe';
export type CompanionReportReason = 'harassment' | 'strange' | 'spam' | 'other';

/** `POST /aouerj/v2/companion/pass`, com um token: o passe (36 bytes, base64url). */
export type StudentPassResponse = { pass: string; expiresAt: string };

/** Uma chamada como quem está fora a vê: o primeiro nome de quem chamou e quantos vão. */
export type CompanionCall = {
  id: string;
  kind: CompanionKind;
  at: string;
  spot: CompanionSpot;
  destination: CompanionDestination | null;
  note: string;
  host: string;
  going: number;
  capacity: number;
  /** Depois disso, ninguém mais entra. */
  listedUntil: string;
  /** Quando some de vez. */
  expiresAt: string;
};

/**
 * `GET /aouerj/v2/companion/calls`, com o passe. `watching`: quantos alunos
 * olharam a lista nos últimos 15 minutos, contando quem pergunta.
 */
export type CompanionCallListResponse = {
  calls: CompanionCall[];
  watching: number;
};

/** A chamada como quem está dentro a vê. */
export type CompanionMemberCall = CompanionCall & {
  endedAt: string | null;
  /** `ref`: o apelido do membro na chamada, para quem chamou tirá-lo. */
  members: { ref: string; name: string; host: boolean; you: boolean }[];
  feed: {
    name: string;
    phrase: CompanionPhrase;
    at: string;
    you: boolean;
  }[];
};

/** `POST /aouerj/v2/companion/calls`, com um token. */
export type OpenCompanionCallRequest = {
  kind: CompanionKind;
  at: string;
  spot: CompanionSpot;
  /** Só na volta (`home`). */
  destination?: CompanionDestination | null;
  note?: string;
  capacity: number;
  /** O primeiro nome, uma palavra só. */
  name: string;
};

/** `POST /aouerj/v2/companion/calls/:id/members`, com um token. */
export type JoinCompanionCallRequest = { name: string };

/**
 * A resposta de abrir e de entrar: a chamada e a chave de membro (32 bytes,
 * base64url), que o app guarda e manda em `X-Member-Key`.
 */
export type CompanionMembershipResponse = {
  call: CompanionMemberCall;
  memberKey: string;
};

/** `GET /aouerj/v2/companion/calls/:id`, com a chave de membro. */
export type CompanionCallResponse = { call: CompanionMemberCall };

/** `POST /aouerj/v2/companion/calls/:id/phrases`, com a chave de membro. */
export type CompanionPhraseRequest = { phrase: CompanionPhrase };

/**
 * `POST /aouerj/v2/companion/calls/:id/reports`: com a chave de membro (conta
 * uma vez por membro) ou, de fora, com um token. Responde `OkResponse`.
 * Assédio denunciado de dentro tira a chamada do ar na hora; outro motivo,
 * com duas pessoas de dentro. A denúncia de fora vai só para a moderação.
 */
export type CompanionReportRequest = { reason: CompanionReportReason };

/*
 * "Me avise se abrirem" (v2, sessão de aluno): com a lista vazia, o iPhone
 * pede um push para a janela livre do aluno, em vez de abrir a própria mesa.
 * Um pedido por aluno; o novo fica no lugar do antigo. Quando aparece na
 * lista uma chamada do tipo, com o horário até `until`, com vaga, que o aluno
 * não via (`seen`) e em que ele não está, sai um push só, e o pedido acaba.
 * O Android não usa: lá, uma tarefa do aparelho lê a lista.
 *
 * - `GET /aouerj/v2/companion/watch` → `CompanionWatchStatusResponse`.
 * - `POST /aouerj/v2/companion/watch` com `PutCompanionWatchRequest` →
 *   `CompanionWatchResponse`.
 * - `POST /aouerj/v2/companion/watch/cancel` (corpo `{}`) → 204, com ou sem
 *   pedido.
 *
 * Erros: 401 `session_required`, 400 `invalid_request`, 400
 * `invalid_window` (`until` no passado ou mais de 24 horas à frente), 503
 * `push_unavailable` (o servidor está sem a chave do APNs) e 429
 * `rate_limited`.
 *
 * O push: título "Abriram uma mesa no seu intervalo" (ou "Abriram um grupo
 * para voltar"), `thread-id` `companion`, `apns-collapse-id`
 * `companion-watch` e, fora do `aps`, `"target": "companion"`.
 */

/** O pedido como o aluno o vê. */
export type CompanionWatchView = { kind: CompanionKind; until: string };

/** `available`: o servidor manda o push (tem a chave do APNs). */
export type CompanionWatchStatusResponse = {
  available: boolean;
  watch: CompanionWatchView | null;
};

/** O corpo de `POST /aouerj/v2/companion/watch`. */
export type PutCompanionWatchRequest = {
  kind: CompanionKind;
  /** ISO 8601, de agora até 24 horas à frente. */
  until: string;
  /** Os ids das chamadas que o aluno via (até 50): não viram aviso. */
  seen: string[];
  /** O token do APNs do aparelho, em hexadecimal. */
  push: { platform: 'ios'; token: string };
};

export type CompanionWatchResponse = { watch: CompanionWatchView };

/** GET e POST /aouerj/v2/companion/departure. Só o próprio pedido, com a sessão. */
export type DepartureRoute = 'station' | 'bus';
export type DepartureReply = 'yes' | 'no' | 'skip';
export type DepartureRequest =
  | {
      action: 'accept';
      route: DepartureRoute;
      at: string;
      name: string;
      replace?: string;
    }
  | { action: 'cancel' | 'leave'; request: string }
  | { action: 'say'; request: string; phrase: CompanionPhrase }
  | { action: 'answer'; request: string; reply: DepartureReply }
  | { action: 'block'; request: string; ref: string }
  | { action: 'report'; request: string; reason: CompanionReportReason }
  | { action: 'notify'; request: string; token: string | null };
export type DepartureResponse = {
  pushAvailable: boolean;
  departure: {
    request: string;
    route: DepartureRoute;
    at: string;
    name: string;
    phase: 'waiting' | 'formed' | 'expired' | 'ended' | 'feedback' | 'done';
    signal: string | null;
    members: {
      ref: string;
      name: string;
      you: boolean;
      phrase: CompanionPhrase | null;
    }[];
    reply: DepartureReply | null;
    notifying: boolean;
  } | null;
};
/** POST /aouerj/v2/companion/departure/events, sem texto livre nem identificador do grupo. */
export type DepartureEventRequest = {
  event:
    | 'seen'
    | 'adjusted'
    | 'declined'
    | 'failed'
    | 'company'
    | 'time'
    | 'route'
    | 'alone'
    | 'known'
    | 'other';
};

/* ------------------------------------------- Agora no campus (v2, sessão) */

/*
 * Agora no campus (`/aouerj/v2/campus-now`), só com a sessão de aluno
 * (`Authorization: Student …`): avisos curtos dos alunos sobre o campus
 * (elevadores, fila do bandejão, luz e ar, internet, banheiros, acesso) que
 * somem sozinhos. Não há texto livre: o tipo, a situação e o lugar vêm de
 * listas fechadas. Os outros alunos não veem quem avisou; a moderação vê.
 * Os horários vão em ISO 8601.
 *
 * Os caminhos abaixo são os do Maracanã. São Gonçalo tem os dele, com os
 * mesmos corpos e respostas: `GET /aouerj/v2/campus-now/sao-goncalo` (sem
 * `live`), `POST …/sao-goncalo/notices`, `GET …/sao-goncalo/you` e `GET
 * …/sao-goncalo/community`. Lá só valem `ru`, `power`, `internet` e
 * `restroom`, e o lugar é o bandejão, um bloco (A, B ou C) ou o campus
 * todo. Responder, agradecer, denunciar e `seen` usam o id do aviso, que
 * vale nos dois. Um servidor sem São Gonçalo responde 404 `not_found` a
 * esses caminhos.
 *
 * Um aviso nasce "novo" e passa a valer para todos (`confirmed`) com a
 * primeira confirmação de outro aluno ou, direto, se quem avisou tem nível 3
 * ou mais. Cada "Continua" empurra o fim; três "Acabou" encerram antes, e o
 * "Acabou" de quem avisou encerra na hora. Três denúncias ("Não é verdade")
 * tiram o aviso do ar. Um aviso igual a um que já vale (mesmo tipo,
 * situação e lugar) vira a confirmação dele; uma situação nova no mesmo
 * lugar (a fila que cresceu) encerra a anterior.
 *
 * Erros: 404 `notice_not_found` (acabou, saiu do ar ou nunca existiu), 403
 * `own_notice` (o próprio aviso não se confirma, agradece nem denuncia), 409
 * `already_answered` (o aluno já respondeu; de "Continua" ainda dá para ir a
 * "Acabou"), 422 `invalid_place` (o lugar não serve para a situação), 429
 * `notice_limit_reached` (o teto de avisos do dia por aluno), 429
 * `rate_limited` e 503 `campus_full` (avisos demais valendo ao mesmo tempo).
 */

export type CampusNoticeKind =
  'elevators' | 'ru' | 'power' | 'internet' | 'restroom' | 'access';

/**
 * A situação, que vale dentro do tipo: `elevators` short_queue, long_queue,
 * stopped; `ru` short_queue, long_queue, closed; `power` no_power, no_ac,
 * no_outlets; `internet` wifi_down, wifi_slow; `restroom` no_water, closed,
 * no_paper; `access` gate_closed, ramp_closed, room_locked.
 */
export type CampusNoticeStatus =
  | 'no_queue'
  | 'short_queue'
  | 'long_queue'
  | 'stopped'
  | 'closed'
  | 'no_power'
  | 'no_ac'
  | 'no_outlets'
  | 'wifi_down'
  | 'wifi_slow'
  | 'no_water'
  | 'no_paper'
  | 'gate_closed'
  | 'ramp_closed'
  | 'room_locked';

export type CampusBlock = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
/** `SE` (subsolo, só no F), `T` (térreo) ou o andar, de 1 a 12. */
export type CampusFloor = string;
/** Os portões do atlas do Mapa. */
export type CampusGate =
  | 'portao-metro'
  | 'portao-leste'
  | 'portao-sudeste'
  | 'portao-sfx'
  | 'portao-oeste'
  | 'portao-radial';

/** De qual campus é o aviso. */
export type CampusNoticeCampus = 'maracana' | 'sao-goncalo';

/**
 * Onde: o hall dos elevadores (no bloco C), o bandejão, um portão, um andar
 * de um bloco ou uma sala (o código, como na grade: "6019"). Cada situação
 * pede um tipo de lugar: `elevators` o hall; `ru` o bandejão; `power`,
 * `internet`, `restroom` e `ramp_closed` um andar; `gate_closed` um portão;
 * `room_locked` uma sala. Em São Gonçalo, `power`, `internet` e `restroom`
 * pedem um bloco (`block`) ou o campus todo (`campus`).
 */
export type CampusPlace =
  | { type: 'elevators' }
  | { type: 'ru' }
  | { type: 'gate'; gate: CampusGate }
  | { type: 'floor'; block: CampusBlock; floor: CampusFloor }
  | { type: 'room'; block: CampusBlock; floor: CampusFloor; room: string }
  | { type: 'block'; block: CampusBlock }
  | { type: 'campus' };

/** `active` na lista; os outros só nos avisos do próprio aluno. */
export type CampusNoticeState = 'active' | 'ended' | 'expired' | 'removed';

export type CampusNotice = {
  id: string;
  campus: CampusNoticeCampus;
  kind: CampusNoticeKind;
  status: CampusNoticeStatus;
  place: CampusPlace;
  createdAt: string;
  lastConfirmedAt?: string | null;
  /** Quando some sozinho (cada "Continua" empurra). */
  expiresAt: string;
  state: CampusNoticeState;
  /** Quantos outros alunos disseram "Continua". */
  confirmations: number;
  /** Quantos disseram "Acabou" (três encerram). */
  ends: number;
  /** Vale para todos: alguém confirmou ou quem avisou tem nível 3 ou mais. */
  confirmed: boolean;
  /** O nível de quem avisou, quando é 3 ou mais (o selo); senão `null`. */
  level: number | null;
  /** De quem pergunta: o aviso é dele. */
  mine: boolean;
  /** De quem pergunta: o que respondeu. */
  answer: 'confirm' | 'end' | null;
  thanked: boolean;
  flagged: boolean;
  /** Só no aviso do próprio aluno: quantos viram e quantos agradeceram. */
  views: number | null;
  thanks: number | null;
};

/**
 * Os pontos de quem pergunta: o nível, a partir de quantos pontos ele vale e
 * a partir de quantos vem o próximo (`null` no último).
 */
export type CampusStanding = {
  points: number;
  level: number;
  levelAt: number;
  nextLevelAt: number | null;
};

/** O que uma ação rendeu: os pontos de agora e quantos ela deu. */
export type CampusEarned = CampusStanding & { earned: number };

/**
 * `GET /aouerj/v2/campus-now`: os avisos que valem agora (os novos também),
 * do mais novo ao mais antigo; quantos alunos avisaram ou responderam hoje
 * (dia de São Paulo, os dois campi juntos); e os pontos de quem pergunta.
 */
export type CampusNowResponse = {
  live?: CampusLive;
  notices: CampusNotice[];
  helpersToday: number;
  you: CampusStanding;
};

/** Datas destes recursos temporários são milissegundos Unix. */
export type CampusInterest = {
  id: string;
  source: string;
  reason: 'request' | 'queue' | 'elevators' | 'power' | 'gate';
  label: string;
  startedAt: number;
  expiresAt: number;
  answeredAt: number | null;
  message: string | null;
  noticeId: string | null;
};
export type CampusLive = { requesters: number; watches: CampusInterest[] };
export type WaitCommand = 'start' | 'finish' | 'cancel' | 'withdraw';
export type WaitSummary = {
  startedAt: number | null;
  finishedAt: number | null;
  estimate: { low: number; high: number; samples: number } | null;
  history: Array<{
    weekday: number;
    minute: number;
    minutes: number;
    samples: number;
  }>;
};
export type CampusWatchRequest = { source: string; enabled: boolean };
export type CampusWaitRequest = { command: WaitCommand };

/** `POST /aouerj/v2/campus-now/notices`. */
export type CampusNoticeRequest = {
  kind: CampusNoticeKind;
  status: CampusNoticeStatus;
  place: CampusPlace;
};

/**
 * A resposta de avisar (201): o aviso e os pontos. `merged`: já havia um
 * igual valendo, e o pedido virou a confirmação dele (ou nada, se o aviso é
 * de quem pediu ou se ele já tinha respondido). `replaced`: o aviso do mesmo
 * lugar com outra situação, que este encerrou.
 */
export type CampusNoticeResultResponse = {
  notice: CampusNotice;
  merged: boolean;
  replaced: string | null;
  you: CampusEarned;
};

/**
 * `POST /aouerj/v2/campus-now/notices/:id/answer`: "Continua" (`confirm`) ou
 * "Acabou" (`end`). O `end` de quem avisou encerra o aviso na hora ("Já
 * resolveu"). Os pontos vêm só da primeira resposta de cada aviso.
 */
export type CampusAnswerRequest = { answer: 'confirm' | 'end' };

/** A resposta de responder e de agradecer. */
export type CampusNoticeResponse = { notice: CampusNotice; you: CampusEarned };

/*
 * `POST /aouerj/v2/campus-now/notices/:id/thanks` (o "Valeu", uma vez por
 * aluno, responde `CampusNoticeResponse`) e `…/flag` ("Não é verdade", uma
 * vez por aluno, responde `OkResponse`), sem corpo.
 */

/**
 * `POST /aouerj/v2/campus-now/seen`: os avisos que apareceram na tela de
 * quem pede (até 50), para "quantos viram". Conta uma vez por aluno e
 * aviso; os dele não contam. Responde `OkResponse`.
 */
export type CampusSeenRequest = { ids: string[] };

/**
 * `GET /aouerj/v2/campus-now/you`: os pontos, as contagens de sempre (para
 * as conquistas), a semana (de segunda até agora) e os avisos do aluno de
 * hoje, do mais novo ao mais antigo, em qualquer estado.
 */
export type CampusYouResponse = {
  you: CampusStanding;
  counts: {
    notices: number;
    answers: number;
    confirmedNotices: number;
    thanksReceived: number;
    viewsReceived: number;
  };
  week: { notices: number; views: number; thanks: number };
  today: CampusNotice[];
};

/** Um problema que se repete no mês: o tipo, a situação e a área. */
export type CampusProblem = {
  kind: CampusNoticeKind;
  status: CampusNoticeStatus;
  /** O bloco (andar e sala) ou o portão; `null` no hall e no bandejão. */
  block: CampusBlock | null;
  gate: CampusGate | null;
  /** Em quantos dias houve aviso confirmado. */
  days: number;
  notices: number;
  /** A média, em minutos, do aviso até o fim; `null` sem nenhum encerrado. */
  minutesToEnd: number | null;
  /** Até duas horas do dia (0 a 23) com mais avisos, da mais cheia. */
  peakHours: number[];
};

/**
 * `GET /aouerj/v2/campus-now/community?month=AAAA-MM` (o mês de agora ou o
 * anterior; sem `month`, o de agora): o campus somado, sem ninguém. A
 * semana é de segunda até agora; o mês conta só avisos confirmados e traz
 * os seis problemas que mais se repetem (por dias, depois por avisos).
 * `weekdays`: os dias de segunda a sexta do mês até hoje.
 */
export type CampusCommunityResponse = {
  week: {
    from: string;
    notices: number;
    answers: number;
    views: number;
    minutesToEnd: number | null;
  };
  month: {
    month: string;
    weekdays: number;
    notices: number;
    problems: CampusProblem[];
  };
};

/*
 * O Agora no campus em segundo plano no iPhone, que não roda nada a cada 15
 * minutos como o Android:
 * - `GET /aouerj/v2/campus-now/push` → `CampusPushStatusResponse`.
 * - `POST /aouerj/v2/campus-now/push` com `RegisterCampusPushRequest` → 204:
 *   registra (ou troca) o iPhone do aluno, por 30 dias (o app registra de
 *   novo a cada abertura). Um por aluno e um dono por token.
 * - `POST /aouerj/v2/campus-now/push/cancel` com `{}` → 204 (sem registro
 *   também).
 *
 * Com o iPhone registrado, quem avisou recebe por push o aviso confirmado, o
 * "quantos agradeceram" quando o aviso acaba e o nível novo, nas palavras do
 * app, com `"target": "campus"` fora do `aps`. Enquanto houver aviso
 * confirmado, o servidor acorda o app no máximo a cada meia hora, com um push
 * silencioso (`{"aps":{"content-available":1},"campus":"wake"}`), para o
 * celular perguntar "ainda está lá?" pela grade dele. Das 22h às 7h, nada.
 *
 * Erros: 400 `invalid_request` (o corpo fora do formato) e 503
 * `push_unavailable` (o servidor sem a chave do APNs).
 */

/** `available`: o servidor manda push; `registered`: este aluno tem um iPhone registrado. */
export type CampusPushStatusResponse = {
  available: boolean;
  registered: boolean;
};

export type RegisterCampusPushRequest = {
  platform: 'ios';
  /** O token do APNs do aparelho, em hex (de 64 a 200 dígitos). */
  token: string;
};

/*
 * Os avisos do portal no iPhone, que não testa o portal a cada 15 minutos
 * nem roda a verificação na hora certa como o Android. O servidor testa o
 * portal sozinho e nunca tem a senha do aluno.
 *
 * "Avisar quando voltar":
 * - `GET /aouerj/v2/portal/return-alert` → `PortalReturnAlertStatusResponse`.
 * - `POST /aouerj/v2/portal/return-alert` com `RequestPortalReturnAlertRequest`
 *   → 204: um pedido por aluno (o novo fica no lugar), por 3 dias. O
 *   primeiro teste do portal no ar depois do pedido manda o aviso com alerta
 *   (das 22h às 7h, espera) e apaga o pedido.
 * - `POST /aouerj/v2/portal/return-alert/cancel` com `{}` → 204.
 *
 * O cutucão da verificação no portal:
 * - `GET /aouerj/v2/portal/push` → `PortalPushStatusResponse`.
 * - `POST /aouerj/v2/portal/push` com `RegisterPortalPushRequest` → 204:
 *   registra (ou troca) o iPhone do aluno por 7 dias (o app registra de novo
 *   a cada abertura). Um por aluno e um dono por token. Das 7h às 22h, um
 *   push silencioso (`{"aps":{"content-available":1},"portal":"wake"}`) a
 *   cada 4 horas acorda o app para a verificação.
 * - `POST /aouerj/v2/portal/push/cancel` com `{}` → 204.
 *
 * Erros: 400 `invalid_request` (o corpo fora do formato) e 503
 * `push_unavailable` (sem a chave do APNs; no "Avisar quando voltar",
 * também com o monitor do portal desligado).
 */

/** `available`: o servidor avisa quando o portal volta; `requested`: este aluno pediu. */
export type PortalReturnAlertStatusResponse = {
  available: boolean;
  requested: boolean;
};

export type RequestPortalReturnAlertRequest = {
  platform: 'ios';
  /** O token do APNs do aparelho, em hex (de 64 a 200 dígitos). */
  token: string;
};

/** `available`: o servidor manda push; `registered`: este aluno tem um iPhone registrado. */
export type PortalPushStatusResponse = {
  available: boolean;
  registered: boolean;
};

export type RegisterPortalPushRequest = {
  platform: 'ios';
  /** O token do APNs do aparelho, em hex (de 64 a 200 dígitos). */
  token: string;
};

/* ----------------------------------------------- aviso de vaga (v2, sessão) */

/*
 * O aviso de vaga (`/aouerj/v2/seat-alerts`), só com a sessão de aluno: quem
 * espera uma turma lotada sabe quando abre uma vaga. O servidor não entra no
 * Aluno Online: os celulares leem a página da disciplina e mandam os números.
 *
 * - `GET /aouerj/v2/seat-alerts` → `SeatAlertsResponse`. O app lê ao abrir
 *   uma disciplina, para saber se alguém a espera (`watched`).
 * - `POST /aouerj/v2/seat-alerts` com `SeatAlertRequest` →
 *   `SeatAlertsResponse`: liga (ou renova) o aviso de uma turma por 14 dias.
 * - `POST /aouerj/v2/seat-alerts/cancel` com `CancelSeatAlertRequest` →
 *   `SeatAlertsResponse` (sem o aviso também).
 * - `POST /aouerj/v2/seat-alerts/leave` com `{}` → 204: a saída da conta apaga
 *   todos os do aluno.
 * - `POST /aouerj/v2/seat-alerts/device` com `SeatAlertDeviceRequest` → 204:
 *   o token do iPhone de quem já tem avisos (o app manda a cada abertura).
 * - `POST /aouerj/v2/seat-alerts/readings` com `SeatReadingRequest` →
 *   `SeatAlertsResponse`: as vagas que o app acabou de ler. Só conta para uma
 *   disciplina de `watched`, e não fica guardado quem leu.
 * - `POST /aouerj/v2/seat-alerts/turn` com `SeatTurnRequest` →
 *   `SeatTurnResponse`: a rodada em segundo plano de quem espera. Com `read`,
 *   o servidor diz quais disciplinas é a vez deste celular ler (até 3), uma
 *   vez a cada 10 minutos por disciplina e nenhuma com o portal fora do ar.
 *
 * No Android, o celular pergunta e monta o aviso. No iPhone, o servidor manda
 * por push, nas palavras do app, com `"target": "subject:<código>"` fora do
 * `aps`; sem ninguém ler há meia hora, acorda um dos que esperam com o
 * silencioso `{"aps":{"content-available":1},"portal":"wake"}`. Das 22h às 7h,
 * nada. Cada vaga avisa uma vez; se lotar e abrir de novo, avisa de novo.
 *
 * Erros: 400 `invalid_request` (o corpo fora do formato), 409
 * `seat_alert_limit` (10 avisos ligados), 429 `rate_limited` e 503
 * `push_unavailable` (um iPhone sem a chave do APNs no servidor).
 */

/** As vagas de uma turma, como estão na página da disciplina. */
export type ClassSeats = {
  class: number;
  /** Oferecidas. */
  available: number;
  /** Ocupadas. */
  taken: number;
};

export type SeatAlert = {
  /** O código do AO sem a unidade ("1388"). */
  subject: string;
  name: string;
  class: number;
  /** ISO 8601. */
  expiresAt: string;
  /** A última leitura da turma; `null`: ninguém leu ainda. */
  seats: {
    available: number;
    taken: number;
    /** ISO 8601. */
    readAt: string;
    /**
     * Desde quando há vaga (ISO 8601), a mesma hora enquanto ela durar.
     * `null`: lotada, ou lida há mais de uma hora.
     */
    openedAt: string | null;
  } | null;
};

export type SeatAlertsResponse = {
  /** Os deste aluno, do mais novo ao mais antigo. */
  alerts: SeatAlert[];
  /** As disciplinas que alguém espera; o app só manda a leitura destas. */
  watched: string[];
};

export type SeatAlertDeviceRequest = {
  platform: 'ios';
  /** O token do APNs do aparelho, em hex (de 64 a 200 dígitos). */
  token: string;
};

export type SeatAlertRequest = {
  subject: string;
  /** O nome da disciplina, para o texto do aviso (até 120 caracteres). */
  name: string;
  class: number;
  /** Só no iPhone, que recebe por push. */
  device?: SeatAlertDeviceRequest;
};

export type CancelSeatAlertRequest = { subject: string; class: number };

export type SeatReadingRequest = {
  subject: string;
  /** Todas as turmas da página (até 200). */
  classes: ClassSeats[];
  /** Lida com o app na tela: a vaga que o aluno já viu não vira aviso. */
  seen: boolean;
};

/** `read`: este celular pode entrar no portal agora. */
export type SeatTurnRequest = { read: boolean };

export type SeatTurnResponse = SeatAlertsResponse & {
  /** As disciplinas que este celular lê agora, em até 3 minutos. */
  read: string[];
};

/* --------------------------------------------- salas da turma (v2, sessão) */

/*
 * As salas que a turma anota (`/aouerj/v2/rooms`), só com a sessão de aluno:
 * o Aluno Online nem sempre informa a sala, e quem a viu conta para os
 * colegas. Nenhuma resposta diz quem anotou.
 *
 * - `GET /aouerj/v2/rooms?term=2026.2` → `RoomsResponse`: a lista do período
 *   inteiro. O app procura as turmas do aluno nela, então ler não diz quais
 *   são. Um período que não é o de agora vem vazio.
 * - `POST /aouerj/v2/rooms` com `RoomAnswersRequest` → 204: anota, confirma
 *   (a mesma sala de um colega), corrige ou, sem trechos, retira. Cada aluno
 *   tem uma resposta por aula da semana.
 *
 * Só vai sala com número (até 40 caracteres, sem contato nem link), até três
 * por aula. Tudo se apaga em `until`, o último dia de aula do período.
 *
 * Erros: 400 `invalid_request`, 409 `room_limit` (60 aulas no período) e 429
 * `rate_limited`.
 */

/** Um trecho da aula: a partir de `from`, nestas salas. */
export type RoomSegment = {
  /** Minutos desde 0h: o início da aula ou de um tempo dela. */
  from: number;
  /** Uma sala; duas ou três quando varia sem hora certa. */
  rooms: string[];
};

/** Uma aula da semana de uma turma. */
export type RoomClassDay = {
  /** O código do AO sem a unidade ("1388"). */
  subject: string;
  class: number;
  /** 1 = segunda … 7 = domingo. */
  day: number;
  /** O início da aula, em minutos desde 0h. */
  start: number;
};

export type RoomOption = {
  /**
   * Em ordem. Se o primeiro começa depois da aula, a sala do começo não foi
   * informada.
   */
  segments: RoomSegment[];
  /** Quantos colegas disseram o mesmo, sem contar este aluno. */
  others: number;
  /** É a resposta deste aluno. */
  mine: boolean;
};

export type RoomDay = RoomClassDay & {
  /** As mais dadas primeiro: até três, e a deste aluno. */
  options: RoomOption[];
};

export type RoomsResponse = { days: RoomDay[] };

export type RoomAnswersRequest = {
  /** "2026.2". */
  term: string;
  /** O último dia de aula do período ("AAAA-MM-DD"), se o app sabe. */
  until?: string;
  /** De 1 a 60 aulas. Sem trechos, a resposta daquela aula é retirada. */
  answers: (RoomClassDay & { segments: RoomSegment[] })[];
};

/* --------------------------------------------- identificação do aluno (v2) */

/** `GET /aouerj/v2/students/challenge`: o desafio de entrada (uso único, 5 min). */
export type StudentChallengeResponse = {
  challenge: string;
  /** ISO 8601. */
  expiresAt: string;
};

/**
 * `POST /aouerj/v2/students/session`. O `requestHash` é o SHA-256 de "AO UERJ
 * student session v1", do desafio, da instalação e, com o tamanho (u16) na
 * frente de cada um, da matrícula e do nome, em UTF-8. Bytes em base64url. O
 * servidor tira os espaços das pontas dos dois antes do hash: mande-os já
 * assim.
 *
 * Vai uma atestação só, conforme o aparelho (as duas, ou nenhuma, é 400
 * `invalid_request`):
 * - Android: `integrityToken`, o token da Play Integrity (pedido standard)
 *   sobre o `requestHash` em hex;
 * - iPhone: `appAttest`, uma chave nova do App Attest atestada com os 32
 *   bytes do `requestHash` como `clientDataHash` (os bytes, não o hex). Sem o
 *   App ID da Apple configurado no servidor, a resposta é 503
 *   `student_identity_unavailable`, e o Android segue entrando.
 *
 * Uma atestação recusada é 403 `attestation_failed` nos dois.
 */
export type StudentSessionRequest = {
  challenge: string;
  installation: string;
  /** Android: o token da Play Integrity. */
  integrityToken?: string;
  /** iPhone: o App Attest (`DCAppAttestService`), em base64 padrão. */
  appAttest?: StudentAppAttest;
  /** A matrícula do login no Aluno Online (só os dígitos). */
  matricula: string;
  /**
   * O nome como o Aluno Online mostra, em NFC e com os espaços de dentro
   * juntados num só (o servidor guarda assim).
   */
  name: string;
};

/**
 * O App Attest do iPhone: o id da chave (`generateKey`) e o objeto de
 * atestação (`attestKey`, CBOR), os dois em base64 padrão, com o `=` do fim e
 * sem quebra de linha (o `base64EncodedString()` sem opções).
 */
export type StudentAppAttest = {
  /** Como o `generateKey` devolve: o SHA-256 da chave pública (32 bytes). */
  keyId: string;
  /** O objeto do `attestKey`, até 32 768 caracteres (ele tem uns 5 KB). */
  attestation: string;
};

/**
 * A resposta da entrada (201): a sessão (32 bytes, base64url), que vale 30
 * dias sem uso e vai em `Authorization: Student <sessão>`.
 */
export type StudentSessionResponse = {
  session: string;
  expiresAt: string;
  student: { id: string };
};

/** O 403 de quem está banido, na entrada e em qualquer rota de aluno. */
export type StudentBannedError = ApiError & {
  error: 'student_banned';
  /** Até quando (ISO 8601); `null` é para sempre. */
  until: string | null;
  reason: string;
};

/** `POST /aouerj/v2/reports`, com a sessão: o relato sem e-mail (o aluno é conhecido). */
export type StudentErrorReportRequest = Omit<ErrorReportRequest, 'email'>;

/*
 * As sugestões do app ("Sugerir uma ideia"), com a sessão. A moderação olha
 * cada uma antes de publicar como issue no GitHub (público, sem nada de quem
 * mandou); o estado do issue volta para "Minhas sugestões".
 */

/** Onde no app a ideia mexe. */
export type IdeaArea =
  | 'home'
  | 'schedule'
  | 'grades'
  | 'rid'
  | 'subjects'
  | 'generator'
  | 'companion'
  | 'campus'
  | 'map'
  | 'mural'
  | 'other';

/**
 * `received`: esperando a moderação; `not_published`: ela não publicou;
 * `open`: no GitHub; `planned` e `in_progress`: as etiquetas do issue;
 * `done`: fechado como feito; `closed`: fechado sem fazer.
 */
export type IdeaStatus =
  | 'received'
  | 'not_published'
  | 'open'
  | 'planned'
  | 'in_progress'
  | 'done'
  | 'closed';

/** Uma sugestão do aluno: a que ele mandou (`sent`) ou o pedido que somou (`joined`). */
export type MyIdea = {
  id: string;
  kind: 'sent' | 'joined';
  title: string;
  /** `null` nos pedidos somados. */
  area: IdeaArea | null;
  createdAt: string;
  status: IdeaStatus;
  issue: { number: number; url: string } | null;
  /** Quantos pediram: os alunos pelo app e os 👍 no GitHub. */
  requests: number;
};

/** `GET /aouerj/v2/ideas`: as do aluno, as mais novas primeiro. */
export type MyIdeasResponse = {
  ideas: MyIdea[];
  /** Quantas o aluno ainda pode mandar hoje. */
  remainingToday: number;
};

/** `POST /aouerj/v2/ideas/similar`: o título e o problema, para achar as parecidas. */
export type SimilarIdeasRequest = { text: string };

export type SimilarIdea = {
  number: number;
  title: string;
  url: string;
  status: Exclude<IdeaStatus, 'received' | 'not_published'>;
  requests: number;
};

export type SimilarIdeasResponse = { similar: SimilarIdea[] };

/**
 * `POST /aouerj/v2/ideas` (201). Recusas: 400 `invalid_request` (tamanhos),
 * 422 `idea_contact` (telefone, e-mail, @ ou link), 429 `idea_limit` (três
 * por dia).
 */
export type NewIdeaRequest = {
  /** De 4 a 80 letras. */
  title: string;
  area: IdeaArea;
  /** De 10 a 1000 letras. */
  problem: string;
  /** Até 1000 letras; opcional. */
  idea?: string;
  /** "O Aluno Online já faz isso?" */
  portal: 'yes_bad' | 'no' | 'unknown';
  appVersion: string;
  platform: 'android' | 'ios';
  /** Os issues parecidos que o app mostrou e o aluno seguiu mesmo assim (até 5). */
  seenSimilar?: number[];
};

export type IdeaResponse = { idea: MyIdea };

/**
 * `POST /aouerj/v2/ideas/votes` (200): soma o pedido do aluno a um issue de
 * sugestão aberto (uma vez por aluno). 404 `issue_not_found` se fechou.
 */
export type IdeaVoteRequest = { issue: number };
