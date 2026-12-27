import type {
  AcademicTerm,
  TermBreak,
} from '@root/modules/academics/domain/rules/term';
import { isCampusId } from '@root/modules/campus/domain/campus';
import {
  MEAL_NAMES,
  type Meal,
  type Restaurant,
} from '@root/modules/campus/domain/restaurants';

/**
 * Aviso remoto (config/app-status.json, servido pelo GitHub). Versão 1 do
 * esquema; campos novos opcionais não mudam a versão, e um documento com outra
 * versão é ignorado inteiro.
 *
 * O arquivo é público e não tem assinatura: quem conseguir escrever na main
 * (ou tomar o nome da conta no GitHub) publica para todos os apps instalados.
 * Por isso a validação limita o estrago: links só para os destinos de
 * `LINK_DESTINATIONS`, texto sem endereços nem pedido de senha, listas com
 * tamanho máximo.
 */
const APP_STATUS_SCHEMA_VERSION = 1;

export type NoticeLevel = 'info' | 'warning' | 'critical';
type AppPlatform = 'android' | 'ios';

export type RemoteNotice = {
  id: string;
  level: NoticeLevel;
  title: string;
  message: string;
  /** Link "Saiba mais": https, só para os destinos de `LINK_DESTINATIONS`. */
  url?: string;
  /** Data ISO 8601; depois dela o aviso some sozinho. */
  until?: string;
  /** Sem a lista, vale para todas as plataformas. */
  platforms?: AppPlatform[];
};

export type AppStatus = {
  schemaVersion: typeof APP_STATUS_SCHEMA_VERSION;
  /**
   * Semver `MAJOR.MINOR.PATCH`; abaixo dela o app exige atualização. Vale
   * para as duas lojas: só pode subir para uma versão já com rollout de 100%
   * na Play e liberada na App Store.
   */
  minSupportedVersion: string;
  notices: RemoteNotice[];
  /** Identificadores de `FeatureId` (até 32); os desconhecidos são ignorados. */
  disabledFeatures: string[];
  /**
   * Os ids (SHA-256 do SPKI, em hex) das chaves do emissor dos tokens
   * anônimos, até 8. Servem aos apps até a 2.13, que pedem tokens; o app
   * atual entra com a sessão de aluno e não usa a lista, mas o arquivo
   * continua com ela.
   */
  tokenKeys?: string[];
  /**
   * A época de inscrição (datas ISO 8601): enquanto dura, o grupo Inscrição
   * do menu ganha a etiqueta "Época de inscrição". Sem o campo, nada muda.
   */
  enrollment?: { from: string; until: string };
  /**
   * As datas dos períodos letivos, até 4: dizem até quando vão as aulas no
   * calendário do celular e em que dias não há. Sem o período do aluno, elas
   * vão só pelas próximas semanas.
   */
  terms?: AcademicTerm[];
  /**
   * Os horários do bandejão nos campi fora do Maracanã, um por campus. Só
   * entram os publicados pela UERJ; sem o campus aqui, o Início dele não
   * mostra bandejão.
   */
  restaurants?: Restaurant[];
};

/**
 * Recursos que o aviso remoto pode desligar (um por tela do menu; o aviso de
 * vaga, que vive na página da disciplina; e as salas da turma, no Início).
 * `notifications` também cancela os lembretes e para a verificação no portal
 * e o aviso de vaga.
 */
export type FeatureId =
  | 'notifications'
  | 'class-calendar'
  | 'documents'
  | 'progress'
  | 'graduation-plan'
  | 'schedule-generator'
  | 'message-board'
  | 'subjects-taken'
  | 'curriculum-subjects'
  | 'universal-subjects'
  | 'subject-search'
  | 'teacher-search'
  | 'companion'
  | 'campus'
  | 'seat-alerts'
  | 'class-rooms';

const LEVELS: readonly NoticeLevel[] = ['info', 'warning', 'critical'];
const PLATFORMS: readonly AppPlatform[] = ['android', 'ios'];
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_TITLE = 80;
const MAX_MESSAGE = 400;
const MAX_NOTICES = 10;
const MAX_FEATURES = 32;
const MAX_URL = 300;
const TOKEN_KEY = /^[0-9a-f]{64}$/;
const MAX_TOKEN_KEYS = 8;
/** Uma época de inscrição maior que isso é erro de digitação: o campo sai. */
const MAX_ENROLLMENT_DAYS = 60;
const PERIOD = /^\d{4}\.\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TERMS = 4;
const MAX_BREAKS = 40;
/** Um período letivo maior que isso é erro de digitação: ele sai. */
const MAX_TERM_DAYS = 300;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_RESTAURANTS = 8;
const MAX_NOTE = 40;

type LinkDestination = {
  host: string;
  /** Aceita também os subdomínios (`www.uerj.br`, `alunoonline.uerj.br`). */
  subdomains?: boolean;
  /** Começo obrigatório do caminho (seguido de fim, `/`, `?`, `#` ou `&`). */
  path?: string;
};

/**
 * Destinos do "Saiba mais". Mesmo com o arquivo adulterado, o botão não leva
 * a uma cópia do Aluno Online pedindo a senha, e o domínio aparece no botão
 * antes de abrir. Mantenha o `pattern` de `url` em
 * config/app-status.schema.json igual a esta lista.
 */
const LINK_DESTINATIONS: readonly LinkDestination[] = [
  { host: 'uerj.br', subdomains: true },
  { host: 'pitrol.dev' },
  { host: 'github.com', path: '/pitroldev/ao-uerj-mobile-ts' },
  { host: 'play.google.com', path: '/store/apps/details?id=com.aouerjmobile' },
  // a App Store aceita o link com e sem o nome do app
  { host: 'apps.apple.com', path: '/br/app/id6835308883' },
  { host: 'apps.apple.com', path: '/br/app/ao-uerj-aluno-online/id6835308883' },
];
// host em minúsculas e sem usuário (@), porta, barra invertida, espaço ou
// caractere fora do ASCII visível: o host lido aqui é o mesmo que o navegador
// abre
const LINK = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)((?:[/?#][!-~]*)?)$/;
const PATH_END = ['', '/', '?', '#', '&'];

/**
 * O texto não leva a outro endereço (o link vai só em `url`) nem fala em
 * senha: o app só pede a senha na tela de Login. Um ponto sem espaço depois
 * ("notas.Confira") também descarta o aviso; o teste do arquivo commitado
 * acusa.
 */
const UNSAFE_TEXT =
  /[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}|\b(?:senhas?|password)\b/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text && text.length <= max && !UNSAFE_TEXT.test(text) ? text : null;
}

/** Domínio de um link permitido do aviso; `null` fora da lista. */
export function noticeLinkHost(url: string): string | null {
  if (url.length > MAX_URL || /[@\\]/.test(url)) return null;
  const [, host, rest = ''] = LINK.exec(url) ?? [];
  if (!host) return null;
  const allowed = LINK_DESTINATIONS.some(
    destination =>
      (host === destination.host ||
        (destination.subdomains && host.endsWith(`.${destination.host}`))) &&
      (!destination.path ||
        (rest.startsWith(destination.path) &&
          PATH_END.includes(rest.charAt(destination.path.length)))),
  );
  return allowed ? host : null;
}

function parseNotice(raw: unknown): RemoteNotice | null {
  if (!isRecord(raw)) return null;
  const { id, level, url, until, platforms } = raw;
  const title = boundedText(raw.title, MAX_TITLE);
  const message = boundedText(raw.message, MAX_MESSAGE);
  if (typeof id !== 'string' || !ID.test(id) || !title || !message) return null;
  if (!LEVELS.includes(level as NoticeLevel)) return null;
  const notice: RemoteNotice = {
    id,
    level: level as NoticeLevel,
    title,
    message,
  };
  if (url !== undefined) {
    if (typeof url !== 'string' || !noticeLinkHost(url)) return null;
    notice.url = url;
  }
  if (until !== undefined) {
    if (typeof until !== 'string' || Number.isNaN(Date.parse(until)))
      return null;
    notice.until = until;
  }
  if (platforms !== undefined) {
    if (
      !Array.isArray(platforms) ||
      !platforms.every(p => PLATFORMS.includes(p as AppPlatform))
    )
      return null;
    notice.platforms = platforms as AppPlatform[];
  }
  return notice;
}

/**
 * Valida o documento remoto (ou a cópia salva). O formato geral inválido
 * descarta tudo (`null`); um aviso malformado sai sozinho, para que um erro de
 * digitação num aviso não derrube a versão mínima nem os recursos desativados.
 */
export function parseAppStatus(raw: unknown): AppStatus | null {
  if (!isRecord(raw)) return null;
  const { schemaVersion, minSupportedVersion, notices, disabledFeatures } = raw;
  if (schemaVersion !== APP_STATUS_SCHEMA_VERSION) return null;
  if (
    typeof minSupportedVersion !== 'string' ||
    !VERSION.test(minSupportedVersion)
  )
    return null;
  if (!Array.isArray(notices) || !Array.isArray(disabledFeatures)) return null;
  const seen = new Set<string>();
  const parsed: RemoteNotice[] = [];
  for (const item of notices.slice(0, MAX_NOTICES)) {
    const notice = parseNotice(item);
    if (notice && !seen.has(notice.id)) {
      seen.add(notice.id);
      parsed.push(notice);
    }
  }
  const features = disabledFeatures.filter(
    (feature): feature is string =>
      typeof feature === 'string' && ID.test(feature),
  );
  const status: AppStatus = {
    schemaVersion: APP_STATUS_SCHEMA_VERSION,
    minSupportedVersion,
    notices: parsed,
    disabledFeatures: [...new Set(features)].slice(0, MAX_FEATURES),
  };
  // campo opcional: uma entrada malformada sai sozinha
  if (Array.isArray(raw.tokenKeys)) {
    const keys = raw.tokenKeys.filter(
      (key): key is string => typeof key === 'string' && TOKEN_KEY.test(key),
    );
    status.tokenKeys = [...new Set(keys)].slice(0, MAX_TOKEN_KEYS);
  }
  const enrollment = parseEnrollment(raw.enrollment);
  if (enrollment) status.enrollment = enrollment;
  if (Array.isArray(raw.terms))
    status.terms = raw.terms.slice(0, MAX_TERMS).flatMap(parseTerm);
  if (Array.isArray(raw.restaurants))
    status.restaurants = raw.restaurants
      .slice(0, MAX_RESTAURANTS)
      .flatMap(parseRestaurant);
  return status;
}

/** As duas datas, em ordem e com no máximo `MAX_ENROLLMENT_DAYS`; senão, nada. */
function parseEnrollment(raw: unknown): AppStatus['enrollment'] | null {
  if (!isRecord(raw)) return null;
  const { from, until } = raw;
  if (typeof from !== 'string' || typeof until !== 'string') return null;
  const start = Date.parse(from);
  const end = Date.parse(until);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  if (end - start > MAX_ENROLLMENT_DAYS * DAY_MS) return null;
  return { from, until };
}

/** "2027-04-17", um dia que existe. */
function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  // há motores de JS em que 30 de fevereiro vira 2 de março
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

/** Um feriado malformado sai sozinho. */
function parseBreak(raw: unknown): TermBreak[] {
  if (!isRecord(raw)) return [];
  const { from, until, city } = raw;
  if (!isDay(from) || !isDay(until) || until < from) return [];
  if (city === undefined) return [{ from, until }];
  return typeof city === 'string' ? [{ from, until, city }] : [];
}

/** As duas datas em ordem e com no máximo `MAX_TERM_DAYS`; senão, nada. */
function parseTerm(raw: unknown): AcademicTerm[] {
  if (!isRecord(raw)) return [];
  const { period, from, until, breaks } = raw;
  if (typeof period !== 'string' || !PERIOD.test(period)) return [];
  if (!isDay(from) || !isDay(until) || until < from) return [];
  if (Date.parse(until) - Date.parse(from) > MAX_TERM_DAYS * DAY_MS) return [];
  const pauses = Array.isArray(breaks) ? breaks.slice(0, MAX_BREAKS) : [];
  return [{ period, from, until, breaks: pauses.flatMap(parseBreak) }];
}

function parseMeal(raw: unknown): Meal[] {
  if (!isRecord(raw)) return [];
  const { name, from, until } = raw;
  const known = MEAL_NAMES.find(meal => meal === name);
  if (!known || typeof from !== 'string' || typeof until !== 'string')
    return [];
  return CLOCK.test(from) && CLOCK.test(until) && from < until
    ? [{ name: known, from, until }]
    : [];
}

const isWeekday = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 6;

/**
 * Um dia, uma refeição ou um link malformado tira o bandejão inteiro: metade
 * de um horário engana mais do que nenhum. O Maracanã não entra: lá quem diz
 * é o Agora no campus.
 */
function parseRestaurant(raw: unknown): Restaurant[] {
  if (!isRecord(raw)) return [];
  const { campus, days, meals, note, url } = raw;
  if (!isCampusId(campus) || campus === 'maracana') return [];
  if (!Array.isArray(days) || !days.length || !days.every(isWeekday)) return [];
  if (!Array.isArray(meals) || !meals.length) return [];
  const parsed = meals.flatMap(parseMeal);
  if (parsed.length !== meals.length || meals.length > MEAL_NAMES.length)
    return [];
  const restaurant: Restaurant = {
    campus,
    days: [...new Set(days)],
    meals: parsed.sort((a, b) => a.from.localeCompare(b.from)),
  };
  if (note !== undefined) {
    const text = boundedText(note, MAX_NOTE);
    if (!text) return [];
    restaurant.note = text;
  }
  if (url !== undefined) {
    if (typeof url !== 'string' || !noticeLinkHost(url)) return [];
    restaurant.url = url;
  }
  return [restaurant];
}

/** Agora é a época de inscrição do aviso remoto. */
export function isEnrollmentSeason(
  status: AppStatus | null,
  now: number,
): boolean {
  const enrollment = status?.enrollment;
  if (!enrollment) return false;
  return (
    Date.parse(enrollment.from) <= now && now < Date.parse(enrollment.until)
  );
}

/** Compara `MAJOR.MINOR.PATCH` (sufixos como `-rc.1` são ignorados). */
export function compareVersions(a: string, b: string): number {
  const parts = (version: string) =>
    (version.match(/^(\d+)\.(\d+)\.(\d+)/) ?? []).slice(1).map(Number);
  const [left, right] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

/**
 * Sem aviso remoto (nem cópia salva), a versão instalada vale. Abaixo da
 * mínima o app ainda confere com a loja antes de bloquear (DeliveryProvider).
 */
export function isVersionSupported(
  current: string,
  status: AppStatus | null,
): boolean {
  return !status || compareVersions(current, status.minSupportedVersion) >= 0;
}

export function isFeatureDisabled(
  status: AppStatus | null,
  feature: FeatureId,
): boolean {
  return Boolean(status?.disabledFeatures.includes(feature));
}

/** Avisos vigentes nesta plataforma que o aluno ainda não dispensou. */
export function visibleNotices(
  status: AppStatus | null,
  {
    now,
    platform,
    dismissed,
  }: { now: number; platform: string; dismissed: ReadonlySet<string> },
): RemoteNotice[] {
  return (status?.notices ?? []).filter(
    notice =>
      !dismissed.has(notice.id) &&
      (!notice.until || Date.parse(notice.until) > now) &&
      (!notice.platforms || notice.platforms.includes(platform as AppPlatform)),
  );
}
