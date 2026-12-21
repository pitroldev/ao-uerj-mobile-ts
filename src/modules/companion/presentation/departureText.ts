import type { DepartureRoute, DeclineReason } from '../domain/departure';

export const ROUTE_TEXT = {
  station: {
    title: 'Estação Maracanã',
    gate: 'Portão 1',
    spot: 'portao-1',
    icon: 'subway',
    detail: 'Metrô e trem no mesmo grupo',
    summary: 'Metrô e trem',
    direction: 'até a Estação Maracanã',
  },
  bus: {
    title: 'Ponto de ônibus',
    gate: 'Portão 5',
    spot: 'portao-5',
    icon: 'directions_bus',
    detail: 'Rua São Francisco Xavier',
    summary: 'Ônibus',
    direction: 'até o ponto da São Francisco Xavier',
  },
} as const satisfies Record<DepartureRoute, unknown>;

export const DECLINE_TEXT: { value: DeclineReason; label: string }[] = [
  { value: 'company', label: 'Já vou com alguém' },
  { value: 'time', label: 'Vou sair em outro horário' },
  { value: 'route', label: 'Vou por outro caminho' },
  { value: 'alone', label: 'Prefiro ir só' },
  { value: 'known', label: 'Só iria com quem conheço' },
  { value: 'other', label: 'Outro motivo' },
];
