import { Minus, Plus } from 'lucide-react';

interface HoursBoxProps {
  id: string;
  /** Whose hours these are. */
  name: string;
  value: string;
  placeholder?: string;
  onChange: (hours: string) => void;
  onFocus?: () => void;
}

/** Hours typed in, or stepped one at a time. */
export function HoursBox({ id, name, value, placeholder = '0', onChange, onFocus }: HoursBoxProps) {
  const step = (by: number) => onChange(String(Math.max(0, (Number(value) || 0) + by) || ''));

  return (
    <div className="flex items-center rounded-xl border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
      <button type="button" className="grid h-11 w-11 place-items-center" aria-label={`One hour less for ${name}`} onClick={() => step(-1)}><Minus className="h-4 w-4" /></button>
      <input
        id={id} aria-label={`Hours for ${name}`} type="number" inputMode="decimal" min={0} step="any" placeholder={placeholder}
        className="h-11 w-14 bg-transparent text-center text-lg font-bold text-pen outline-none [appearance:textfield] placeholder:font-normal placeholder:text-muted-foreground/70 sm:w-16 [&::-webkit-inner-spin-button]:appearance-none"
        value={value} onFocus={onFocus} onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" className="grid h-11 w-11 place-items-center" aria-label={`One hour more for ${name}`} onClick={() => step(1)}><Plus className="h-4 w-4" /></button>
    </div>
  );
}

interface SalaryBoxProps {
  id: string;
  /** Whose salary this is. */
  name: string;
  value: string;
  /** Their share of the year's salary, paid when nothing is typed. */
  usual: number;
  onChange: (salary: string) => void;
  onFocus?: () => void;
}

/** This check's salary. It pays the usual amount unless another one is typed, and 0 leaves them out. */
export function SalaryBox({ id, name, value, usual, onChange, onFocus }: SalaryBoxProps) {
  return (
    <div className="flex items-center rounded-xl border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
      <span className="text-lg text-muted-foreground" aria-hidden>$</span>
      <input
        id={id} aria-label={`Salary this check for ${name}`} type="number" inputMode="decimal" min={0} step="0.01" placeholder={usual.toFixed(2)}
        className="h-11 w-[7.5rem] bg-transparent text-center text-lg font-bold text-pen outline-none [appearance:textfield] placeholder:text-pen sm:w-32 [&::-webkit-inner-spin-button]:appearance-none"
        value={value} onFocus={onFocus} onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
