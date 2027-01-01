import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { money, shortDate } from '@/components/PaperStub';
import { PaymentRecord, YearNote } from '@/components/PaymentRecord';
import { W9Text } from '@/components/W9Text';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useCompany } from '@/hooks/useCompany';
import { useContractorPayments, useContractors, useDeleteContractorRecord, useUpdateContractor } from '@/hooks/useContractors';
import { useToast } from '@/hooks/use-toast';
import { yearTotals } from '@/lib/contractorPay';
import { WORDS } from '@/lib/sayWords';
import { cn } from '@/lib/utils';

export default function ContractorDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data: company } = useCompany();
  const { data: contractors, isError } = useContractors();
  const { data: payments, isError: paymentsFailed } = useContractorPayments();
  const update = useUpdateContractor();
  const deletePayment = useDeleteContractorRecord('contractor_payments');
  const deleteContractor = useDeleteContractorRecord('contractors');
  const [picked, setPicked] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const person = contractors?.find((one) => one.id === id);
  const back = <Link to="/employees" className="flex h-11 w-fit items-center font-semibold text-pen hover:underline">All people</Link>;
  if (isError || paymentsFailed || (contractors && !person)) {
    return <DashboardLayout>{back}<p className="text-lg">{person || !contractors ? 'This didn’t load. Try again in a minute.' : 'This contractor isn’t here. They may have been deleted.'}</p></DashboardLayout>;
  }
  if (!person || !payments || !company) return <DashboardLayout>{null}</DashboardLayout>;

  const mine = payments.filter((one) => one.contractor_id === person.id);
  const years = [...new Set(mine.map((one) => one.paid_on.slice(0, 4)))];
  const open = mine.find((one) => one.id === picked) || mine[0];
  const failed = (error: Error) => toast({ variant: 'destructive', title: 'Nothing was changed', description: error.message });
  // The list is newest first, so a payment's year so far is everything from it down
  const soFar = open ? yearTotals(mine.slice(mine.indexOf(open)), person.id, Number(open.paid_on.slice(0, 4))).paid : 0;
  const wrong = mine.find((one) => one.id === deleting);

  return (
    <DashboardLayout bleed>
      <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]">
        <div className="px-4 py-6 md:px-8 md:py-10">
          {back}
          <h1>{person.name}</h1>
          <p className="mt-2 text-lg text-muted-foreground">Contractor, 1099{!person.is_active && ', off payday'}</p>
          <label className="mt-4 flex min-h-11 w-fit cursor-pointer items-center gap-3 text-lg font-semibold">
            <Checkbox checked={person.has_w9} disabled={update.isPending} onCheckedChange={(on) => update.mutate({ id: person.id, has_w9: on === true }, { onError: failed })} />
            I have their signed W-9
          </label>
          {!person.has_w9 && <W9Text key={person.id} name={person.name} company={company.name} language={person.language} />}

          {years.length === 0 && <p className="mt-6 text-lg">No payments yet. <Link className="font-semibold text-pen hover:underline" to="/say">Say who you paid</Link>.</p>}
          {years.map((year) => {
            const totals = yearTotals(mine, person.id, Number(year));
            return (
              <section key={year} className="mt-7 border-t border-foreground pt-3">
                <h2 className="flex justify-between text-xl font-extrabold tracking-tight"><span>{year}</span><span>{money(totals.paid)}</span></h2>
                <YearNote totals={totals} year={Number(year)} />
                <ul className="mt-2">
                  {mine.filter((one) => one.paid_on.startsWith(year)).map((one) => (
                    <li key={one.id} className={cn('-mx-3 flex items-center border-t px-3', one === open && 'bg-accent')}>
                      <button type="button" aria-pressed={one === open} onClick={() => setPicked(one.id)} className="flex min-h-14 flex-1 items-center justify-between gap-4 py-2 text-left">
                        <span>
                          <span className="block text-lg font-bold">{shortDate(one.paid_on)}</span>
                          <span className="text-sm text-muted-foreground">{[one.method && WORDS.en.methods[one.method], one.job].filter(Boolean).join(', ')}</span>
                        </span>
                        <span className="text-lg font-bold">{money(one.amount)}</span>
                      </button>
                      <button type="button" aria-label={`Delete the ${money(one.amount)} payment on ${shortDate(one.paid_on)}`} className="ml-1 grid h-11 w-11 place-items-center text-muted-foreground hover:text-destructive" onClick={() => setDeleting(one.id)}><Trash2 className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => update.mutate({ id: person.id, is_active: !person.is_active }, { onError: failed })}>{person.is_active ? 'Take off payday' : 'Put back on payday'}</Button>
            <Button variant="outline" onClick={() => setDeleting('everything')}>Delete {person.name}</Button>
          </div>
        </div>
        <div className="field">
          {open && (
            <>
              <PaymentRecord printKey={open.id} name={person.name} company={company.name} {...open} year={soFar} />
              <Button size="lg" onClick={() => window.print()}>Print or save as PDF</Button>
            </>
          )}
        </div>
      </div>
      <AlertDialog open={!!deleting} onOpenChange={(next) => { if (!next) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{wrong ? `Delete the ${money(wrong.amount)} payment?` : `Delete ${person.name} and every payment to them?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {wrong ? 'It comes off their yearly total, and nothing brings it back.' : 'Nothing brings them back, and you may need these records for your taxes. If they only stopped working for you, take them off payday instead.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep {wrong ? 'it' : 'them'}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => {
              if (wrong) deletePayment.mutate(wrong.id, { onError: failed });
              else deleteContractor.mutate(person.id, { onSuccess: () => navigate('/employees'), onError: failed });
            }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
