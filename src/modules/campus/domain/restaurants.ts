import type { CampusId } from './campus';

/*
 * O bandejão dos campi sem o Agora no campus do Maracanã: só o horário que a
 * UERJ publica. Vem do aviso remoto (`restaurants`), para mudar sem versão
 * nova; sem horário publicado, o campus não entra e o app não mostra nada.
 */

export const MEAL_NAMES = ['Café da manhã', 'Almoço', 'Jantar'] as const;

export type Meal = {
  name: (typeof MEAL_NAMES)[number];
  /** "17:00", com dois dígitos na hora. */
  from: string;
  until: string;
};

export type Restaurant = {
  campus: CampusId;
  /** Os dias em que abre (0 é domingo). */
  days: number[];
  /** Na ordem do dia. */
  meals: Meal[];
  /** Uma linha curta: "Segunda a sexta". */
  note?: string;
  /** A página do bandejão, onde se reserva. */
  url?: string;
};

const pad = (value: number) => String(value).padStart(2, '0');

/** A refeição de agora ou a próxima de hoje; `null` quando não há mais. */
export function mealToday(
  { days, meals }: Pick<Restaurant, 'days' | 'meals'>,
  now: Date,
): Meal | null {
  if (!days.includes(now.getDay())) return null;
  const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return meals.find(({ until }) => clock < until) ?? null;
}
