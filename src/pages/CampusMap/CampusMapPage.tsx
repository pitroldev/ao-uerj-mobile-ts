import React, { useCallback, useState } from 'react';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import {
  BottomSheet,
  FilterChip,
  OptionList,
  type SelectOption,
} from '@components/ui';
import { useHeaderBack } from '@templates/Header/headerStore';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useIdentity } from '@root/app/providers/AppServicesProvider';
import { campusOf } from '@root/modules/campus/domain/campus';
import { useCampus } from '@root/modules/campus/presentation/useCampus';
import {
  hasMap,
  MAPPED_CAMPUSES,
  type MappedCampus,
} from '@root/modules/campus-map/domain/mappedCampus';
import { mapCampusOf } from '@root/modules/campus-map/domain/parseLocation';
import type { RootDrawerParamList } from '@root/routes';
import { CampusContext } from '@features/CampusNow/CampusContext';
import { MapScreen } from './CampusMap';
import { SmallCampusMap } from './SmallCampusMap';

const OPTIONS: SelectOption<MappedCampus>[] = MAPPED_CAMPUSES.map(id => ({
  value: id,
  label: campusOf(id).name,
}));

/**
 * O Mapa abre no campus da aula ou do lugar pedido; sem pedido, no do aluno,
 * se o app tem o mapa de lá. O chip com o nome do campus leva ao outro. Quem
 * veio da tela da disciplina volta para ela.
 */
export function CampusMapPage() {
  const navigation = useNavigation<NavigationProp<RootDrawerParamList>>();
  const { params } = useRoute<RouteProp<RootDrawerParamList, 'Mapa'>>();
  const { account } = useIdentity();
  const { loading, campus: own } = useCampus();
  const [visit, setVisit] = useState(0);
  // Reopening the same classroom from Home must honor the requested location,
  // even if the student explored another block on the previous visit.
  useFocusEffect(
    useCallback(() => {
      setVisit(value => value + 1);
    }, []),
  );
  // a troca pelo chip vale até sair do Mapa
  const [chosen, setChosen] = useState<{ campus: MappedCampus; in: number }>();
  const [choosing, setChoosing] = useState(false);

  // lidos à parte: o React Compiler 1.0 não compila `?.` na condição abaixo
  const location = params?.location;
  const place = params?.place;
  const asked =
    mapCampusOf(location, params?.subjectId) ??
    // os lugares dos avisos e da Companhia são todos do Maracanã
    (location || place ? 'maracana' : null);
  const switched = chosen?.in === visit ? chosen.campus : null;
  const campus = switched ?? asked ?? (hasMap(own) ? own : 'maracana');
  // o campus salvo chega logo: sem esperar, o mapa do Maracanã piscaria antes
  const waiting = !switched && !asked && Boolean(account) && loading;

  const sourceRoute = params?.sourceRoute;
  const goBack = sourceRoute
    ? // `merge` mantém a disciplina da tela de onde ele veio
      () => navigation.navigate(sourceRoute, undefined, { merge: true })
    : undefined;
  useHeaderBack(goBack, 'Voltar para a disciplina');

  const chip = (
    <FilterChip
      menu
      icon="location_on"
      label={campusOf(campus).name}
      accessibilityLabel={`Campus: ${campusOf(campus).name}`}
      onPress={() => setChoosing(true)}
    />
  );
  // o local pedido só vale no mapa dele
  const request = switched ? undefined : params;
  return (
    <>
      {waiting ? (
        <ScreenPanel scroll={false} padded={false}>
          {null}
        </ScreenPanel>
      ) : campus === 'maracana' ? (
        <CampusContext>
          <MapScreen
            key={`${request?.location ?? request?.place ?? 'campus'}-${visit}`}
            initialLocation={request?.location}
            initialPlace={request?.place}
            campusChip={chip}
            onBack={goBack}
          />
        </CampusContext>
      ) : (
        <SmallCampusMap
          key={`${campus}-${request?.location ?? 'campus'}-${visit}`}
          campus={campus}
          location={request?.location}
          subjectId={request?.subjectId}
          campusChip={chip}
          onBack={goBack}
        />
      )}
      <BottomSheet
        visible={choosing}
        title="Campus"
        onClose={() => setChoosing(false)}
      >
        <OptionList
          options={OPTIONS}
          value={campus}
          accessibilityLabel="Campus do mapa"
          onSelect={next => {
            setChoosing(false);
            if (next !== campus) setChosen({ campus: next, in: visit });
          }}
        />
      </BottomSheet>
    </>
  );
}
