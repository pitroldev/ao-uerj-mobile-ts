import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'styled-components/native';

import { useIdentity } from '@root/app/providers/AppServicesProvider';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import { campusOf } from '@root/modules/campus/domain/campus';
import { chooseCampus } from '@root/modules/campus/domain/campusChoice';
import { subjectCodes } from '@root/modules/campus/domain/presence';
import { CampusSheet } from '@root/modules/campus/presentation/CampusSheet';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import { Icon, Text } from '@components/ui';

import { CampusButton } from './CustomDrawerNavigator.styles';

/** O alvo de toque cresce para 48dp sem mudar o desenho de 36dp. */
const HIT_SLOP = { top: 6, bottom: 6 };

/**
 * O campus do aluno, abaixo da matrícula. É aqui que ele troca, quando quiser;
 * vale na hora no menu, no Início e nos avisos.
 */
export function CampusPicker() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { account } = useIdentity();
  const { ready, choice, campus, save } = useCampus();
  const [open, setOpen] = useState(false);
  if (!account || !ready) return null;

  // a grade que já está salva, sem outra consulta ao portal
  const savedCodes = () =>
    subjectCodes(
      queryClient.getQueryData<AttendedClassesSchedule[]>(
        academicKeys.resource(account.scope, account.period, 'schedule'),
      ) ?? [],
    );
  const c = theme.colors;
  const name = campus ? campusOf(campus).name : null;
  return (
    <>
      <CampusButton
        onPress={() => setOpen(true)}
        hitSlop={HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel={name ? `Campus: ${name}` : 'Escolher campus'}
        accessibilityHint={name ? 'Abre a lista para trocar' : undefined}
        style={({ pressed }) => pressed && { backgroundColor: c.brandRule }}
      >
        <Icon
          name="location_on"
          size={theme.sizes.icon.md}
          color={c.onBrandMuted}
        />
        <Text weight="medium" tone="onBrand" style={{ flexShrink: 1 }}>
          {name ?? 'Escolher campus'}
        </Text>
        <Icon
          name="expand_more"
          size={theme.sizes.icon.md}
          color={c.onBrandMuted}
        />
      </CampusButton>
      <CampusSheet
        visible={open}
        onClose={() => setOpen(false)}
        value={campus}
        onSelect={next => {
          void save(chooseCampus(choice, next, savedCodes()));
        }}
      />
    </>
  );
}
