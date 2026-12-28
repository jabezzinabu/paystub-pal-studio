// The latest year-to-date totals for each person, whether they came from a stub or were entered by hand.
export interface YtdRecord {
  employee_id: string | null;
  date: string;
  ytd_gross_pay: number | null;
  ytd_federal_tax: number | null;
  ytd_state_tax: number | null;
  ytd_social_security: number | null;
  ytd_medicare: number | null;
  ytd_net_pay: number | null;
}

export function latestTotals(records: YtdRecord[]): Map<string, YtdRecord> {
  const latest = new Map<string, YtdRecord>();
  for (const record of records) {
    if (!record.employee_id) continue;
    const seen = latest.get(record.employee_id);
    if (!seen || record.date > seen.date) latest.set(record.employee_id, record);
  }
  return latest;
}
