import { useState } from 'react';
import { useCreateEmployee, type Employee } from '@/hooks/useEmployees';
import { PaidBy } from '@/components/PaidBy';
import { useToast } from '@/hooks/use-toast';
import { getSupportedStates } from '@/lib/taxCalculator';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const STATES = getSupportedStates();
const FILING = [
  ['single', 'Single'],
  ['married_filing_jointly', 'Married, filing jointly'],
  ['married_filing_separately', 'Married, filing separately'],
  ['head_of_household', 'Head of household'],
] as const;

interface AddPersonProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The company's state, since most people work where the company is. */
  usualState?: string | null;
  /** A name already said out loud, so it isn't typed twice. */
  usualName?: string;
  /** Given when only one person is being added. The box closes after them. */
  onAdded?: (person: { id: string; first_name: string; last_name: string }) => void;
}

/** Only what a paycheck needs. The rest can be added on the person's own page. */
export function AddPerson({ open, onOpenChange, usualState, usualName = '', onAdded }: AddPersonProps) {
  const createEmployee = useCreateEmployee();
  const { toast } = useToast();
  const [usualFirst, ...usualLast] = usualName.trim().split(/\s+/);
  const blank = { first_name: usualFirst, last_name: usualLast.join(' '), paid_by: 'hour', pay: '', state: usualState || '', filing_status: 'single' };
  const [form, setForm] = useState(blank);
  const [added, setAdded] = useState<string[]>([]);
  const set = (field: keyof typeof blank) => (value: string) => setForm((now) => ({ ...now, [field]: value }));

  const close = (next: boolean) => {
    if (!next) {
      setAdded([]);
      setForm(blank);
    }
    onOpenChange(next);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.state) {
      toast({ variant: 'destructive', title: 'Pick the state they work in', description: 'State tax depends on it.' });
      return;
    }
    try {
      const person = await createEmployee.mutateAsync({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        pay_rate: form.paid_by === 'hour' ? Number(form.pay) : null,
        annual_salary: form.paid_by === 'year' ? Number(form.pay) : null,
        state: form.state,
        filing_status: form.filing_status as Employee['filing_status'],
        pay_frequency: 'bi-weekly',
        federal_allowances: 0,
        state_allowances: 0,
        is_active: true,
        employee_id_number: null, email: null, address_line1: null, address_line2: null, city: null, zip_code: null,
        ssn_last_four: null, department: null, job_title: null, hire_date: null,
      });
      if (onAdded) {
        onAdded(person);
        close(false);
        return;
      }
      setAdded((names) => [...names, form.first_name.trim()]);
      setForm({ ...blank, state: form.state, paid_by: form.paid_by });
      document.getElementById('person-first')?.focus();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'They weren’t added', description: error.message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold">Add someone you pay</DialogTitle>
          <DialogDescription className="text-base">
            {added.length > 0 ? `Added ${added.join(', ')}. Add the next person, or close this.` : 'They stay here for every payday after this one.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="person-first">First name</Label>
              <Input id="person-first" required value={form.first_name} onChange={(e) => set('first_name')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-last">Last name</Label>
              <Input id="person-last" required value={form.last_name} onChange={(e) => set('last_name')(e.target.value)} />
            </div>
            <div className="col-span-2"><PaidBy value={form.paid_by} onChange={set('paid_by')} /></div>
            <div className="space-y-1.5">
              <Label htmlFor="person-pay">{form.paid_by === 'year' ? 'Salary a year' : 'Hourly rate'}</Label>
              <Input id="person-pay" type="number" inputMode="decimal" min="0.01" step="0.01" required placeholder={form.paid_by === 'year' ? '52000' : '22.00'} value={form.pay} onChange={(e) => set('pay')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-state">Works in</Label>
              <Select value={form.state} onValueChange={set('state')}>
                <SelectTrigger id="person-state"><SelectValue placeholder="State" /></SelectTrigger>
                <SelectContent>
                  {STATES.map(({ code, name }) => <SelectItem key={code} value={code}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="person-filing">Filing status, from their W-4</Label>
            <Select value={form.filing_status} onValueChange={set('filing_status')}>
              <SelectTrigger id="person-filing"><SelectValue /></SelectTrigger>
              <SelectContent>
                {FILING.map(([value, name]) => <SelectItem key={value} value={value}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            {added.length > 0 && <Button type="button" variant="outline" onClick={() => close(false)}>Done</Button>}
            <Button type="submit" disabled={createEmployee.isPending}>{added.length > 0 ? 'Add another' : 'Add'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
