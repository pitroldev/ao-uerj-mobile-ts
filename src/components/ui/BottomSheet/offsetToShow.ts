/** Folga entre o pedaço e a borda da área que rola. */
const MARGIN = 8;

/**
 * Para onde a folha rola para um pedaço dela ficar à vista; `null` se ele já
 * está. Quando ele não cabe inteiro, aparece o começo.
 */
export function offsetToShow(
  piece: { top: number; height: number },
  area: { y: number; height: number },
): number | null {
  const start = Math.max(0, piece.top - MARGIN);
  const end = piece.top + piece.height + MARGIN - area.height;
  const y = Math.min(start, Math.max(area.y, end));
  return Math.abs(y - area.y) > 1 ? y : null;
}
