/** "4 créditos · 60 horas" (só o que for conhecido). */
export function creditsAndHours(
  credits?: number | null,
  workload?: number | null,
): string {
  return [
    credits != null
      ? `${credits} ${credits === 1 ? 'crédito' : 'créditos'}`
      : '',
    workload != null ? `${workload} horas` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
