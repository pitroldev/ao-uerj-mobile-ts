import { normalizeText } from '@utils/normalize';
import type {
  CurriculumSubject,
  SubjectsTaken,
  UniversalSubject,
} from '../models';
import { reconcileCurriculumCompletion } from './completion';
import { currentInProgress } from './progress';
import { subjectKey } from './subjectId';

/** Onde o aluno está com a disciplina. */
export type SubjectStanding =
  | { kind: 'taking' }
  /** Obrigatória do curso que ainda falta. */
  | { kind: 'missing' }
  /** Eletiva do curso, ainda não feita. */
  | { kind: 'elective' }
  /** Universal ou de outro curso, ainda não feita. */
  | { kind: 'open' }
  | { kind: 'done'; grade: number | null; exempt: boolean };

/** Uma disciplina das listas que o app já tem do aluno. */
export type KnownSubject = {
  id: string;
  name: string;
  /** Período do currículo em que ela entra; `null` fora dele. */
  period: number | null;
  credits: number | null;
  /** De que lista veio: o curso, as universais ou só o histórico. */
  source: 'course' | 'universal' | 'history';
  standing: SubjectStanding;
  /** Nome e código sem acento e em minúsculas, para a busca. */
  text: { name: string; id: string };
};

type Sources = {
  curriculum?: readonly CurriculumSubject[];
  universal?: readonly UniversalSubject[];
  history?: readonly SubjectsTaken[];
  /** Os códigos da grade deste período. */
  schedule?: readonly string[];
};

/** Primeiro o que ele faz agora, depois o que falta e, no fim, o que já fez. */
const ORDER: Record<SubjectStanding['kind'], number> = {
  taking: 0,
  missing: 1,
  elective: 2,
  open: 2,
  done: 3,
};

/**
 * As disciplinas que o app conhece, cada uma uma vez só, com a situação do
 * aluno em cada uma. Vale a primeira lista em que ela aparece: o currículo, as
 * universais e, por fim, o histórico (uma disciplina de outro curso).
 */
export function knownSubjects({
  curriculum = [],
  universal = [],
  history = [],
  schedule = [],
}: Sources): KnownSubject[] {
  const taking = new Set(
    [...schedule, ...currentInProgress(history).map(({ id }) => id)].map(
      subjectKey,
    ),
  );
  const done = new Map(
    history
      .filter(({ status }) => status === 'APPROVED' || status === 'EXEMPT')
      .map(({ id, grade, status }) => [
        subjectKey(id),
        { kind: 'done', grade, exempt: status === 'EXEMPT' } as const,
      ]),
  );
  const known = new Map<string, KnownSubject>();
  const add = (
    { id, name, credits }: Pick<KnownSubject, 'id' | 'name' | 'credits'>,
    source: KnownSubject['source'],
    pending: SubjectStanding,
    period: number | null = null,
  ) => {
    const key = subjectKey(id);
    if (known.has(key)) return;
    known.set(key, {
      id,
      name,
      period,
      credits,
      source,
      standing:
        done.get(key) ?? (taking.has(key) ? { kind: 'taking' } : pending),
      text: { name: normalizeText(name), id: normalizeText(id) },
    });
  };

  // o currículo também diz o que está cumprido, sem a nota (equivalência)
  for (const item of reconcileCurriculumCompletion(curriculum, history))
    add(
      item,
      item.type === 'UNIVERSAL' ? 'universal' : 'course',
      item.alreadyTaken
        ? { kind: 'done', grade: null, exempt: false }
        : {
            kind:
              item.type === 'MANDATORY'
                ? 'missing'
                : item.type === 'UNIVERSAL'
                  ? 'open'
                  : 'elective',
          },
      item.period ?? null,
    );
  for (const item of universal) add(item, 'universal', { kind: 'open' });
  for (const item of history) add(item, 'history', { kind: 'open' });

  return [...known.values()].sort(
    (a, b) =>
      ORDER[a.standing.kind] - ORDER[b.standing.kind] ||
      (a.period ?? Infinity) - (b.period ?? Infinity) ||
      a.text.name.localeCompare(b.text.name),
  );
}

/** Um trecho do texto: do começo até antes do fim. */
export type TextRange = readonly [start: number, end: number];

export type SubjectMatch = {
  subject: KnownSubject;
  /** O que a busca achou no nome e no código, para destacar. */
  name: TextRange[];
  id: TextRange[];
};

/** "Cálculo 3" acha "Cálculo Diferencial e Integral III". */
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix'];

const isLetter = (char: string | undefined) =>
  char !== undefined && /[a-z0-9]/.test(char);

const startsWord = (text: string, at: number) => !isLetter(text[at - 1]);

/** A palavra inteira no nome, e não o "i" do meio de "Física". */
function wholeWord(text: string, word: string): TextRange | null {
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1))
    if (startsWord(text, at) && !isLetter(text[at + word.length]))
      return [at, at + word.length];
  return null;
}

function findInName(text: string, term: string): TextRange | null {
  if (/^\d{1,2}$/.test(term)) {
    const roman = ROMAN[Number(term)];
    return wholeWord(text, term) ?? (roman ? wholeWord(text, roman) : null);
  }
  for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1))
    if (startsWord(text, at)) return [at, at + term.length];
  // no meio de uma palavra, só um trecho que já diz alguma coisa
  const inside = term.length > 2 ? text.indexOf(term) : -1;
  return inside >= 0 ? [inside, inside + term.length] : null;
}

function findInId(id: string, term: string): TextRange | null {
  if (term.length < 3) return null;
  const at = id.indexOf(term);
  // letras só do começo: a sigla da unidade
  return at === 0 || (at > 0 && /\d/.test(term))
    ? [at, at + term.length]
    : null;
}

/** Trechos em ordem, juntando os que se encostam. */
function joined(ranges: TextRange[]): TextRange[] {
  const result: TextRange[] = [];
  for (const [start, end] of ranges.sort((a, b) => a[0] - b[0])) {
    const last = result[result.length - 1];
    if (last && start <= last[1])
      result[result.length - 1] = [last[0], Math.max(last[1], end)];
    else result.push([start, end]);
  }
  return result;
}

/**
 * As disciplinas em que aparecem todas as palavras escritas, no nome ou no
 * código, sem ligar para acento nem maiúscula. A ordem é a de `subjects`.
 */
export function searchSubjects(
  subjects: readonly KnownSubject[],
  query: string,
): SubjectMatch[] {
  const terms = query.trim().split(/\s+/).map(normalizeText).filter(Boolean);
  if (!terms.length) return [];
  return subjects.flatMap(subject => {
    const { text } = subject;
    const name: TextRange[] = [];
    const id: TextRange[] = [];
    for (const term of terms) {
      const inName = findInName(text.name, term);
      const inId = inName ? null : findInId(text.id, term);
      if (inName) name.push(inName);
      else if (inId) id.push(inId);
      else return [];
    }
    // o destaque conta as letras do nome como ele é escrito
    const aligned = text.name.length === subject.name.length;
    return [{ subject, name: aligned ? joined(name) : [], id: joined(id) }];
  });
}

/**
 * O código que o aluno escreveu inteiro ("IME02-10871", "ime02 10871",
 * "01388"), sem a unidade nem os zeros; `null` para o resto.
 */
export function typedCode(query: string): string | null {
  const code = /^(?:[a-z]+\d{2}[-\s]?)?(\d{3,5})$/i.exec(query.trim())?.[1];
  return Number(code) > 0 ? String(Number(code)) : null;
}
