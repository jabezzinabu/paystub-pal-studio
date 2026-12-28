import { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { useCompany } from '@/hooks/useCompany';
import { useEmployees, useSaveEmployees } from '@/hooks/useEmployees';
import { fetchYtdHistory, useCreatePaystubs } from '@/hooks/usePaystubs';
import { useGeneratePdf } from '@/hooks/useGeneratePdf';
import { cents, findPerson, payTotals, readSheet, ytdFor, type SheetRow, type ValidationError } from '@/lib/payrollSheet';
import { anyNeedTaxes, workOutTaxes, type TaxNote } from '@/lib/sheetTaxes';
import { 
  Upload, 
  FileSpreadsheet, 
  AlertCircle, 
  CheckCircle, 
  Loader2,
  ArrowRight,
  X
} from 'lucide-react';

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
  const [generatedCount, setGeneratedCount] = useState(0);

  const { toast } = useToast();
  const navigate = useNavigate();
  const { data: company } = useCompany();
  const { refetch: loadEmployees } = useEmployees();
  const saveEmployees = useSaveEmployees();
  const createPaystubs = useCreatePaystubs();
  const generatePdf = useGeneratePdf();

  const handleFile = useCallback((uploadedFile: File) => {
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
        // Taxes need clean dates and amounts, so other problems get fixed first
        const blankTaxes = validationErrors.length === 0 && anyNeedTaxes(parsed);
        if (blankTaxes) {
          try {
            const [onFile, history] = await Promise.all([
              loadEmployees({ throwOnError: true }),
              fetchYtdHistory(company.id, parsed.map((row) => row.pay_date)),
            ]);
            ({ rows: parsed, errors: validationErrors, notes } = workOutTaxes(parsed, onFile.data || [], history));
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
        setWorkedOut(blankTaxes && validationErrors.length === 0);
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
  }, [toast, company, loadEmployees]);

  const handleDrop = useCallback((e: React.DragEvent) => {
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
  }, [handleFile, toast]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      handleFile(selectedFile);
    }
  };

  const handleGenerate = async () => {
    if (!company) return;

    setStep('generating');
    setProgress(0);

    try {
      // One entry per person, matched to the employees already on file
      const people: SheetRow[] = [];
      const personOfRow = parsedData.map((row) => {
        const known = findPerson(row, people);
        if (known !== -1) return known;
        people.push(row);
        return people.length - 1;
      });

      setProgress(20);
      const employees = await saveEmployees.mutateAsync(people.map((row) => ({
        employee_id_number: row.employee_id_number || null,
        first_name: row.first_name,
        last_name: row.last_name,
        email: row.email || null,
        ssn_last_four: row.ssn_last_four || null,
        address_line1: row.address_line1 || null,
        city: row.city || null,
        state: row.state || null,
        zip_code: row.zip_code || null,
        department: row.department || null,
        pay_rate: row.regular_rate || null,
        // Only when given: a new employee otherwise gets the usual defaults
        ...(row.pay_frequency && { pay_frequency: row.pay_frequency }),
        ...(row.filing_status && { filing_status: row.filing_status }),
        ...(row.state_allowances !== null && { state_allowances: row.state_allowances }),
      })));
      setProgress(40);

      // Create paystubs, oldest first, so blank year-to-date columns add up in order
      const history = await fetchYtdHistory(
        company.id,
        parsedData.map((row) => row.pay_date)
      );
      const paystubData = parsedData
        .map((row, index) => ({ row, employeeId: employees[personOfRow[index]].id }))
        .sort((a, b) => a.row.pay_date.localeCompare(b.row.pay_date))
        .map(({ row, employeeId }) => {
          const { regularPay, overtimePay, grossPay, totalDeductions, netPay } = payTotals(row);
          const earlier = history.get(employeeId) || [];
          const { date: _date, ...ytd } = ytdFor(row, earlier);
          history.set(employeeId, [...earlier, { date: row.pay_date, ...ytd }]);

          return {
            employee_id: employeeId,
            pay_period_start: row.pay_period_start,
            pay_period_end: row.pay_period_end,
            pay_date: row.pay_date,
            regular_hours: row.regular_hours,
            regular_rate: row.regular_rate,
            regular_pay: regularPay,
            overtime_hours: row.overtime_hours,
            overtime_rate: row.overtime_rate,
            overtime_pay: overtimePay,
            bonus: row.bonus,
            commission: row.commission,
            other_earnings: 0,
            gross_pay: grossPay,
            federal_tax: row.federal_tax,
            state_tax: row.state_tax,
            social_security: row.social_security,
            medicare: row.medicare,
            health_insurance: row.health_insurance,
            dental_insurance: row.dental_insurance,
            vision_insurance: row.vision_insurance,
            retirement_401k: row.retirement_401k,
            // Stubs have no line of their own for state programs
            other_deductions: cents(row.other_deductions + (row.state_programs || 0)),
            total_deductions: totalDeductions,
            net_pay: netPay,
            ...ytd,
            pdf_url: null,
          };
        });

      setProgress(60);
      const createdPaystubs = await createPaystubs.mutateAsync(paystubData);
      
      // Generate PDFs
      setProgress(80);
      if (createdPaystubs && createdPaystubs.length > 0) {
        await generatePdf.mutateAsync(createdPaystubs.map((p) => p.id));
      }
      
      setProgress(100);
      setGeneratedCount(parsedData.length);
      setStep('complete');

      toast({
        title: 'Paystubs generated!',
        description: `Successfully created ${parsedData.length} paystubs with PDFs.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error generating paystubs',
        description: error.message,
      });
      setStep('preview');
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

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex h-16 w-16 rounded-xl bg-primary/10 items-center justify-center mb-4">
            <Upload className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">Generate Paystubs</h1>
          <p className="text-muted-foreground mt-2">
            Upload your spreadsheet to generate paystubs in bulk
          </p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {['upload', 'preview', 'generating', 'complete'].map((s, i) => (
            <div key={s} className="flex items-center">
              <div className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-medium ${
                step === s ? 'bg-primary text-primary-foreground' : 
                ['upload', 'preview', 'generating', 'complete'].indexOf(step) > i ? 'bg-success text-success-foreground' : 
                'bg-muted text-muted-foreground'
              }`}>
                {['upload', 'preview', 'generating', 'complete'].indexOf(step) > i ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  i + 1
                )}
              </div>
              {i < 3 && <div className={`w-12 h-0.5 mx-2 ${
                ['upload', 'preview', 'generating', 'complete'].indexOf(step) > i ? 'bg-success' : 'bg-muted'
              }`} />}
            </div>
          ))}
        </div>

        {step === 'upload' && (
          <Card>
            <CardHeader>
              <CardTitle>Upload Spreadsheet</CardTitle>
              <CardDescription>
                Upload your filled template file (Excel or CSV). Leave the tax columns blank and we'll work them out.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                  isDragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-muted-foreground/50'
                }`}
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                <FileSpreadsheet className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-lg font-medium mb-2">Drop your file here</p>
                <p className="text-muted-foreground mb-4">or click to browse</p>
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleFileInput}
                  className="hidden"
                  id="file-input"
                />
                <label htmlFor="file-input">
                  <Button asChild>
                    <span>
                      <Upload className="h-4 w-4 mr-2" />
                      Select File
                    </span>
                  </Button>
                </label>
                <p className="text-sm text-muted-foreground mt-4">
                  Supported formats: .xlsx, .csv
                </p>
              </div>

              <div className="mt-6 text-center">
                <p className="text-sm text-muted-foreground mb-2">Don't have the template yet?</p>
                <Link to="/template">
                  <Button variant="outline" size="sm">
                    Download Template
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 'preview' && (
          <>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-semibold">{file?.name}</h2>
                <p className="text-muted-foreground">{parsedData.length} records found</p>
              </div>
              <Button variant="ghost" size="sm" onClick={resetUpload}>
                <X className="h-4 w-4 mr-2" />
                Upload Different File
              </Button>
            </div>

            {errors.length > 0 && (
              <Alert variant="destructive" className="mb-6">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Validation Errors</AlertTitle>
                <AlertDescription>
                  <div className="mt-2 max-h-32 overflow-y-auto">
                    {errors.slice(0, 10).map((error, index) => (
                      <p key={index} className="text-sm">
                        Row {error.row}: {error.message}
                      </p>
                    ))}
                    {errors.length > 10 && (
                      <p className="text-sm font-medium mt-2">
                        ...and {errors.length - 10} more errors
                      </p>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {workedOut && (
              <Alert className="mb-6">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Check the taxes before you generate</AlertTitle>
                <AlertDescription>
                  <p>We worked out the taxes you left blank. To change one, type it in your spreadsheet and upload it again.</p>
                  {taxNotes.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {taxNotes.map(({ message, rows }) => (
                        <li key={message}>
                          {message} <span className="text-muted-foreground">({rows.length === 1 ? 'Row' : 'Rows'} {rows.join(', ')})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Data Preview</CardTitle>
                <CardDescription>{workedOut ? 'Every row, with its taxes' : 'First 5 rows of your data'}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Pay Period</TableHead>
                        <TableHead className="text-right">Regular Hours</TableHead>
                        <TableHead className="text-right">Rate</TableHead>
                        <TableHead className="text-right">Gross Pay</TableHead>
                        {workedOut && TAX_COLUMNS.map(([field, name]) => (
                          <TableHead key={field} className="text-right">{name}</TableHead>
                        ))}
                        <TableHead className="text-right">Net Pay</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shownRows.map((row, index) => {
                        const { grossPay, netPay } = payTotals(row);

                        return (
                          <TableRow key={index}>
                            <TableCell className="font-medium">
                              {row.first_name} {row.last_name}
                            </TableCell>
                            <TableCell>
                              {row.pay_period_start} - {row.pay_period_end}
                            </TableCell>
                            <TableCell className="text-right">{row.regular_hours}</TableCell>
                            <TableCell className="text-right">${row.regular_rate.toFixed(2)}</TableCell>
                            <TableCell className="text-right">${grossPay.toFixed(2)}</TableCell>
                            {workedOut && TAX_COLUMNS.map(([field]) => (
                              <TableCell key={field} className="text-right">${(row[field] || 0).toFixed(2)}</TableCell>
                            ))}
                            <TableCell className="text-right font-semibold">${netPay.toFixed(2)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {parsedData.length > shownRows.length && (
                  <p className="text-sm text-muted-foreground mt-4 text-center">
                    ...and {parsedData.length - shownRows.length} more records
                  </p>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
              <Button variant="outline" onClick={resetUpload}>Cancel</Button>
              <Button 
                onClick={handleGenerate} 
                disabled={errors.length > 0}
              >
                Generate {parsedData.length} Paystubs
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </>
        )}

        {step === 'generating' && (
          <Card>
            <CardContent className="py-12 text-center">
              <Loader2 className="h-12 w-12 animate-spin mx-auto text-primary mb-4" />
              <h2 className="text-xl font-semibold mb-2">Generating Paystubs...</h2>
              <p className="text-muted-foreground mb-6">
                Creating employee records and generating paystubs
              </p>
              <Progress value={progress} className="max-w-md mx-auto" />
              <p className="text-sm text-muted-foreground mt-2">{progress}% complete</p>
            </CardContent>
          </Card>
        )}

        {step === 'complete' && (
          <Card>
            <CardContent className="py-12 text-center">
              <div className="h-16 w-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="h-8 w-8 text-success" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Paystubs Generated!</h2>
              <p className="text-muted-foreground mb-6">
                Successfully created {generatedCount} paystubs
              </p>
              <div className="flex justify-center gap-4">
                <Button variant="outline" onClick={resetUpload}>
                  Generate More
                </Button>
                <Button onClick={() => navigate('/history')}>
                  View Paystubs
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}