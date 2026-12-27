import React, { useState } from 'react';
import styled from 'styled-components/native';

import {
  BottomSheet,
  FilterChip,
  OptionList,
  type SelectOption,
} from '@components/ui';
import { campusOf } from '@root/modules/campus/domain/campus';
import {
  NOTICE_CAMPUSES,
  type NoticeCampus,
} from '@root/modules/campus-now/domain/campusNow';

const Row = styled.View`
  align-items: flex-start;
  margin-bottom: ${({ theme }) => theme.spacing.lg}px;
`;

const OPTIONS: SelectOption<NoticeCampus>[] = NOTICE_CAMPUSES.map(id => ({
  value: id,
  label: campusOf(id).name,
}));

/**
 * De qual campus são os avisos na tela. Não muda o campus da pessoa: é para
 * quem estuda em São Gonçalo e tem aula no Maracanã (e o contrário).
 */
export function CampusFilter({
  campus,
  onChange,
}: {
  campus: NoticeCampus;
  onChange: (campus: NoticeCampus) => void;
}) {
  const [open, setOpen] = useState(false);
  const { name } = campusOf(campus);
  return (
    <>
      <Row>
        <FilterChip
          menu
          icon="location_on"
          label={name}
          accessibilityLabel={`Avisos do campus: ${name}. Mudar`}
          onPress={() => setOpen(true)}
        />
      </Row>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Avisos de qual campus?"
      >
        <OptionList
          options={OPTIONS}
          value={campus}
          accessibilityLabel="Campus"
          onSelect={next => {
            setOpen(false);
            onChange(next);
          }}
        />
      </BottomSheet>
    </>
  );
}
