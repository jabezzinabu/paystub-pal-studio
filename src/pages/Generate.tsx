import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { DashboardLayout, PageTitle } from '@/components/layouts/DashboardLayout';
import { money } from '@/components/PaperStub';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useMakeStubs } from '@/hooks/useMakeStubs';
import { useDownloadZip } from '@/hooks/useDownloadZip';
import { payTotals, readSheet, type SheetRow, type ValidationError } from '@/lib/payrollSheet';
import type { TaxNote } from '@/lib/sheetTaxes';
import { Download, Loader2, Upload } from 'lucide-react';

const TAX_COLUMNS = [
  ['federal_tax', 'Federal'],
  ['state_tax', 'State'],
  ['state_programs', 'State Programs'],
  ['social_security', 'Social Security'],
  ['medicare', 'Medicare'],
] as const;

export default function Generate() {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<SheetRow[]>([]);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [taxNotes, setTaxNotes] = useState<TaxNote[]>([]);
  const [workedOut, setWorkedOut] = useState(false);
  const [step, setStep] = useState<'upload' | 'preview' | 'generating' | 'complete'>('upload');
  const [progress, setProgress] = useState(0);
  const [made, setMade] = useState<{ ids: string[]; pdfsReady: boolean }>({ ids: [], pdfsReady: true });

  const { toast } = useToast();
  const navigate = useNavigate();
  const { fillTaxes, alreadyMade, makeStubs } = useMakeStubs();
  const downloadZip = useDownloadZip();
  const repeats = alreadyMade(parsedData);

  const handleFile = (uploadedFile: File) => {
    setFile(uploadedFile);
    
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];

        if (jsonData.length < 2) {
          toast({
            variant: 'destructive',
            title: 'Invalid file',
            description: 'The file must contain at least a header row and one data row.',
          });
          return;
        }

        let { rows: parsed, errors: validationErrors } = readSheet(jsonData);
        let notes: TaxNote[] = [];
        let filledIn = false;
        if (validationErrors.length === 0) {
          try {
            ({ rows: parsed, errors: validationErrors, notes, workedOut: filledIn } = await fillTaxes(parsed));
          } catch {
            toast({
              variant: 'destructive',
              title: 'Could not work out the taxes',
              description: 'Your employee records did not load. Upload the file again.',
            });
            return;
          }
        }
        setErrors(validationErrors);
        setParsedData(parsed);
        setTaxNotes(notes);
        setWorkedOut(filledIn);
        setStep('preview');

        if (validationErrors.length === 0) {
          toast({
            title: 'File parsed successfully',
            description: `Found ${parsed.length} employee records ready for processing.`,
          });
        } else {
          toast({
            variant: 'destructive',
            title: 'Validation errors found',
            description: `${validationErrors.length} issues need to be resolved before generating paystubs.`,
          });
        }
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Error parsing file',
          description: 'Unable to read the file. Please make sure it\'s a valid Excel or CSV file.',
        });
      }
    };
    reader.readAsArrayBuffer(uploadedFile);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && (droppedFile.name.endsWith('.xlsx') || droppedFile.name.endsWith('.csv'))) {
      handleFile(droppedFile);
    } else {
      toast({
        variant: 'destructive',
        title: 'Invalid file type',
        description: 'Please upload an Excel (.xlsx) or CSV file.',
      });
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      handleFile(selectedFile);
    }
  };

  const handleGenerate = async () => {
    setStep('generating');
    setProgress(0);
    try {
      setMade(await makeStubs(parsedData, setProgress));
      setStep('complete');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'The stubs were not made', description: error.message });
      setStep('preview');
    }
  };

  const handleZip = async () => {
    try {
      await downloadZip.mutateAsync(made.ids);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'The download did not start', description: error.message });
    }
  };

  const resetUpload = () => {
    setFile(null);
    setParsedData([]);
    setErrors([]);
    setTaxNotes([]);
    setWorkedOut(false);
    setStep('upload');
    setProgress(0);
  };

  const shownRows = workedOut ? parsedData : parsedData.slice(0, 5);

  if (step === 'complete') {
    return (
      <DashboardLayout>
        <PageTitle
          title={made.ids.length === 1 ? '1 stub, ready to hand out' : `${made.ids.length} stubs, ready to hand out`}
          actions={
            <>
              <Button size="lg" variant="outline" onClick={() => navigate('/history')}>See each stub</Button>
              <Button size="lg" onClick={handleZip} disabled={downloadZip.isPending}>
                {downloadZip.isPending ? <Loader2 className="animate-spin" /> : <Download />} Download them all
              </Button>
            </>
          }
        >
          {made.pdfsReady
            ? 'Each person’s totals for the year are saved, and the next payday adds to them.'
            : 'They’re saved, but some PDFs weren’t drawn. The download draws them again.'}
        </PageTitle>
        <button type="button" className="h-11 font-semibold text-pen hover:underline" onClick={resetUpload}>Upload another spreadsheet</button>
      </DashboardLayout>
    );
  }

  if (step === 'generating') {
    return (
      <DashboardLayout>
        <PageTitle title="Making the stubs">Saving your crew and drawing each PDF.</PageTitle>
        <Progress value={progress} className="max-w-md" />
      </DashboardLayout>
    );
  }

  if (step === 'upload') {
    return (
      <DashboardLayout>
        <PageTitle title="Upload a spreadsheet">Leave the tax columns blank and we work them out. You check every row before a stub is made.</PageTitle>
        <label
          htmlFor="file-input"
          className={cn('flex min-h-72 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-foreground p-8 text-center transition hover:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', isDragging && 'bg-canary')}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <Upload className="mb-2 h-9 w-9" />
          <span className="text-2xl font-extrabold tracking-tight">Drop your file here, or choose one</span>
          <span className="text-muted-foreground">Excel (.xlsx) or CSV</span>
          <input id="file-input" type="file" accept=".xlsx,.csv" onChange={handleFileInput} className="sr-only" />
        </label>
        <p className="mt-5">
          Need the spreadsheet? <Link to="/template" className="font-semibold text-pen hover:underline">Get it here</Link>, blank or with your crew already filled in.
        </p>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <PageTitle
        title={errors.length > 0 ? 'A few things to fix first' : 'Check it, then make the stubs'}
        actions={
          <>
            <Button size="lg" variant="outline" onClick={resetUpload}>Use another file</Button>
            <Button size="lg" onClick={handleGenerate} disabled={errors.length > 0 || parsedData.length === 0}>
              Make {parsedData.length} {parsedData.length === 1 ? 'stub' : 'stubs'}
            </Button>
          </>
        }
      >
        {file?.name}, {parsedData.length === 1 ? '1 row' : `${parsedData.length} rows`}
      </PageTitle>

      <div className="space-y-4">
        {errors.length > 0 && (
          <Notice title="Fix these in your spreadsheet, then upload it again" bad>
            {errors.slice(0, 10).map((error, index) => <li key={index}>Row {error.row}: {error.message}</li>)}
            {errors.length > 10 && <li>And {errors.length - 10} more</li>}
          </Notice>
        )}
        {repeats.length > 0 && (
          <Notice title="Some of these stubs already exist" bad>
            <li>
              {repeats.map((row) => `${row.first_name} ${row.last_name}`).join(', ')} already {repeats.length === 1 ? 'has' : 'have'} a stub for this pay date. Going on makes a second one.
            </li>
          </Notice>
        )}
        {workedOut && (
          <Notice title="We worked out the taxes you left blank">
            <li>To change one, type it in your spreadsheet and upload it again.</li>
            {taxNotes.map(({ message, rows }) => (
              <li key={message}>{message} <span className="text-muted-foreground">({rows.length === 1 ? 'Row' : 'Rows'} {rows.join(', ')})</span></li>
            ))}
          </Notice>
        )}
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-right">
          <thead className="text-sm text-muted-foreground">
            <tr className="border-b border-foreground [&>th]:py-2 [&>th]:pl-5 [&>th]:font-normal">
              <th className="!pl-0 text-left">Name</th><th className="text-left">Pay period</th><th>Hours</th><th>Rate</th><th>Gross</th>
              {workedOut && TAX_COLUMNS.map(([field, name]) => <th key={field}>{name}</th>)}
              <th>Take-home</th>
            </tr>
          </thead>
          <tbody>
            {shownRows.map((row, index) => {
              const { grossPay, netPay } = payTotals(row);
              return (
                <tr key={index} className="border-b [&>td]:py-3 [&>td]:pl-5">
                  <td className="!pl-0 text-left font-bold">{row.first_name} {row.last_name}</td>
                  <td className="text-left text-muted-foreground">{row.pay_period_start} to {row.pay_period_end}</td>
                  <td>{row.regular_hours}{row.overtime_hours > 0 && ` + ${row.overtime_hours}`}</td>
                  <td>{money(row.regular_rate)}</td>
                  <td>{money(grossPay)}</td>
                  {workedOut && TAX_COLUMNS.map(([field]) => <td key={field}>{money(row[field])}</td>)}
                  <td className="font-bold">{money(netPay)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {parsedData.length > shownRows.length && <p className="mt-3 text-muted-foreground">And {parsedData.length - shownRows.length} more rows</p>}
    </DashboardLayout>
  );
}

function Notice({ title, bad, children }: { title: string; bad?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-2xl p-4', bad ? 'border-2 border-destructive' : 'bg-accent')}>
      <p className="font-bold">{title}</p>
      <ul className="mt-1 space-y-1">{children}</ul>
    </div>
  );
}
