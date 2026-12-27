import type { IconName } from '@components/ui/Icon/glyphs';
import { campusOf, type CampusId } from '@root/modules/campus/domain/campus';
import { hasNotices } from '@root/modules/campus-now/domain/campusNow';
import type {
  EvaluationLimit,
  GreetingStyle,
  HomeDensity,
  HomeSectionId,
} from '../domain/homeLayout';

export type SectionTexts = Readonly<
  Record<HomeSectionId, { title: string; description: string; icon: IconName }>
>;

export const SECTION_TEXT: SectionTexts = {
  'next-class': {
    title: 'Próxima aula',
    description: 'O horário, a sala e o convite de lembretes',
    icon: 'schedule',
  },
  companion: {
    title: 'Companhia agora',
    description: 'Volta em grupo perto do fim da última aula',
    icon: 'groups',
  },
  campus: {
    title: 'Agora no campus',
    description: 'Avisos no caminho das suas aulas, só quando há',
    icon: 'campaign',
  },
  evaluations: {
    title: 'Próximas avaliações',
    description: 'As provas e trabalhos que você anotou',
    icon: 'event_upcoming',
  },
  grades: {
    title: 'Notas',
    description: 'O quadro de notas do período',
    icon: 'history_edu',
  },
  week: {
    title: 'Semana',
    description: 'As aulas dia a dia, com as faltas',
    icon: 'view_week',
  },
};

/**
 * As seções como aparecem para quem é de cada campus: fora do Maracanã, a do
 * campus tem o bandejão de lá, os avisos de São Gonçalo ou, sem nada disso,
 * só os avisos do Maracanã nos dias de aula lá.
 */
export function sectionTexts(
  campus: CampusId | null,
  { restaurant }: { restaurant: boolean },
): SectionTexts {
  if (campus === null || campus === 'maracana') return SECTION_TEXT;
  const { name, at } = campusOf(campus);
  const own: SectionTexts['campus'] = restaurant
    ? {
        title: name,
        description: 'O horário do bandejão',
        icon: 'restaurant',
      }
    : hasNotices(campus)
      ? { ...SECTION_TEXT.campus, description: `Avisos ${at}, só quando há` }
      : {
          ...SECTION_TEXT.campus,
          title: 'Agora no Maracanã',
          description: 'Avisos nos dias em que você tem aula lá',
        };
  return { ...SECTION_TEXT, campus: own };
}

export const GREETING_TEXT: Readonly<Record<GreetingStyle, string>> = {
  full: 'Olá e a data',
  date: 'Só a data',
  none: 'Nenhuma',
};

export const DENSITY_TEXT: Readonly<Record<HomeDensity, string>> = {
  comfortable: 'Normal',
  compact: 'Compacto',
};

/** "1 avaliação", "3 avaliações". */
export const limitText = (limit: EvaluationLimit) =>
  `${limit} ${limit === 1 ? 'avaliação' : 'avaliações'}`;
