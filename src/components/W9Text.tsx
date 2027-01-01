import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { w9Text } from '@/lib/contractorPay';
import type { Lang } from '@/lib/sayPayday';
import { WORDS } from '@/lib/sayWords';
import { cn } from '@/lib/utils';

interface W9TextProps {
  name: string;
  company: string;
  language: Lang;
  /** What the page around it is in. */
  pageLanguage?: Lang;
}

/** A text asking for a W-9. The boss sends it. The app never does. */
export function W9Text({ name, company, language, pageLanguage = 'en' }: W9TextProps) {
  const { toast } = useToast();
  const words = WORDS[pageLanguage];
  const [inLanguage, setInLanguage] = useState(language);
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? w9Text(name, company, inLanguage);

  return (
    <section className="my-5 max-w-lg rounded-lg border border-foreground p-4" aria-label={words.w9(name)}>
      <h2 className="text-lg font-extrabold">{words.w9(name)}</h2>
      <p className="mt-1 text-muted-foreground">{words.w9Why}</p>
      <Textarea className="mt-3 min-h-36 text-base" aria-label={words.w9(name)} value={text} onChange={(e) => setEdited(e.target.value)} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => navigator.clipboard.writeText(text).then(
          () => toast({ title: words.copied }),
          () => toast({ variant: 'destructive', title: 'It wasn’t copied. Select the text and copy it yourself.' }),
        )}><Copy /> {words.copy}</Button>
        <LanguagePick value={inLanguage} onChange={(next) => { setInLanguage(next); setEdited(null); }} />
      </div>
    </section>
  );
}

export function LanguagePick({ value, onChange }: { value: Lang; onChange: (language: Lang) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1" role="group" aria-label="Language">
      {([['en', 'English'], ['es', 'Español']] as const).map(([key, name]) => (
        <button
          key={key} type="button" lang={key} aria-pressed={value === key} onClick={() => onChange(key)}
          className={cn('h-10 rounded-lg px-3 font-semibold transition', value === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}
        >{name}</button>
      ))}
    </div>
  );
}
