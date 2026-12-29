import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { DashboardLayout, PageTitle } from '@/components/layouts/DashboardLayout';
import { Button } from '@/components/ui/button';
import { useEmployees } from '@/hooks/useEmployees';
import { usePaystubs } from '@/hooks/usePaystubs';
import { ALL_COLUMNS, SHORT_COLUMNS, TAX_TIPS, downloadCrewSheet, downloadTemplate } from '@/lib/templateSheet';

export default function Template() {
  const { data: employees } = useEmployees();
  const { data: stubs } = usePaystubs();
  const crew = (employees || []).filter((person) => person.is_active !== false);

  return (
    <DashboardLayout>
      <PageTitle title="The payroll spreadsheet">
        One row for each person. Fill it in with Excel or Google Sheets, then <Link className="font-semibold text-pen hover:underline" to="/generate">upload it</Link>.
      </PageTitle>

      <div className="flex flex-wrap gap-3">
        {crew.length > 0 && (
          <Button size="lg" onClick={() => downloadCrewSheet(crew, stubs || [])}><Download /> With my {crew.length === 1 ? 'one person' : `${crew.length} people`} filled in</Button>
        )}
        <Button size="lg" variant={crew.length > 0 ? 'outline' : 'default'} onClick={() => downloadTemplate(SHORT_COLUMNS)}><Download /> Short sheet</Button>
        <Button size="lg" variant="outline" onClick={() => downloadTemplate(ALL_COLUMNS)}><Download /> Every column</Button>
      </div>
      <p className="mt-3 text-muted-foreground">
        The short one is enough for hourly pay. Use every column for salaries, commission, insurance or taxes you type in yourself.{' '}
        <button type="button" className="font-semibold text-pen hover:underline" onClick={() => downloadTemplate(ALL_COLUMNS, [], 'csv')}>Get it as a CSV file</button>
      </p>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_1.1fr]">
        <section>
          <h2 className="mb-4 text-2xl font-extrabold tracking-tight">What to know about taxes</h2>
          <ul className="space-y-3">{TAX_TIPS.map((tip) => <li key={tip} className="border-t pt-3">{tip}</li>)}</ul>
        </section>
        <section>
          <h2 className="mb-4 text-2xl font-extrabold tracking-tight">The columns</h2>
          <table className="w-full text-left">
            <tbody>
              {ALL_COLUMNS.map(({ field, label, required, example }) => (
                <tr key={field} className="border-t">
                  <td className="py-2 pr-4 font-semibold">{label}{required && <span className="font-normal text-pen"> needed</span>}</td>
                  <td className="py-2 text-muted-foreground">{example || 'Can be blank'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </DashboardLayout>
  );
}
