function textValue(value) {
  return value === undefined || value === null ? null : String(value).trim() || null;
}

/**
 * Nesine's period-market filter group 664 uses SOV2 for the period and SOV3
 * for its line. Preserve those fields instead of silently dropping period
 * goal/corner markets from the source capture.
 */
export function extractNesineMarketPeriodLine(market) {
  const sov3 = textValue(market?.SOV3);
  const sov = textValue(market?.SOV);
  const sov3Number = sov3 === null ? NaN : Number(sov3);
  const sovNumber = sov === null ? NaN : Number(sov);
  const rawLabel = textValue(market?.MN);
  const labelLine = rawLabel?.match(/(?:^|\\s)(-?\\d+[,.]\\d+)(?=\\s|$)/)?.[1]?.replace(",", ".") ?? null;
  const isHandicap = /handikap/i.test(rawLabel ?? "");
  const line = isHandicap
    ? (Number.isFinite(sov3Number) && sov3Number !== 0 ? sov3
      : Number.isFinite(sovNumber) ? sov : labelLine ?? sov)
    : Number.isFinite(sov3Number) && sov3Number > 0
      ? sov3
      : Number.isFinite(sovNumber) && sovNumber > 0 ? sov : labelLine ?? sov;

  const period = textValue(
    market?.PERIOD ??
    market?.period ??
    market?.periodName ??
    market?.period_name ??
    market?.SOV2
  );

  return { line, period };
}
