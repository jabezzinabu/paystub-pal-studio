import { useMemo } from 'react';
import { latestTotals } from '@/lib/ytdTotals';
import { useYtdImports } from './useImportPaystubs';
import { usePaystubs } from './usePaystubs';

/** Each person's latest year-to-date totals, from their stubs and from totals entered or imported. */
export function useYtdTotals(employeeId?: string) {
  const stubs = usePaystubs(employeeId);
  const imports = useYtdImports(employeeId);

  const totals = useMemo(() => latestTotals([
    ...(stubs.data || []).map((stub) => ({ ...stub, date: stub.pay_date })),
    ...(imports.data || []).map((record) => ({ ...record, date: record.import_date })),
  ]), [stubs.data, imports.data]);

  return { totals, isLoading: stubs.isLoading || imports.isLoading };
}
