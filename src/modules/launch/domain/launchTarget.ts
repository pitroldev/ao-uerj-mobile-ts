import { normalizeSubjectId } from '@root/modules/academics/domain/rules/subjectId';

/** As telas que abrem de fora sem dizer mais nada. */
const LAUNCH_TARGETS = [
  'home',
  'grades',
  'map',
  'documents',
  'companion',
  'campus',
] as const;

/** A página de uma disciplina, pelo código ("subject:1388"): o aviso de vaga. */
export type SubjectTarget = `subject:${string}`;

/**
 * Tela aberta quando o app é aberto de fora: aviso tocado, atalho do ícone
 * ou toque no widget. O Android leva o destino no intent da abertura
 * (AppLaunch.kt), e o app o lê uma vez.
 */
export type LaunchTarget = (typeof LAUNCH_TARGETS)[number] | SubjectTarget;

const SUBJECT = 'subject:';

/** O código da disciplina do destino; `null` nos outros destinos. */
export function targetSubject(target: string): string | null {
  if (!target.startsWith(SUBJECT)) return null;
  try {
    return normalizeSubjectId(target.slice(SUBJECT.length));
  } catch {
    return null;
  }
}

export function toLaunchTarget(
  value: string | null | undefined,
): LaunchTarget | null {
  if (!value) return null;
  const subject = targetSubject(value);
  if (subject) return `${SUBJECT}${subject}`;
  return LAUNCH_TARGETS.find(target => target === value) ?? null;
}

/**
 * O mapa abre sem conta (é o "Explorar o mapa" do login); as outras telas
 * esperam o login.
 */
export function needsAccount(target: LaunchTarget): boolean {
  return target !== 'map';
}
