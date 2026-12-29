import { useCompany } from './useCompany';
import { useEmployees, useSaveEmployees } from './useEmployees';
import { fetchYtdHistory, useCreatePaystubs, usePaystubs } from './usePaystubs';
import { useGeneratePdf } from './useGeneratePdf';
import { findPerson, type SheetRow, type ValidationError } from '@/lib/payrollSheet';
import { requirePlan } from '@/lib/billing';
import { stubFigures, yearlySalary } from '@/lib/payday';
import { anyNeedTaxes, frequencyFromDates, workOutTaxes, type TaxNote } from '@/lib/sheetTaxes';

/** Checks and makes a payday's stubs, wherever its rows came from. */
export function useMakeStubs() {
  const { data: company } = useCompany();
  const { data: onFile, refetch: loadEmployees } = useEmployees();
  const { data: madeBefore } = usePaystubs();
  const saveEmployees = useSaveEmployees();
  const createPaystubs = useCreatePaystubs();
  const generatePdf = useGeneratePdf();

  /** Fills in blank taxes. Only for rows without other problems, since it needs clean dates and amounts. */
  const fillTaxes = async (rows: SheetRow[]): Promise<{
    rows: SheetRow[]; errors: ValidationError[]; notes: TaxNote[]; workedOut: boolean;
  }> => {
    if (!company || !anyNeedTaxes(rows)) return { rows, errors: [], notes: [], workedOut: false };
    const [employees, history] = await Promise.all([
      loadEmployees({ throwOnError: true }),
      fetchYtdHistory(company.id, rows.map((row) => row.pay_date)),
    ]);
    const result = workOutTaxes(rows, employees.data || [], history);
    return { ...result, workedOut: result.errors.length === 0 };
  };

  /** Rows whose person already has a stub for that pay date. */
  const alreadyMade = (rows: SheetRow[]): SheetRow[] => {
    const people = onFile || [];
    return rows.filter((row) => {
      const person = people[findPerson(row, people)];
      return person && madeBefore?.some((stub) => stub.employee_id === person.id && stub.pay_date === row.pay_date);
    });
  };

  /** Matches a spreadsheet's rows to the people on file, adding anyone new. Answers with an employee for each row. */
  const savePeople = async (rows: SheetRow[]): Promise<string[]> => {
    // One entry per person, matched to the employees already on file
    const people: SheetRow[] = [];
    const personOfRow = rows.map((row) => {
      const known = findPerson(row, people);
      if (known !== -1) return known;
      people.push(row);
      return people.length - 1;
    });

    const employees = await saveEmployees.mutateAsync(people.map((row) => ({
      employee_id_number: row.employee_id_number || null,
      first_name: row.first_name,
      last_name: row.last_name,
      email: row.email || null,
      ssn_last_four: row.ssn_last_four || null,
      address_line1: row.address_line1 || null,
      city: row.city || null,
      state: row.state || null,
      zip_code: row.zip_code || null,
      department: row.department || null,
      pay_rate: row.regular_rate || null,
      annual_salary: yearlySalary(row.salary, row.pay_frequency ?? frequencyFromDates(row.pay_period_start, row.pay_period_end)),
      // Only when given: a new employee otherwise gets the usual defaults
      ...(row.pay_frequency && { pay_frequency: row.pay_frequency }),
      ...(row.filing_status && { filing_status: row.filing_status }),
      ...(row.state_allowances !== null && { state_allowances: row.state_allowances }),
    })));
    return personOfRow.map((person) => employees[person].id);
  };

  /**
   * Saves the stubs, then draws the PDFs. Give the employee for each row when they're known.
   * A PDF that fails can be drawn again later, so it isn't an error here.
   */
  const makeStubs = async (rows: SheetRow[], onProgress: (percent: number) => void, knownIds?: string[]) => {
    if (!company) throw new Error('Your company did not load. Reload the page and try again.');
    await requirePlan(rows.map((row) => row.pay_date));
    onProgress(20);
    const employeeIds = knownIds ?? await savePeople(rows);
    onProgress(40);

    // Oldest first, so blank year-to-date columns add up in order
    const history = await fetchYtdHistory(company.id, rows.map((row) => row.pay_date));
    const stubs = rows
      .map((row, index) => ({ row, employeeId: employeeIds[index] }))
      .sort((a, b) => a.row.pay_date.localeCompare(b.row.pay_date))
      .map(({ row, employeeId }) => {
        const earlier = history.get(employeeId) || [];
        const figures = stubFigures(row, earlier);
        history.set(employeeId, [...earlier, { date: row.pay_date, ...figures }]);
        return {
          employee_id: employeeId,
          pay_period_start: row.pay_period_start,
          pay_period_end: row.pay_period_end,
          pay_date: row.pay_date,
          ...figures,
          pdf_url: null,
        };
      });

    onProgress(60);
    const created = await createPaystubs.mutateAsync(stubs);
    const ids = (created || []).map((stub) => stub.id);

    onProgress(80);
    // The stubs are saved by now, so failing here would only lead to making them all twice
    const pdfsReady = ids.length === 0 || await generatePdf.mutateAsync(ids).then(() => true, () => false);
    onProgress(100);
    return { ids, pdfsReady };
  };

  return { ready: !!company, fillTaxes, alreadyMade, makeStubs };
}
