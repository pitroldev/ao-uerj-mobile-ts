import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { snackbar, useSheetOpen } from '@components/ui';
import { AppInfoModal } from '@features/AppInfoModal';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { campusOf, type CampusId } from '@root/modules/campus/domain/campus';
import {
  campusQuestion,
  chooseCampus,
  skipCampus,
} from '@root/modules/campus/domain/campusChoice';
import { subjectCodes } from '@root/modules/campus/domain/presence';
import { CampusQuestion } from '@root/modules/campus/presentation/CampusQuestion';
import { useCampus } from '@root/modules/campus/presentation/useCampus';

/**
 * As folhas que o Início abre sozinho, uma por vez: a pergunta do campus,
 * assim que a grade carrega, e depois a apresentação da versão. Sem a grade
 * (erro, sem rede), a apresentação não espera, e a pergunta vem depois dela.
 */
export function HomePrompts({
  schedule,
}: {
  schedule: {
    data: readonly AttendedClassesSchedule[] | undefined;
    isLoading: boolean;
  };
}) {
  const focused = useIsFocused();
  const { loading, ready, choice, save } = useCampus();
  const [infoOpen, setInfoOpen] = useState(false);
  // no iOS, uma folha não abre enquanto a outra desce
  const [asking, setAsking] = useState(false);
  const codes = useMemo(
    () => (schedule.data ? subjectCodes(schedule.data) : null),
    [schedule.data],
  );
  const question = ready && codes ? campusQuestion(choice, codes) : null;
  const visible = focused && question !== null && !infoOpen;
  if (visible && !asking) setAsking(true);
  const waiting =
    loading || question !== null || asking || (!choice && schedule.isLoading);

  // o aviso da resposta espera a apresentação fechar: por cima dela, cobriria
  // o "Entendi"
  const answered = useRef<CampusId | null>(null);
  const sheetOpen = useSheetOpen();
  useEffect(() => {
    if (sheetOpen || !answered.current) return;
    snackbar.success(
      `Campus: ${campusOf(answered.current).name}`,
      'Para trocar, abra o menu.',
    );
    answered.current = null;
  }, [sheetOpen]);

  return (
    <>
      <CampusQuestion
        visible={visible}
        guess={question?.guess ?? null}
        onAnswer={campus => {
          answered.current = campus;
          void save(chooseCampus(choice, campus, codes ?? [])).then(saved => {
            if (!saved) answered.current = null;
          });
        }}
        onSkip={() => {
          void save(skipCampus(choice, codes ?? []));
        }}
        onClosed={() => setAsking(false)}
      />
      <AppInfoModal
        hold={waiting && !infoOpen}
        onOpen={() => setInfoOpen(true)}
        onClosed={() => setInfoOpen(false)}
      />
    </>
  );
}
