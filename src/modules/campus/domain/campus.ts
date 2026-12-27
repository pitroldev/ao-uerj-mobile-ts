/*
 * Os campi da UERJ e como o app sabe o de cada aluno: pelo código das
 * disciplinas, que já vem com a grade. Não usa localização nem faz outra
 * consulta ao portal. O palpite só vale depois que a pessoa confirma
 * (presentation/CampusQuestion).
 */

export type CampusId =
  | 'maracana'
  | 'sao-goncalo'
  | 'zona-oeste'
  | 'resende'
  | 'caxias'
  | 'nova-friburgo'
  | 'cabo-frio'
  | 'petropolis'
  | 'lapa';

export type Campus = {
  id: CampusId;
  name: string;
  /** "em São Gonçalo", "no Maracanã". */
  at: string;
  /** O que mais conta como este campus, na lista. */
  detail?: string;
  /** Onde é a aula, no lugar do prédio: "FFP · São Gonçalo". */
  place: string;
  /** O município, para os feriados. */
  city: string;
};

/** Os campi na ordem da lista: o Maracanã e os outros pelo tamanho. */
export const CAMPI: readonly Campus[] = [
  {
    id: 'maracana',
    name: 'Maracanã',
    at: 'no Maracanã',
    detail: 'Com Vila Isabel e Fonseca Teles',
    place: 'Maracanã',
    city: 'Rio de Janeiro',
  },
  {
    id: 'sao-goncalo',
    name: 'São Gonçalo',
    at: 'em São Gonçalo',
    place: 'FFP · São Gonçalo',
    city: 'São Gonçalo',
  },
  {
    id: 'zona-oeste',
    name: 'Zona Oeste',
    at: 'na Zona Oeste',
    place: 'Zona Oeste',
    city: 'Rio de Janeiro',
  },
  {
    id: 'resende',
    name: 'Resende',
    at: 'em Resende',
    place: 'FAT · Resende',
    city: 'Resende',
  },
  {
    id: 'caxias',
    name: 'Duque de Caxias',
    at: 'em Duque de Caxias',
    place: 'FEBF · Caxias',
    city: 'Duque de Caxias',
  },
  {
    id: 'nova-friburgo',
    name: 'Nova Friburgo',
    at: 'em Nova Friburgo',
    place: 'IPRJ · Nova Friburgo',
    city: 'Nova Friburgo',
  },
  {
    id: 'cabo-frio',
    name: 'Cabo Frio',
    at: 'em Cabo Frio',
    place: 'Cabo Frio',
    city: 'Cabo Frio',
  },
  {
    id: 'petropolis',
    name: 'Petrópolis',
    at: 'em Petrópolis',
    place: 'ESDI · Petrópolis',
    city: 'Petrópolis',
  },
  {
    id: 'lapa',
    name: 'Lapa',
    at: 'na Lapa',
    place: 'ESDI · Lapa',
    city: 'Rio de Janeiro',
  },
];

const BY_ID = new Map(CAMPI.map(campus => [campus.id, campus]));

export const campusOf = (id: CampusId): Campus => BY_ID.get(id)!;

export const isCampusId = (value: unknown): value is CampusId =>
  typeof value === 'string' && BY_ID.has(value as CampusId);

/**
 * O código da disciplina diz o campus (ementário público, 31/10/2026). Cabo
 * Frio usa as siglas do Maracanã com outro número de departamento: IBRAG17 é
 * lá, IBRAG07 é aqui. O que não está na lista é do Maracanã.
 */
const BY_CODE: readonly [RegExp, CampusId][] = [
  [/^FFP/, 'sao-goncalo'],
  [/^(FCEE|FCBS)/, 'zona-oeste'],
  [/^FAT/, 'resende'],
  [/^FEBF/, 'caxias'],
  [/^IPRJ/, 'nova-friburgo'],
  [/^(FCM14|IBRAG17|IGEOG0[45])/, 'cabo-frio'],
  [/^ESDI04/, 'petropolis'],
  [/^ESDI/, 'lapa'],
];

/** O campus em que a disciplina é dada ("FFP04-09760" → São Gonçalo). */
export function campusOfSubject(
  subjectId: string | null | undefined,
): CampusId {
  const code = (subjectId ?? '').replace(/\s/g, '').toUpperCase();
  return BY_CODE.find(([pattern]) => pattern.test(code))?.[1] ?? 'maracana';
}

/** Quantas disciplinas (uma vez cada) são de cada campus, da maior à menor. */
function tally(subjectIds: readonly string[]): [CampusId, number][] {
  const totals = new Map<CampusId, number>();
  for (const id of new Set(subjectIds.filter(Boolean))) {
    const campus = campusOfSubject(id);
    totals.set(campus, (totals.get(campus) ?? 0) + 1);
  }
  return [...totals].sort((a, b) => b[1] - a[1]);
}

/**
 * O campus com mais disciplinas na grade; `null` com empate ou grade vazia
 * (aí o app pergunta sem palpite).
 */
export function guessCampus(subjectIds: readonly string[]): CampusId | null {
  const [first, second] = tally(subjectIds);
  return !first || first[1] === second?.[1] ? null : first[0];
}

/** Uma disciplina só não diz que a pessoa mudou de campus. */
const SUBJECTS_TO_MOVE = 2;

/**
 * O período inteiro em outro campus: todas as disciplinas (duas ou mais) num
 * só lugar, que não é o escolhido. O app pergunta de novo, sem trocar sozinho.
 */
export function movedCampus(
  subjectIds: readonly string[],
  current: CampusId,
): CampusId | null {
  const totals = tally(subjectIds);
  if (totals.length !== 1) return null;
  const [[campus, subjects]] = totals;
  return campus !== current && subjects >= SUBJECTS_TO_MOVE ? campus : null;
}

/** O texto do portal sem acento nem maiúscula, para comparar. */
const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** O campus que o próprio local diz ("Sala 107 (Prédio da FEBF - Caxias)"). */
const BY_NAME: readonly [RegExp, CampusId][] = [
  [/\bfebf\b|caxias/, 'caxias'],
  [/\bffp\b|sao goncalo/, 'sao-goncalo'],
  [/\bfat\b|resende/, 'resende'],
  [/\biprj\b|friburgo/, 'nova-friburgo'],
  [/cabo frio/, 'cabo-frio'],
  [/petropolis/, 'petropolis'],
  [/zona oeste|campo grande/, 'zona-oeste'],
  [/\besdi\b|\blapa\b/, 'lapa'],
  // os prédios daqui: a eletiva no Maracanã de quem é de outro campus
  [
    /maracana|joao l[iy]ra|\bpjlf\b|haroldinho|haroldo lisboa|\bphlc\b|\bccot\b|centro cultural|oscar tenorio|\bcoart\b|\bminato\b|fonseca teles|\d\s*ft\b|colegio de aplicacao|\bcap\b|vila isabel|pedro ernesto|\bhupe\b/,
    'maracana',
  ],
];

/**
 * Onde é a aula. O texto do portal manda; sem o nome de um lugar nele ("Sala
 * 12"), vale o código da disciplina, porque o número de uma sala de São
 * Gonçalo pode existir também no Maracanã.
 */
export function classCampus(
  location: string | null | undefined,
  subjectId?: string | null,
): CampusId {
  const text = plain(location ?? '');
  return (
    BY_NAME.find(([pattern]) => pattern.test(text))?.[1] ??
    campusOfSubject(subjectId)
  );
}
