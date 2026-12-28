import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useCompany } from '@/hooks/useCompany';
import { useEmployees } from '@/hooks/useEmployees';
import { useParsePdf, useBulkImport, type ExtractedEmployee, type ParsedPdfResult, type ImportMode } from '@/hooks/useImportPaystubs';
import { useGenerateFromImport, type GenerationResult } from '@/hooks/useGenerateFromImport';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ImportReviewTable } from '@/components/ImportReviewTable';
import { useToast } from '@/hooks/use-toast';
import { Upload, FileText, Loader2, CheckCircle, ArrowLeft, ArrowRight, AlertCircle, Calculator, FileSpreadsheet, Receipt, Download } from 'lucide-react';
import { format } from 'date-fns';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { supabase } from '@/integrations/supabase/client';

type Step = 'upload' | 'processing' | 'review' | 'confirm' | 'complete';

export default function ImportPaystubs() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const { data: existingEmployees = [] } = useEmployees();
  const { parsePdf, isProcessing } = useParsePdf();
  const bulkImport = useBulkImport();
  const generateFromImport = useGenerateFromImport();
  const { toast } = useToast();

  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState('');
  const [extractedData, setExtractedData] = useState<ParsedPdfResult | null>(null);
  const [employees, setEmployees] = useState<ExtractedEmployee[]>([]);
  const [importDate, setImportDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [payPeriodStart, setPayPeriodStart] = useState('');
  const [payPeriodEnd, setPayPeriodEnd] = useState('');
  const [importResults, setImportResults] = useState<{ created: number; updated: number; ytdImported: number; errors: string[] } | null>(null);
  const [generationResults, setGenerationResults] = useState<GenerationResult | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('ytd');

  // Auto-match extracted employees to existing employees and fetch their latest YTD
  const autoMatchEmployees = async (extracted: ExtractedEmployee[]): Promise<ExtractedEmployee[]> => {
    const matched = await Promise.all(extracted.map(async emp => {
      // Try to find exact match by first + last name (case-insensitive)
      const match = existingEmployees.find(existing => 
        existing.first_name.toLowerCase() === emp.first_name.toLowerCase() &&
        existing.last_name.toLowerCase() === emp.last_name.toLowerCase()
      );

      // If no exact match, try matching by employee ID number
      const idMatch = !match && emp.employee_id_number ? existingEmployees.find(existing =>
        existing.employee_id_number === emp.employee_id_number
      ) : null;

      const matchedId = match?.id || idMatch?.id;
      let existingYtd = undefined;

      // If matched and we have a company, fetch the latest YTD record
      if (matchedId && company) {
        const { data: latestYtd } = await supabase
          .from('employee_ytd_imports')
          .select('import_date, ytd_gross_pay, ytd_federal_tax, ytd_state_tax, ytd_local_tax, ytd_social_security, ytd_medicare, ytd_other_deductions, ytd_net_pay')
          .eq('employee_id', matchedId)
          .eq('company_id', company.id)
          .order('import_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestYtd) {
          existingYtd = {
            import_date: latestYtd.import_date,
            ytd_gross_pay: latestYtd.ytd_gross_pay || 0,
            ytd_federal_tax: latestYtd.ytd_federal_tax || 0,
            ytd_state_tax: latestYtd.ytd_state_tax || 0,
            ytd_local_tax: latestYtd.ytd_local_tax || 0,
            ytd_social_security: latestYtd.ytd_social_security || 0,
            ytd_medicare: latestYtd.ytd_medicare || 0,
            ytd_other_deductions: latestYtd.ytd_other_deductions || 0,
            ytd_net_pay: latestYtd.ytd_net_pay || 0,
          };
        }
      }

      // Also get filing status and state from matched employee
      const matchedEmp = match || idMatch;

      return {
        ...emp,
        matched_employee_id: matchedId,
        existing_ytd: existingYtd,
        state: emp.state || matchedEmp?.state || null,
        filing_status: matchedEmp?.filing_status as any || 'single',
        federal_allowances: matchedEmp?.federal_allowances || 0,
        state_allowances: matchedEmp?.state_allowances || 0,
      };
    }));

    return matched;
  };

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.includes('pdf')) {
      toast({ title: 'Invalid file', description: 'Please upload a PDF file', variant: 'destructive' });
      return;
    }

    setFileName(file.name);
    setStep('processing');

    try {
      const result = await parsePdf(file);
      setExtractedData(result);
      
      // Set pay period dates from extracted data
      if (result.source_info.pay_period_start) {
        setPayPeriodStart(result.source_info.pay_period_start);
      }
      if (result.source_info.pay_period_end) {
        setPayPeriodEnd(result.source_info.pay_period_end);
        setImportDate(result.source_info.pay_period_end);
      }
      
      // Auto-detect import mode based on document
      if (result.source_info.has_ytd_data && !result.source_info.has_current_period_data) {
        setImportMode('ytd');
      } else if (result.source_info.has_current_period_data) {
        // If we have current period data, default to generate mode
        setImportMode('generate');
      }
      
      // Auto-match employees by name and fetch existing YTD
      const matched = await autoMatchEmployees(result.employees);
      const matchedCount = matched.filter(e => e.matched_employee_id).length;
      
      setEmployees(matched);
      setStep('review');
      toast({ 
        title: 'PDF processed successfully', 
        description: `Found ${result.employees.length} employee(s). Auto-matched ${matchedCount} to existing records.`
      });
    } catch (error) {
      console.error('Error parsing PDF:', error);
      toast({ 
        title: 'Failed to process PDF', 
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive' 
      });
      setStep('upload');
    }
  }, [parsePdf, toast, existingEmployees, company]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      const input = document.getElementById('pdf-input') as HTMLInputElement;
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, []);

  // Auth redirect - must be after all hooks
  if (!authLoading && !user) {
    navigate('/auth');
    return null;
  }

  if (!companyLoading && !company) {
    navigate('/onboarding');
    return null;
  }

  const handleImport = async () => {
    if (employees.length === 0) return;

    if (importMode === 'generate') {
      // Generate paystubs mode
      if (!payPeriodStart || !payPeriodEnd) {
        toast({ title: 'Pay period required', description: 'Please set the pay period start and end dates', variant: 'destructive' });
        return;
      }

      try {
        const results = await generateFromImport.mutateAsync({
          employees,
          payPeriodStart,
          payPeriodEnd,
          payDate: importDate,
          sourceDocument: fileName,
        });

        setGenerationResults(results);
        setStep('complete');

        if (results.errors.length === 0) {
          toast({ title: 'Paystubs generated!', description: `Created ${results.paystubs.length} paystub(s) with PDFs` });
        } else {
          toast({ title: 'Generation completed with errors', description: `${results.errors.length} error(s) occurred`, variant: 'destructive' });
        }
      } catch (error) {
        toast({ title: 'Generation failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
      }
    } else {
      // YTD or Period import mode
      try {
        const results = await bulkImport.mutateAsync({
          employees,
          importDate,
          sourceDocument: fileName,
          importMode: importMode as 'ytd' | 'period',
        });

        setImportResults(results);
        setStep('complete');

        if (results.errors.length === 0) {
          toast({ title: 'Import successful', description: `Created ${results.created} employees, imported ${results.ytdImported} YTD records` });
        } else {
          toast({ title: 'Import completed with errors', description: `${results.errors.length} error(s) occurred`, variant: 'destructive' });
        }
      } catch (error) {
        toast({ title: 'Import failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
      }
    }
  };

  const resetForm = () => {
    setStep('upload');
    setExtractedData(null);
    setEmployees([]);
    setFileName('');
    setImportResults(null);
    setGenerationResults(null);
    setPayPeriodStart('');
    setPayPeriodEnd('');
  };

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto">
        <div className="mb-6">
          <Button variant="ghost" onClick={() => navigate('/employees')} className="mb-2">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Employees
          </Button>
          <h1 className="text-2xl font-bold">Import Payroll Data</h1>
          <p className="text-muted-foreground">Upload a PDF from your payroll provider to extract data, import YTD totals, or generate paystubs</p>
        </div>

        {/* Progress Steps */}
        <div className="flex items-center gap-2 mb-8">
          {(['upload', 'processing', 'review', 'confirm', 'complete'] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                step === s ? 'bg-primary text-primary-foreground' : 
                ['upload', 'processing', 'review', 'confirm', 'complete'].indexOf(step) > i ? 'bg-primary/20 text-primary' : 
                'bg-muted text-muted-foreground'
              }`}>
                {i + 1}
              </div>
              {i < 4 && <div className={`w-12 h-0.5 ${['upload', 'processing', 'review', 'confirm', 'complete'].indexOf(step) > i ? 'bg-primary' : 'bg-muted'}`} />}
            </div>
          ))}
        </div>

        {/* Step: Upload */}
        {step === 'upload' && (
          <Card>
            <CardHeader>
              <CardTitle>Upload Payroll PDF</CardTitle>
              <CardDescription>
                Upload a PDF containing payroll data from systems like ADP, Paychex, or Gusto. 
                The AI will extract employee information, current period amounts, and YTD totals automatically.
                New companies get 3 free PDF reads. Spreadsheet uploads have no limit.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className="border-2 border-dashed rounded-lg p-12 text-center hover:border-primary transition-colors cursor-pointer"
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => document.getElementById('pdf-input')?.click()}
              >
                <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-lg font-medium mb-2">Drop your PDF here or click to browse</p>
                <p className="text-sm text-muted-foreground">Supports multi-page PDFs with multiple employees, up to 10 MB</p>
                <input
                  id="pdf-input"
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Processing */}
        {step === 'processing' && (
          <Card>
            <CardContent className="py-12 text-center">
              <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin text-primary" />
              <h3 className="text-lg font-medium mb-2">Analyzing PDF with AI...</h3>
              <p className="text-muted-foreground">Extracting employee data, pay period amounts, and YTD information from {fileName}</p>
            </CardContent>
          </Card>
        )}

        {/* Step: Review */}
        {step === 'review' && (
          <Card>
            <CardHeader>
              <CardTitle>Review Extracted Data</CardTitle>
              <CardDescription>
                {extractedData?.source_info.payroll_provider !== 'unknown' && (
                  <span>Detected payroll provider: <strong>{extractedData?.source_info.payroll_provider}</strong>. </span>
                )}
                Review and edit the extracted data. Match employees to existing records or create new ones.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Import Mode Selector */}
              <div className="bg-muted/50 rounded-lg p-4">
                <Label className="text-base font-medium mb-3 block">What would you like to do?</Label>
                <RadioGroup
                  value={importMode}
                  onValueChange={(v) => setImportMode(v as ImportMode)}
                  className="grid gap-4 md:grid-cols-3"
                >
                  <div className="flex items-start space-x-3">
                    <RadioGroupItem value="generate" id="generate-mode" className="mt-1" />
                    <div className="grid gap-1">
                      <Label htmlFor="generate-mode" className="font-medium flex items-center gap-2 cursor-pointer">
                        <Receipt className="w-4 h-4" />
                        Generate Paystubs
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Create paystubs from this payroll report with calculated taxes and PDFs.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <RadioGroupItem value="ytd" id="ytd-mode" className="mt-1" />
                    <div className="grid gap-1">
                      <Label htmlFor="ytd-mode" className="font-medium flex items-center gap-2 cursor-pointer">
                        <FileSpreadsheet className="w-4 h-4" />
                        Import YTD Totals
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Import year-to-date totals directly (e.g., from a previous provider).
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <RadioGroupItem value="period" id="period-mode" className="mt-1" />
                    <div className="grid gap-1">
                      <Label htmlFor="period-mode" className="font-medium flex items-center gap-2 cursor-pointer">
                        <Calculator className="w-4 h-4" />
                        Add to YTD
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Add current period amounts to existing YTD records.
                      </p>
                    </div>
                  </div>
                </RadioGroup>
                
                {importMode === 'generate' && (
                  <div className="mt-4 p-3 bg-primary/10 rounded-md">
                    <p className="text-sm">
                      <strong>Generate Mode:</strong> We'll create paystub records and generate PDFs for each employee. 
                      You can calculate taxes using our built-in tax engine or use the extracted values.
                    </p>
                  </div>
                )}
                
                {importMode === 'period' && (
                  <div className="mt-4 p-3 bg-primary/10 rounded-md">
                    <p className="text-sm">
                      <strong>Period Mode:</strong> Current period amounts from this report will be added to each employee's existing YTD totals.
                      {employees.filter(e => e.matched_employee_id && !e.existing_ytd).length > 0 && (
                        <span className="text-yellow-600 block mt-1">
                          ⚠️ {employees.filter(e => e.matched_employee_id && !e.existing_ytd).length} employee(s) have no existing YTD records - they will start from $0.
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </div>

              <ImportReviewTable
                employees={employees}
                existingEmployees={existingEmployees}
                onChange={setEmployees}
                importMode={importMode}
                payDate={importDate}
              />

              <div className="flex justify-between mt-6">
                <Button variant="outline" onClick={() => setStep('upload')}>
                  <ArrowLeft className="w-4 h-4 mr-2" /> Start Over
                </Button>
                <Button onClick={() => setStep('confirm')}>
                  Continue <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Confirm */}
        {step === 'confirm' && (
          <Card>
            <CardHeader>
              <CardTitle>
                {importMode === 'generate' ? 'Confirm Paystub Generation' : 'Confirm Import'}
              </CardTitle>
              <CardDescription>
                {importMode === 'generate' 
                  ? 'Review the generation settings and confirm to create paystubs with PDFs'
                  : 'Review the import summary and set the effective date for YTD values'
                }
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                {importMode === 'generate' && (
                  <>
                    <div>
                      <Label>Pay Period Start</Label>
                      <Input
                        type="date"
                        value={payPeriodStart}
                        onChange={(e) => setPayPeriodStart(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Pay Period End</Label>
                      <Input
                        type="date"
                        value={payPeriodEnd}
                        onChange={(e) => setPayPeriodEnd(e.target.value)}
                      />
                    </div>
                  </>
                )}
                <div>
                  <Label>{importMode === 'generate' ? 'Pay Date' : 'Import Date (YTD effective as of)'}</Label>
                  <Input
                    type="date"
                    value={importDate}
                    onChange={(e) => setImportDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Source Document</Label>
                  <div className="flex items-center gap-2 p-2 bg-muted rounded">
                    <FileText className="w-4 h-4" />
                    <span className="text-sm">{fileName}</span>
                  </div>
                </div>
              </div>

              <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                <h4 className="font-medium">
                  {importMode === 'generate' ? 'Generation Summary' : 'Import Summary'}
                </h4>
                <ul className="text-sm space-y-1">
                  <li>• <strong>{employees.filter(e => !e.matched_employee_id).length}</strong> new employees will be created</li>
                  <li>• <strong>{employees.filter(e => e.matched_employee_id).length}</strong> existing employees will be matched</li>
                  {importMode === 'generate' ? (
                    <>
                      <li>• <strong>{employees.length}</strong> paystubs will be generated</li>
                      <li>• <strong>{employees.length}</strong> PDF documents will be created</li>
                      <li>• YTD records will be updated automatically</li>
                    </>
                  ) : (
                    <>
                      <li>• <strong>{employees.length}</strong> YTD import records will be created</li>
                      <li>• <strong>{employees.reduce((acc, e) => acc + (e.adjustments?.length || 0), 0)}</strong> adjustments will be applied</li>
                    </>
                  )}
                </ul>
              </div>

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep('review')}>
                  <ArrowLeft className="w-4 h-4 mr-2" /> Back to Review
                </Button>
                <Button onClick={handleImport} disabled={bulkImport.isPending || generateFromImport.isPending}>
                  {(bulkImport.isPending || generateFromImport.isPending) ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</>
                  ) : importMode === 'generate' ? (
                    <><Receipt className="w-4 h-4 mr-2" /> Generate Paystubs</>
                  ) : (
                    <><CheckCircle className="w-4 h-4 mr-2" /> Confirm Import</>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Complete */}
        {step === 'complete' && (
          <Card>
            <CardContent className="py-12 text-center">
              {importMode === 'generate' && generationResults ? (
                <>
                  {generationResults.errors.length === 0 ? (
                    <CheckCircle className="w-12 h-12 mx-auto mb-4 text-green-500" />
                  ) : (
                    <AlertCircle className="w-12 h-12 mx-auto mb-4 text-yellow-500" />
                  )}
                  <h3 className="text-lg font-medium mb-2">
                    {generationResults.errors.length === 0 ? 'Paystubs Generated!' : 'Generation Completed with Issues'}
                  </h3>
                  
                  <div className="text-sm text-muted-foreground space-y-1 mb-6">
                    <p>Created {generationResults.employeesCreated} new employee(s)</p>
                    <p>Matched {generationResults.employeesUpdated} existing employee(s)</p>
                    <p>Generated {generationResults.paystubs.length} paystub(s)</p>
                    <p>Updated {generationResults.ytdRecordsCreated} YTD record(s)</p>
                  </div>

                  {/* PDF Download Links */}
                  {generationResults.paystubs.length > 0 && (
                    <div className="bg-muted/50 rounded-lg p-4 mb-6 max-w-md mx-auto">
                      <h4 className="font-medium mb-3">Generated Paystubs</h4>
                      <div className="space-y-2">
                        {generationResults.paystubs.map(paystub => (
                          <div key={paystub.id} className="flex items-center justify-between text-sm">
                            <span>{paystub.employee_name}</span>
                            {paystub.pdf_url && (
                              <Button variant="ghost" size="sm" asChild>
                                <a href={paystub.pdf_url} target="_blank" rel="noopener noreferrer">
                                  <Download className="w-4 h-4 mr-1" /> View PDF
                                </a>
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {generationResults.errors.length > 0 && (
                    <div className="bg-destructive/10 rounded-lg p-4 mb-6 text-left max-w-md mx-auto">
                      <h4 className="font-medium text-destructive mb-2">Errors:</h4>
                      <ul className="text-sm text-destructive space-y-1">
                        {generationResults.errors.map((err, i) => (
                          <li key={i}>• {err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : importResults ? (
                <>
                  {importResults.errors.length === 0 ? (
                    <CheckCircle className="w-12 h-12 mx-auto mb-4 text-green-500" />
                  ) : (
                    <AlertCircle className="w-12 h-12 mx-auto mb-4 text-yellow-500" />
                  )}
                  <h3 className="text-lg font-medium mb-2">
                    {importResults.errors.length === 0 ? 'Import Complete!' : 'Import Completed with Issues'}
                  </h3>
                  
                  <div className="text-sm text-muted-foreground space-y-1 mb-6">
                    <p>Created {importResults.created} new employee(s)</p>
                    <p>Matched {importResults.updated} existing employee(s)</p>
                    <p>Imported {importResults.ytdImported} YTD record(s)</p>
                  </div>

                  {importResults.errors.length > 0 && (
                    <div className="bg-destructive/10 rounded-lg p-4 mb-6 text-left max-w-md mx-auto">
                      <h4 className="font-medium text-destructive mb-2">Errors:</h4>
                      <ul className="text-sm text-destructive space-y-1">
                        {importResults.errors.map((err, i) => (
                          <li key={i}>• {err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : null}

              <div className="flex gap-4 justify-center">
                <Button variant="outline" onClick={resetForm}>
                  Import Another PDF
                </Button>
                {importMode === 'generate' ? (
                  <Button onClick={() => navigate('/history')}>
                    View Paystub History
                  </Button>
                ) : (
                  <Button onClick={() => navigate('/employees')}>
                    View Employees
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
