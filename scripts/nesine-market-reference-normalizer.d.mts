export interface NesinePeriodMarketFields {
  MN?: string | null;
  SOV?: string | number | null;
  SOV2?: string | number | null;
  SOV3?: string | number | null;
  PERIOD?: string | number | null;
  period?: string | number | null;
  periodName?: string | number | null;
  period_name?: string | number | null;
}
export function extractNesineMarketPeriodLine(
  market: NesinePeriodMarketFields | null | undefined
): { line: string | null; period: string | null };
