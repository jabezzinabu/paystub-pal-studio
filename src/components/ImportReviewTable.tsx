import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Plus, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { ExtractedEmployee } from '@/hooks/useImportPaystubs';
import type { Employee } from '@/hooks/useEmployees';

interface ImportReviewTableProps {
  employees: ExtractedEmployee[];
  existingEmployees: Employee[];
  onChange: (employees: ExtractedEmployee[]) => void;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
};

export function ImportReviewTable({ employees, existingEmployees, onChange }: ImportReviewTableProps) {
  const [adjustmentDialog, setAdjustmentDialog] = useState<{ index: number; isOpen: boolean }>({ index: -1, isOpen: false });
  const [newAdjustment, setNewAdjustment] = useState({ field: 'ytd_gross_pay', amount: 0, note: '' });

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

  // Check if any employee has missing YTD data
  const hasEmptyYtdData = employees.some(emp => 
    emp.ytd_gross_pay === 0 && emp.ytd_federal_tax === 0 && emp.ytd_net_pay === 0
  );

  const getYtdWarning = (emp: ExtractedEmployee) => {
    const allZero = emp.ytd_gross_pay === 0 && emp.ytd_federal_tax === 0 && emp.ytd_net_pay === 0;
    return allZero;
  };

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
