import React, { useState } from 'react';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';

import { useBackHandler } from '@hooks/useBackHandler';
import { useHeaderBack } from '@templates/Header/headerStore';

import type { AttendedSubjectInfo } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { useSchedule } from '@root/modules/academics/presentation/queries';
import type { RootDrawerParamList } from '@root/routes';
import { attendedSubjects } from '@features/MessageBoard/muralSubjects';
import { SubjectList } from '@features/MessageBoard/SubjectList';
import { SubjectChat } from '@features/MessageBoard/SubjectChat';

/**
 * Mural de Mensagens: lista das disciplinas em curso e, ao tocar numa delas,
 * a conversa da turma. A seta do cabeçalho e o voltar do Android fecham a
 * conversa; quem veio da tela da disciplina volta para ela.
 */
export const MessageBoard = () => {
  const navigation = useNavigation<NavigationProp<RootDrawerParamList>>();
  const { params } =
    useRoute<RouteProp<RootDrawerParamList, 'Mural de Mensagens'>>();
  const { data: schedule } = useSchedule();
  const [picked, setPicked] = useState<AttendedSubjectInfo | null>(null);
  const { subjectId, sourceRoute } = params ?? {};
  const asked = subjectId
    ? attendedSubjects(schedule).find(
        ({ id }) => subjectKey(id) === subjectKey(subjectId),
      )
    : undefined;
  const subject = asked ?? picked;

  const closeChat = () => {
    setPicked(null);
    if (!subjectId) return;
    navigation.setParams({ subjectId: undefined, sourceRoute: undefined });
    // `merge` mantém a disciplina da tela de onde ele veio
    if (sourceRoute)
      navigation.navigate(sourceRoute, undefined, { merge: true });
  };

  useBackHandler(closeChat, Boolean(subject));
  useHeaderBack(
    subject ? closeChat : null,
    sourceRoute ? 'Voltar para a disciplina' : 'Voltar para as disciplinas',
  );

  if (subject) {
    // outra conversa começa do zero: nem o texto digitado passa para ela
    return <SubjectChat key={`${subject.id}-${subject.class}`} {...subject} />;
  }

  return <SubjectList onSubjectPress={setPicked} />;
};
