import { PaperStub } from '@/components/PaperStub';
import { SAMPLE_CREW, sampleFigures } from '@/lib/sampleCrew';

const figures = sampleFigures(SAMPLE_CREW[0], 'TX', []);

/** Two halves: what someone fills in, and a sample stub that already shows it. */
export function StubSide({ company, children }: { company?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center px-4 py-8 md:px-8">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </div>
      <div className="field hidden lg:flex">
        <PaperStub
          printKey="sample" sample name={SAMPLE_CREW[0].name} company={company || 'Your company'}
          pay_period_start="2027-01-04" pay_period_end="2027-01-17" pay_date="2027-01-22" figures={figures}
        />
      </div>
    </div>
  );
}
