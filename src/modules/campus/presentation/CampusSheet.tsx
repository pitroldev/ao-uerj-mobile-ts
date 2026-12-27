import React from 'react';
import { BottomSheet, OptionList, type SelectOption } from '@components/ui';
import { CAMPI, type CampusId } from '../domain/campus';

const OPTIONS: SelectOption<CampusId>[] = CAMPI.map(({ id, name, detail }) => ({
  value: id,
  label: name,
  description: detail,
}));

type ListProps = {
  value: CampusId | null;
  onSelect: (campus: CampusId) => void;
};

/** Os nove campi, com o de agora marcado. */
export function CampusList({ value, onSelect }: ListProps) {
  return (
    <OptionList
      options={OPTIONS}
      value={value}
      accessibilityLabel="Campus"
      onSelect={onSelect}
    />
  );
}

/** Folha "Campus", no menu: escolher troca e fecha. */
export function CampusSheet({
  visible,
  onClose,
  value,
  onSelect,
}: ListProps & { visible: boolean; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Campus">
      <CampusList
        value={value}
        onSelect={campus => {
          onClose();
          onSelect(campus);
        }}
      />
    </BottomSheet>
  );
}
