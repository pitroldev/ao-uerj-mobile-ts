import type { AttendedSubjectInfo } from '@root/modules/academics/domain/models';
import type { MessageThread } from '@root/modules/community/domain/models';

/** Disciplinas em curso (sem as canceladas), uma por turma. */
export function attendedSubjects(
  schedule: readonly { class: AttendedSubjectInfo }[] | undefined,
): AttendedSubjectInfo[] {
  return (schedule ?? []).reduce((acc, item) => {
    if (
      item.class.status !== 'CANCELED' &&
      !acc.some(
        subject =>
          subject.id === item.class.id && subject.class === item.class.class,
      )
    )
      acc.push(item.class);
    return acc;
  }, [] as AttendedSubjectInfo[]);
}

/** A conversa da turma num período. */
export const threadOf = (
  subject: Pick<AttendedSubjectInfo, 'id' | 'class'>,
  period: string,
): MessageThread => ({
  subjectId: subject.id,
  classNumber: String(subject.class),
  period,
});
