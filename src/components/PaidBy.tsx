import { cn } from '@/lib/utils';

interface PaidByProps {
  /** 'hour' or 'year' */
  value: string;
  onChange: (value: string) => void;
}

/** Hourly or salaried. */
export function PaidBy({ value, onChange }: PaidByProps) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">Paid by</legend>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
        {[['hour', 'The hour'], ['year', 'Salary']].map(([key, name]) => (
          <button
            key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
            className={cn('h-11 rounded-lg font-semibold transition', value === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          >
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
