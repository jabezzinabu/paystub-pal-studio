import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { AddPerson } from '@/components/AddPerson';
import { DashboardLayout, PageTitle } from '@/components/layouts/DashboardLayout';
import { money } from '@/components/PaperStub';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useCompany } from '@/hooks/useCompany';
import { useBulkDeleteEmployees, useEmployees, useUpdateEmployee } from '@/hooks/useEmployees';
import { useYtdTotals } from '@/hooks/useYtdTotals';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function Employees() {
  const { data: company } = useCompany();
  const { data: employees, isLoading } = useEmployees();
  const { totals } = useYtdTotals();
  const removePeople = useBulkDeleteEmployees();
  const updateEmployee = useUpdateEmployee();
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  const year = String(new Date().getFullYear());
  const doneChoosing = () => { setChoosing(false); setChosen([]); setConfirming(false); };
  const toggle = (id: string) => setChosen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

  const run = async (work: Promise<unknown>, message: string) => {
    try {
      await work;
      toast({ title: message });
      doneChoosing();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Nothing was changed', description: error.message });
    }
  };

  return (
    <DashboardLayout>
      <PageTitle
        title="People"
        actions={choosing ? (
          <>
            <Button variant="outline" onClick={doneChoosing}>Cancel</Button>
            <Button variant="outline" disabled={chosen.length === 0} onClick={() => run(
              Promise.all(chosen.map((id) => updateEmployee.mutateAsync({ id, is_active: false }))),
              'They’re off the payday list, and their stubs are kept',
            )}>Take off payday</Button>
            <Button variant="destructive" disabled={chosen.length === 0} onClick={() => setConfirming(true)}>Delete</Button>
          </>
        ) : (
          <>
            {!!employees?.length && <Button variant="outline" onClick={() => setChoosing(true)}>Remove people</Button>}
            <Button onClick={() => setAdding(true)}><UserPlus /> Add someone</Button>
          </>
        )}
      >
        Everyone you pay, and what they’ve earned this year. Open someone to change their rate or enter totals from before.
      </PageTitle>

      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3].map((row) => <Skeleton key={row} className="h-16" />)}</div>
      ) : (
        <ul className="border-b">
          {(employees || []).map((person) => {
            const total = totals.get(person.id);
            const text = (
              <>
                <span className="min-w-0">
                  <span className="block truncate text-lg font-bold">{person.first_name} {person.last_name}</span>
                  <span className="text-sm text-muted-foreground">
                    {[person.pay_rate ? `${money(person.pay_rate)} an hour` : 'No hourly rate yet', person.state, person.department].filter(Boolean).join(', ')}
                    {person.is_active === false && ', off payday'}
                  </span>
                </span>
                <span className="text-right text-lg font-bold">
                  {money(total?.date.startsWith(year) ? total.ytd_gross_pay : 0)}
                  <span className="block text-sm font-normal text-muted-foreground">this year</span>
                </span>
              </>
            );
            const look = cn('-mx-3 flex min-h-[4.5rem] items-center justify-between gap-4 border-t px-3 py-2 transition hover:bg-accent', chosen.includes(person.id) && 'bg-accent');
            return (
              <li key={person.id}>
                {choosing ? (
                  <label className={cn(look, 'cursor-pointer')}>
                    <Checkbox checked={chosen.includes(person.id)} onCheckedChange={() => toggle(person.id)} />
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-4">{text}</span>
                  </label>
                ) : <Link className={look} to={`/employees/${person.id}`}>{text}</Link>}
              </li>
            );
          })}
        </ul>
      )}
      {!isLoading && !employees?.length && <p className="py-6 text-lg">Nobody here yet. Add someone, or upload a spreadsheet and they’re added for you.</p>}

      <p className="mt-6 flex flex-wrap gap-x-6">
        <Link className="flex h-11 items-center font-semibold text-pen hover:underline" to="/generate">Upload a spreadsheet</Link>
        <Link className="flex h-11 items-center font-semibold text-pen hover:underline" to="/import">Bring in totals from an old PDF</Link>
      </p>

      <AddPerson open={adding} onOpenChange={setAdding} usualState={company?.state} />

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {chosen.length === 1 ? 'this person' : `these ${chosen.length} people`} and all their stubs?</AlertDialogTitle>
            <AlertDialogDescription>
              Their stubs and yearly totals go too, and nothing brings them back. If someone only stopped working for you, take them off payday instead, since you may need their records.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => run(removePeople.mutateAsync(chosen), 'Deleted')}
            >
              Delete with their stubs
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
