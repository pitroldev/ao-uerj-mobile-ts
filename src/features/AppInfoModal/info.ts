import type { IconName } from '@components/ui';
import type { CampusId } from '@root/modules/campus/domain/campus';
import { MAPPED_CAMPUSES } from '@root/modules/campus-map/domain/mappedCampus';
import { NOTICE_CAMPUSES } from '@root/modules/campus-now/domain/campusNow';
import type { FeatureId } from '@root/modules/delivery/domain/appStatus';

import type { FeatureArtName } from './FeatureArt';

/** Preferência da conta com a última versão cuja folha foi vista. */
export const APP_INFO_VERSION_KEY = 'app-info-version';

export type AppInfo = {
  title: string;
  /** Uma frase curta: o desenho e o título dizem o resto. */
  description: string;
  icon: IconName;
  /** A miniatura da função, enquanto ela está entre as primeiras. */
  art?: FeatureArtName;
  /**
   * A versão em que o item entrou nesta folha. Quem a viu numa versão anterior
   * o encontra em "Novidades"; na seguinte, ele já não é novo.
   */
  since?: string;
  /** Some onde o recurso não existe ou com ele desligado pelo aviso remoto. */
  feature?: FeatureId;
  /** Sem o recurso, o item fica e diz isto. */
  without?: string;
  /** Só para quem é destes campi (ou ainda não disse o seu). */
  campuses?: readonly CampusId[];
  /** A descrição sem a verificação no portal, onde só há os lembretes. */
  remindersOnly?: string;
  /** A descrição de São Gonçalo. */
  saoGoncalo?: string;
};

export const APP_INFO: readonly AppInfo[] = [
  {
    title: 'Aula atual',
    icon: 'schedule',
    art: 'class',
    since: '2.22.1',
    description: 'Quanto falta para acabar e qual é a próxima.',
  },
  {
    title: 'Sala da aula',
    icon: 'meeting_room',
    art: 'room',
    since: '2.22.1',
    feature: 'class-rooms',
    description: 'Sem sala no Aluno Online? Você anota, e a turma confirma.',
    without: 'Sem sala no Aluno Online? Anote, e ela aparece no Início.',
  },
  {
    title: 'Uma tela por disciplina',
    icon: 'menu_book',
    art: 'subject',
    since: '2.22.1',
    description: 'Toque na aula: sala, notas, faltas e provas num lugar só.',
  },
  {
    title: 'Aviso de vaga',
    icon: 'how_to_reg',
    art: 'seat',
    since: '2.22.1',
    feature: 'seat-alerts',
    description: 'Turma lotada? O app avisa se abrir vaga.',
  },
  {
    title: 'RID Parcial',
    icon: 'group',
    art: 'rid',
    since: '2.22.1',
    description: 'Diz se você entrou ou quantos lugares faltam.',
  },
  {
    title: 'Aulas no calendário do celular',
    icon: 'calendar_month',
    art: 'calendar',
    since: '2.22.1',
    feature: 'class-calendar',
    description: 'Com a sala, e já sem os feriados.',
  },
  {
    title: 'Mapa',
    icon: 'location_on',
    art: 'map',
    since: '2.22.1',
    campuses: MAPPED_CAMPUSES,
    description: 'Do portão até a sala, passo a passo.',
    saoGoncalo: 'Os blocos, os portões e os pontos de ônibus.',
  },
  {
    title: 'Agora no campus',
    icon: 'campaign',
    feature: 'campus',
    campuses: NOTICE_CAMPUSES,
    description: 'Fila do bandejão e elevadores, por quem está lá.',
    saoGoncalo: 'Bandejão, luz e Wi-Fi, por quem está lá.',
  },
  {
    title: 'Companhia agora',
    icon: 'groups',
    feature: 'companion',
    campuses: ['maracana'],
    description: 'A volta em grupo até a estação ou o ponto.',
  },
  {
    title: 'Notificações',
    icon: 'notifications',
    feature: 'notifications',
    description: 'Antes da aula e quando sair nota ou RID.',
    remindersOnly: 'Antes de cada aula, com o horário e a sala.',
  },
  {
    title: 'Controle de faltas',
    icon: 'event_busy',
    description: 'Quantas você ainda pode ter por disciplina.',
  },
  {
    title: 'Quanto preciso na PF',
    icon: 'tune',
    description: 'A nota que falta para você passar.',
  },
  {
    title: 'Plano até a formatura',
    icon: 'school',
    feature: 'graduation-plan',
    description: 'As disciplinas que faltam, período por período.',
  },
  {
    title: 'Gerador de Grade',
    icon: 'edit_calendar',
    feature: 'schedule-generator',
    description: 'Escolha as disciplinas e compare as grades.',
  },
  {
    title: 'Meu Progresso',
    icon: 'monitoring',
    feature: 'progress',
    description: 'A evolução do CR e o que falta do currículo.',
  },
  {
    title: 'Mural da turma',
    icon: 'forum',
    feature: 'message-board',
    description: 'Recados entre quem faz a mesma turma.',
  },
];
