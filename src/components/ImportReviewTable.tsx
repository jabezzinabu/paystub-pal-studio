import { useState } from 'react';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Plus, AlertCircle, CheckCircle2, Calculator, ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import { ytdBefore, type ExtractedEmployee, type ImportMode } from '@/hooks/useImportPaystubs';
import type { Employee } from '@/hooks/useEmployees';
import { calculateTaxesForEmployee } from '@/hooks/useGenerateFromImport';
import { getSupportedStates } from '@/lib/taxCalculator';
import { useToast } from '@/hooks/use-toast';

interface ImportReviewTableProps {
  employees: ExtractedEmployee[];
  existingEmployees: Employee[];
  onChange: (employees: ExtractedEmployee[]) => void;
  importMode?: ImportMode;
  payDate?: string;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
};

const FILING_STATUSES = [
  { value: 'single', label: 'Single' },
  { value: 'married_filing_jointly', label: 'Married Filing Jointly' },
  { value: 'married_filing_separately', label: 'Married Filing Separately' },
  { value: 'head_of_household', label: 'Head of Household' },
];

export function ImportReviewTable({ 
  employees, 
  existingEmployees, 
  onChange, 
  importMode = 'ytd',
  payDate 
}: ImportReviewTableProps) {
  const [adjustmentDialog, setAdjustmentDialog] = useState<{ index: number; isOpen: boolean }>({ index: -1, isOpen: false });
  const [newAdjustment, setNewAdjustment] = useState({ field: 'ytd_gross_pay', amount: 0, note: '' });
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  
  const states = getSupportedStates();
  const { toast } = useToast();
  const stubDate = payDate || format(new Date(), 'yyyy-MM-dd');

  const updateEmployee = (index: number, updates: Partial<ExtractedEmployee>) => {
    const updated = [...employees];
    updated[index] = { ...updated[index], ...updates };
    onChange(updated);
  };

  const addAdjustment = (index: number) => {
    const emp = employees[index];
    const adjustments = [...(emp.adjustments || []), newAdjustment];
    updateEmployee(index, { adjustments });
    setNewAdjustment({ field: 'ytd_gross_pay', amount: 0, note: '' });
    setAdjustmentDialog({ index: -1, isOpen: false });
  };

  const removeAdjustment = (empIndex: number, adjIndex: number) => {
    const emp = employees[empIndex];
    const adjustments = (emp.adjustments || []).filter((_, i) => i !== adjIndex);
    updateEmployee(empIndex, { adjustments });
  };

  const toggleRow = (index: number) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedRows(newExpanded);
  };

  const withCalculatedTaxes = (emp: ExtractedEmployee): ExtractedEmployee => {
    // Get employee data from matched employee if exists
    const matchedEmp = existingEmployees.find(e => e.id === emp.matched_employee_id);
    
    const result = calculateTaxesForEmployee(emp, stubDate, {
      state: emp.state || matchedEmp?.state || 'TX',
      filing_status: emp.filing_status || matchedEmp?.filing_status as any || 'single',
      pay_frequency: emp.pay_frequency || matchedEmp?.pay_frequency as any || 'bi-weekly',
      federal_allowances: emp.federal_allowances ?? matchedEmp?.federal_allowances ?? 0,
      state_allowances: emp.state_allowances ?? matchedEmp?.state_allowances ?? 0,
    });

    const tax_notes = [...result.stateNotes];
    if (!emp.state && !matchedEmp?.state) {
      tax_notes.unshift('No state was found for this employee, so Texas was assumed. Pick the right state and calculate again.');
    }
    if (result.statePrograms && emp.current_other_deductions > 0) {
      tax_notes.push('Check that Other Ded. does not already include the same state programs.');
    }

    return {
      ...emp,
      current_federal_tax: result.federalTax,
      // What the payroll report said stays in place when the app can't work the amount out.
      current_state_tax: result.stateTax ?? emp.current_state_tax,
      current_state_programs: result.statePrograms ?? emp.current_state_programs ?? 0,
      tax_notes,
      state_tax_by_hand: result.stateTax === null,
      current_social_security: result.socialSecurity,
      current_medicare: result.medicare,
      use_calculated_taxes: true,
    };
  };

  const calculateTaxes = (onlyIndex?: number) => {
    try {
      onChange(employees.map((emp, i) =>
        onlyIndex === undefined || i === onlyIndex ? withCalculatedTaxes(emp) : emp
      ));
    } catch (error) {
      toast({
        title: 'Taxes not calculated',
        description: error instanceof Error ? error.message : 'Please enter them by hand.',
        variant: 'destructive',
      });
    }
  };

  const getConfidenceBadge = (confidence: number) => {
    if (confidence >= 0.9) return <Badge variant="default" className="bg-green-500"><CheckCircle2 className="w-3 h-3 mr-1" />High</Badge>;
    if (confidence >= 0.7) return <Badge variant="secondary">Medium</Badge>;
    return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />Low</Badge>;
  };

  const ytdFields = [
    { key: 'ytd_gross_pay', label: 'YTD Gross' },
    { key: 'ytd_federal_tax', label: 'YTD Federal Tax' },
    { key: 'ytd_state_tax', label: 'YTD State Tax' },
    { key: 'ytd_local_tax', label: 'YTD Local Tax' },
    { key: 'ytd_social_security', label: 'YTD SS' },
    { key: 'ytd_medicare', label: 'YTD Medicare' },
    { key: 'ytd_other_deductions', label: 'YTD Other Ded.' },
    { key: 'ytd_net_pay', label: 'YTD Net' },
  ];

  const currentFields = [
    { key: 'current_gross_pay', label: 'Gross Pay' },
    { key: 'current_federal_tax', label: 'Federal Tax' },
    { key: 'current_state_tax', label: 'State Tax' },
    { key: 'current_local_tax', label: 'Local Tax' },
    { key: 'current_state_programs', label: 'State Programs' },
    { key: 'current_social_security', label: 'Social Security' },
    { key: 'current_medicare', label: 'Medicare' },
    { key: 'current_other_deductions', label: 'Other Ded.' },
    { key: 'current_net_pay', label: 'Net Pay' },
  ];

  // Check if any employee has missing YTD data
  const hasEmptyYtdData = employees.some(emp => 
    emp.ytd_gross_pay === 0 && emp.ytd_federal_tax === 0 && emp.ytd_net_pay === 0
  );

  const getYtdWarning = (emp: ExtractedEmployee) => {
    const allZero = emp.ytd_gross_pay === 0 && emp.ytd_federal_tax === 0 && emp.ytd_net_pay === 0;
    return allZero;
  };

  // For generate mode, show a different view
  if (importMode === 'generate') {
    return (
      <div className="space-y-4">
        {/* Calculate All Taxes Button */}
        <div className="flex justify-end">
          <Button onClick={() => calculateTaxes()} variant="outline" size="sm">
            <Calculator className="w-4 h-4 mr-2" />
            Calculate All Taxes
          </Button>
        </div>

        {employees.map((emp, index) => {
          const isExpanded = expandedRows.has(index);
          const matchedEmp = existingEmployees.find(e => e.id === emp.matched_employee_id);
          const previousYtd = ytdBefore(emp, stubDate);
          const hasExistingYtd = !!emp.existing_ytd;
          
          // Calculate projected YTD
          const projectedYtd = {
            gross: previousYtd.ytd_gross_pay + emp.current_gross_pay,
            federal: previousYtd.ytd_federal_tax + emp.current_federal_tax,
            state: previousYtd.ytd_state_tax + emp.current_state_tax,
            ss: previousYtd.ytd_social_security + emp.current_social_security,
            medicare: previousYtd.ytd_medicare + emp.current_medicare,
          };

          return (
            <Collapsible key={index} open={isExpanded} onOpenChange={() => toggleRow(index)}>
              <div className={`border rounded-lg ${emp.confidence < 0.7 ? 'border-yellow-400' : 'border-border'} ${!hasExistingYtd && emp.matched_employee_id ? 'bg-yellow-50 dark:bg-yellow-900/10' : ''}`}>
                {/* Header Row */}
                <CollapsibleTrigger className="w-full">
                  <div className="flex items-center justify-between p-4 hover:bg-muted/50">
                    <div className="flex items-center gap-4">
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <div className="text-left">
                        <div className="font-medium">{emp.first_name} {emp.last_name}</div>
                        <div className="text-sm text-muted-foreground">
                          {emp.employee_id_number && `ID: ${emp.employee_id_number}`}
                          {emp.department && ` • ${emp.department}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-sm text-muted-foreground">Gross Pay</div>
                        <div className="font-semibold">{formatCurrency(emp.current_gross_pay)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm text-muted-foreground">Net Pay</div>
                        <div className="font-semibold text-green-600">{formatCurrency(emp.current_gross_pay - emp.current_federal_tax - emp.current_state_tax - (emp.current_local_tax || 0) - (emp.current_state_programs || 0) - emp.current_social_security - emp.current_medicare - emp.current_other_deductions)}</div>
                      </div>
                      {emp.use_calculated_taxes && (
                        <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                          <Sparkles className="w-3 h-3 mr-1" /> Calculated
                        </Badge>
                      )}
                      {emp.state_tax_by_hand && (
                        <Badge variant="destructive">
                          <AlertCircle className="w-3 h-3 mr-1" /> Enter state tax
                        </Badge>
                      )}
                      {getConfidenceBadge(emp.confidence)}
                    </div>
                  </div>
                </CollapsibleTrigger>

                {/* Expanded Content */}
                <CollapsibleContent>
                  <div className="border-t p-4 space-y-4">
                    {/* Employee Match & Tax Settings */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div>
                        <Label className="text-xs">Match Employee</Label>
                        <Select
                          value={emp.matched_employee_id || 'new'}
                          onValueChange={(value) => updateEmployee(index, { 
                            matched_employee_id: value === 'new' ? undefined : value 
                          })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Create new" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="new">+ Create new employee</SelectItem>
                            {existingEmployees.map(existing => (
                              <SelectItem key={existing.id} value={existing.id}>
                                {existing.first_name} {existing.last_name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs">State</Label>
                        <Select
                          value={emp.state || matchedEmp?.state || 'TX'}
                          onValueChange={(value) => updateEmployee(index, {
                            state: value,
                            // Amounts worked out for the old state don't carry over.
                            ...(emp.use_calculated_taxes
                              ? { current_state_tax: 0, current_state_programs: 0, tax_notes: ['The state changed. Calculate the taxes again.'], state_tax_by_hand: true }
                              : {}),
                          })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {states.map(s => (
                              <SelectItem key={s.code} value={s.code}>
                                {s.code} - {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs">Filing Status</Label>
                        <Select
                          value={emp.filing_status || matchedEmp?.filing_status || 'single'}
                          onValueChange={(value) => updateEmployee(index, { filing_status: value as any })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FILING_STATUSES.map(fs => (
                              <SelectItem key={fs.value} value={fs.value}>{fs.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex items-end">
                        <Button onClick={() => calculateTaxes(index)} variant="outline" size="sm" className="w-full">
                          <Calculator className="w-4 h-4 mr-2" />
                          Calculate Taxes
                        </Button>
                      </div>
                    </div>

                    {/* Current Period Values */}
                    <div>
                      <h4 className="text-sm font-medium mb-2">Current Period</h4>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-9 gap-2">
                        {currentFields.map(f => (
                          <div key={f.key}>
                            <Label className="text-xs text-muted-foreground">{f.label}</Label>
                            <Input
                              type="number"
                              step="0.01"
                              className="h-8 text-sm"
                              value={(emp[f.key as keyof ExtractedEmployee] as number | undefined) ?? 0}
                              onChange={(e) => updateEmployee(index, {
                                [f.key]: parseFloat(e.target.value) || 0,
                                ...(f.key === 'current_state_tax' ? { state_tax_by_hand: false } : {}),
                              })}
                            />
                          </div>
                        ))}
                      </div>
                      {emp.tax_notes && emp.tax_notes.length > 0 && (
                        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                          {emp.tax_notes.map(note => <li key={note}>{note}</li>)}
                        </ul>
                      )}
                    </div>

                    {/* YTD Cross-Reference */}
                    <div className="bg-muted/50 rounded-lg p-3">
                      <h4 className="text-sm font-medium mb-2">YTD Summary</h4>
                      {!hasExistingYtd && emp.matched_employee_id && (
                        <div className="mb-2 p-2 bg-yellow-100 dark:bg-yellow-900/20 rounded text-xs text-yellow-700 dark:text-yellow-300">
                          ⚠️ No previous YTD records found. Starting from $0.
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <div className="text-xs text-muted-foreground mb-1">Previous YTD</div>
                          <div>Gross: {formatCurrency(previousYtd.ytd_gross_pay)}</div>
                          <div>Fed Tax: {formatCurrency(previousYtd.ytd_federal_tax)}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground mb-1">+ Current Period</div>
                          <div>Gross: {formatCurrency(emp.current_gross_pay)}</div>
                          <div>Fed Tax: {formatCurrency(emp.current_federal_tax)}</div>
                        </div>
                        <div className="font-medium">
                          <div className="text-xs text-muted-foreground mb-1">= New YTD</div>
                          <div>Gross: {formatCurrency(projectedYtd.gross)}</div>
                          <div>Fed Tax: {formatCurrency(projectedYtd.federal)}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </CollapsibleContent>
              </div>
            </Collapsible>
          );
        })}
      </div>
    );
  }

  // Original table view for YTD and Period modes
  return (
    <div className="overflow-x-auto">
      {hasEmptyYtdData && (
        <div className="mb-4 p-3 bg-yellow-100 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 rounded-lg flex items-start gap-2">
          <AlertCircle className="w-5 h-5 text-yellow-600 dark:text-yellow-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-yellow-800 dark:text-yellow-200">Some YTD values appear to be missing</p>
            <p className="text-sm text-yellow-700 dark:text-yellow-300">
              The AI may not have found YTD data in your document. You can manually enter the values in the fields below, 
              or the document format may not contain YTD information.
            </p>
          </div>
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[150px]">Employee</TableHead>
            <TableHead>Match Existing</TableHead>
            <TableHead>Confidence</TableHead>
            {ytdFields.map(f => (
              <TableHead key={f.key} className="text-right">{f.label}</TableHead>
            ))}
            <TableHead>Adjustments</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {employees.map((emp, index) => (
            <TableRow key={index} className={`${emp.confidence < 0.7 ? 'bg-yellow-50 dark:bg-yellow-900/10' : ''} ${getYtdWarning(emp) ? 'bg-orange-50 dark:bg-orange-900/10 border-l-4 border-orange-400' : ''}`}>
              <TableCell>
                <div className="space-y-1">
                  <div className="font-medium">{emp.first_name} {emp.last_name}</div>
                  {emp.employee_id_number && (
                    <div className="text-xs text-muted-foreground">ID: {emp.employee_id_number}</div>
                  )}
                  {emp.department && (
                    <div className="text-xs text-muted-foreground">{emp.department}</div>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <Select
                  value={emp.matched_employee_id || 'new'}
                  onValueChange={(value) => updateEmployee(index, { 
                    matched_employee_id: value === 'new' ? undefined : value 
                  })}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Create new" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">+ Create new employee</SelectItem>
                    {existingEmployees.map(existing => (
                      <SelectItem key={existing.id} value={existing.id}>
                        {existing.first_name} {existing.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell>{getConfidenceBadge(emp.confidence)}</TableCell>
              {ytdFields.map(f => (
                <TableCell key={f.key} className="text-right">
                  <Input
                    type="number"
                    step="0.01"
                    className="w-24 text-right"
                    value={emp[f.key as keyof ExtractedEmployee] as number}
                    onChange={(e) => updateEmployee(index, { [f.key]: parseFloat(e.target.value) || 0 })}
                  />
                </TableCell>
              ))}
              <TableCell>
                <div className="space-y-1">
                  {(emp.adjustments || []).map((adj, adjIndex) => (
                    <div key={adjIndex} className="flex items-center gap-1 text-xs">
                      <span className="text-muted-foreground">{adj.field}:</span>
                      <span className={adj.amount >= 0 ? 'text-green-600' : 'text-red-600'}>
                        {adj.amount >= 0 ? '+' : ''}{formatCurrency(adj.amount)}
                      </span>
                      <button
                        onClick={() => removeAdjustment(index, adjIndex)}
                        className="text-muted-foreground hover:text-destructive ml-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <Dialog 
                    open={adjustmentDialog.isOpen && adjustmentDialog.index === index}
                    onOpenChange={(open) => setAdjustmentDialog({ index: open ? index : -1, isOpen: open })}
                  >
                    <DialogTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-6 text-xs">
                        <Plus className="w-3 h-3 mr-1" /> Adjustment
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Add YTD Adjustment</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <Label>Field</Label>
                          <Select value={newAdjustment.field} onValueChange={(v) => setNewAdjustment(prev => ({ ...prev, field: v }))}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ytdFields.map(f => (
                                <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Amount (use negative to subtract)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={newAdjustment.amount}
                            onChange={(e) => setNewAdjustment(prev => ({ ...prev, amount: parseFloat(e.target.value) || 0 }))}
                          />
                        </div>
                        <div>
                          <Label>Note (optional)</Label>
                          <Input
                            value={newAdjustment.note}
                            onChange={(e) => setNewAdjustment(prev => ({ ...prev, note: e.target.value }))}
                            placeholder="e.g., Correction for missing bonus"
                          />
                        </div>
                        <Button onClick={() => addAdjustment(index)} className="w-full">
                          Add Adjustment
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
