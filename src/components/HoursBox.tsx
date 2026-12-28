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
