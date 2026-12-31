import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Loader2 } from 'lucide-react';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { PaperStub, money, shortDate } from '@/components/PaperStub';
import { TaxesDue } from '@/components/TaxesDue';
import { Button } from '@/components/ui/button';
import { useCompany } from '@/hooks/useCompany';
import { useDownloadPdf } from '@/hooks/useDownloadPdf';
import { useDownloadZip } from '@/hooks/useDownloadZip';
import { usePaystubs, type PaystubWithEmployee } from '@/hooks/usePaystubs';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function History() {
  const { data: company } = useCompany();
  const { data: stubs, isLoading } = usePaystubs();
  const downloadPdf = useDownloadPdf();
  const downloadZip = useDownloadZip();
  const { toast } = useToast();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const field = useRef<HTMLDivElement>(null);

  const paydays = useMemo(() => {
    const byDate = new Map<string, PaystubWithEmployee[]>();
    (stubs || []).forEach((stub) => byDate.set(stub.pay_date, [...(byDate.get(stub.pay_date) || []), stub]));
    return [...byDate];
  }, [stubs]);
  const picked = stubs?.find((stub) => stub.id === pickedId) || stubs?.[0];

  // On a phone the stub prints below the list, so go to it once someone is picked
  useEffect(() => {
    if (pickedId && window.innerWidth < 1024) field.current?.scrollIntoView({ behavior: 'smooth' });
  }, [pickedId]);

  const failed = (error: Error) =>
    toast({ variant: 'destructive', title: 'The download did not start', description: error.message });

  if (!isLoading && !picked) {
    return (
      <DashboardLayout>
        <h1>No stubs yet</h1>
        <p className="mb-7 mt-4 text-lg text-muted-foreground">They show up here after your first payday, ready to download again whenever someone asks.</p>
        <Button size="lg" asChild><Link to="/dashboard">Go to payday</Link></Button>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout bleed>
      <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]">
        <div className="px-4 py-8 md:px-8 md:py-12">
          <h1>Pay stubs</h1>
          {paydays.map(([date, group], index) => (
            <details key={date} open={index === 0} className="group mt-6 border-t border-foreground">
              <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 py-2 [&::-webkit-details-marker]:hidden">
                <span className="text-xl font-extrabold tracking-tight">{shortDate(date)}, {date.slice(0, 4)}</span>
                <span className="text-muted-foreground">{group.length === 1 ? '1 stub' : `${group.length} stubs`}, {money(group.reduce((sum, stub) => sum + stub.net_pay, 0))}</span>
              </summary>
              {group.map((stub) => (
                <button
                  key={stub.id} type="button" aria-pressed={stub === picked} onClick={() => setPickedId(stub.id)}
                  className={cn('-mx-3 flex min-h-12 w-[calc(100%+1.5rem)] items-center justify-between gap-4 border-t px-3 text-left text-lg transition hover:bg-accent/60', stub === picked && 'bg-accent font-bold')}
                >
                  <span>{stub.employees.first_name} {stub.employees.last_name}</span><span>{money(stub.net_pay)}</span>
                </button>
              ))}
              <TaxesDue stubs={group} />
              <Button
                variant="outline" className="mb-2 mt-4" disabled={downloadZip.isPending}
                onClick={() => downloadZip.mutate(group.map((stub) => stub.id), { onError: failed })}
              >
                {downloadZip.isPending ? <Loader2 className="animate-spin" /> : <Download />} Download this payday
              </Button>
            </details>
          ))}
        </div>
        <div className="field scroll-mt-28" ref={field}>
          {picked && (
            <div className="contents lg:sticky lg:top-24 lg:block lg:w-full lg:max-w-[470px]">
              <PaperStub
                printKey={picked.id} name={`${picked.employees.first_name} ${picked.employees.last_name}`} company={company?.name || ''}
                pay_period_start={picked.pay_period_start} pay_period_end={picked.pay_period_end} pay_date={picked.pay_date} figures={picked}
              />
              <div className="mt-2 text-center">
                <Button size="lg" disabled={downloadPdf.isPending} onClick={() => downloadPdf.mutate(picked.id, { onError: failed })}>
                  {downloadPdf.isPending ? <Loader2 className="animate-spin" /> : <Download />} Download PDF
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
