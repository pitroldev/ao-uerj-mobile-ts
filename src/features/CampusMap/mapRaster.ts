import { createContext } from 'react';
import type { Bounds } from '@root/modules/campus-map/domain/types';

/** Metros por dp do desenho: as espessuras e os textos, que são em dp. */
export const MapUnit = createContext(1);

/**
 * O que entra no desenho, em metros, com a margem: os textos de fora nem são
 * criados. `null`: um desenho sem textos (o de reserva, em baixa resolução).
 */
export const MapRegion = createContext<Bounds | null>(null);
