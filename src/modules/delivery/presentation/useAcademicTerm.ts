import { useIdentity } from '@root/app/providers/AppServicesProvider';
import {
  termOf,
  type AcademicTerm,
} from '@root/modules/academics/domain/rules/term';
import { useRemoteStatus } from './DeliveryProvider';

/**
 * As datas do período do aluno, com feriados e recesso. Vêm do aviso remoto:
 * `null` enquanto ninguém as publicou ou o app não o leu, e quem usa segue
 * sem elas. `today` é "AAAA-MM-DD".
 */
export function useAcademicTerm(today: string): AcademicTerm | null {
  const { status } = useRemoteStatus();
  const { account } = useIdentity();
  return termOf(status?.terms ?? [], account?.period ?? 'current', today);
}
