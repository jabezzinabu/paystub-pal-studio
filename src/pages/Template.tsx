import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, FileSpreadsheet, CheckCircle } from 'lucide-react';
import * as XLSX from 'xlsx';

const TEMPLATE_COLUMNS = [
  { field: 'employee_id_number', label: 'Employee ID', required: false, example: 'EMP001' },
  { field: 'first_name', label: 'First Name', required: true, example: 'John' },
  { field: 'last_name', label: 'Last Name', required: true, example: 'Doe' },
  { field: 'email', label: 'Email', required: false, example: 'john@company.com' },
  { field: 'ssn_last_four', label: 'SSN Last 4', required: false, example: '1234' },
  { field: 'address_line1', label: 'Address Line 1', required: false, example: '123 Main St' },
  { field: 'city', label: 'City', required: false, example: 'New York' },
  { field: 'state', label: 'State', required: false, example: 'NY' },
  { field: 'zip_code', label: 'ZIP Code', required: false, example: '10001' },
  { field: 'department', label: 'Department', required: false, example: 'Engineering' },
  { field: 'filing_status', label: 'Filing Status', required: false, example: 'Single' },
  { field: 'state_allowances', label: 'State Allowances', required: false, example: '0' },
  { field: 'pay_frequency', label: 'Pay Frequency', required: false, example: 'Bi-weekly' },
  { field: 'pay_period_start', label: 'Pay Period Start', required: true, example: '2027-01-04' },
  { field: 'pay_period_end', label: 'Pay Period End', required: true, example: '2027-01-17' },
  { field: 'pay_date', label: 'Pay Date', required: true, example: '2027-01-22' },
  { field: 'regular_hours', label: 'Regular Hours', required: true, example: '80' },
  { field: 'regular_rate', label: 'Hourly Rate', required: true, example: '25.00' },
  { field: 'overtime_hours', label: 'Overtime Hours', required: false, example: '10' },
  { field: 'overtime_rate', label: 'Overtime Rate', required: false, example: '37.50' },
  { field: 'bonus', label: 'Bonus', required: false, example: '500.00' },
  { field: 'commission', label: 'Commission', required: false, example: '0' },
  { field: 'federal_tax', label: 'Federal Tax', required: false, example: '' },
  { field: 'state_tax', label: 'State Tax', required: false, example: '' },
  { field: 'state_programs', label: 'State Programs', required: false, example: '' },
  { field: 'social_security', label: 'Social Security', required: false, example: '' },
  { field: 'medicare', label: 'Medicare', required: false, example: '' },
  { field: 'health_insurance', label: 'Health Insurance', required: false, example: '150.00' },
  { field: 'dental_insurance', label: 'Dental Insurance', required: false, example: '25.00' },
  { field: 'vision_insurance', label: 'Vision Insurance', required: false, example: '10.00' },
  { field: 'retirement_401k', label: '401(k)', required: false, example: '200.00' },
  { field: 'other_deductions', label: 'Other Deductions', required: false, example: '0' },
  { field: 'ytd_gross_pay', label: 'YTD Gross Pay', required: false, example: '' },
  { field: 'ytd_federal_tax', label: 'YTD Federal Tax', required: false, example: '' },
  { field: 'ytd_state_tax', label: 'YTD State Tax', required: false, example: '' },
  { field: 'ytd_social_security', label: 'YTD Social Security', required: false, example: '' },
  { field: 'ytd_medicare', label: 'YTD Medicare', required: false, example: '' },
];

const TAX_TIPS = [
  'Leave Federal Tax, State Tax, State Programs, Social Security and Medicare blank and the app works them out. An amount you type always stays, so enter 0 if there is none.',
  'State tax follows the State column. If someone works in a different state from where they live, type in their state tax.',
  'State tax is worked out for 2027 pay dates only. Type it in for Connecticut, Hawaii and Maryland.',
  'State Programs is what the state takes for disability or paid leave. It is added to Other Deductions on the stub.',
  'YTD columns can stay blank if earlier checks this year were made here. Otherwise enter the totals including this check.',
];

export default function Template() {
  const downloadTemplate = (format: 'xlsx' | 'csv') => {
    // Create headers row
    const headers = TEMPLATE_COLUMNS.map(col => col.label);
    
    // Create example row
    const exampleRow = TEMPLATE_COLUMNS.map(col => col.example);
    
    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
    
    // Set column widths
    ws['!cols'] = TEMPLATE_COLUMNS.map(() => ({ wch: 18 }));
    
    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Paystub Data');
      
      // Add instructions sheet
      const instructionsWs = XLSX.utils.aoa_to_sheet([
        ['Paystub Buddy - Template Instructions'],
        [''],
        ['Required Fields:'],
        ...TEMPLATE_COLUMNS.filter(c => c.required).map(c => [`• ${c.label}`]),
        [''],
        ['Optional Fields:'],
        ...TEMPLATE_COLUMNS.filter(c => !c.required).map(c => [`• ${c.label}`]),
        [''],
        ['Notes:'],
        ['• Date format: YYYY-MM-DD (e.g., 2027-01-15)'],
        ...TAX_TIPS.map(tip => [`• ${tip}`]),
        ['• All monetary values should be in dollars (e.g., 1500.00)'],
        ['• Leave optional fields blank if not applicable'],
        ['• Each row represents one employee\'s paystub for the pay period'],
      ]);
      
      XLSX.utils.book_append_sheet(wb, instructionsWs, 'Instructions');
      XLSX.writeFile(wb, 'paystub_template.xlsx');
    } else {
      const csv = XLSX.utils.sheet_to_csv(ws);
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'paystub_template.csv';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex h-16 w-16 rounded-xl bg-primary/10 items-center justify-center mb-4">
            <FileSpreadsheet className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">Download Template</h1>
          <p className="text-muted-foreground mt-2">
            Use our spreadsheet template to prepare bulk paystub data
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 mb-8">
          <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => downloadTemplate('xlsx')}>
            <CardHeader className="text-center">
              <div className="mx-auto h-12 w-12 rounded-lg bg-success/10 flex items-center justify-center mb-2">
                <FileSpreadsheet className="h-6 w-6 text-success" />
              </div>
              <CardTitle>Excel Template (.xlsx)</CardTitle>
              <CardDescription>
                Recommended for Microsoft Excel and Google Sheets
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <Button className="w-full">
                <Download className="h-4 w-4 mr-2" />
                Download Excel
              </Button>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => downloadTemplate('csv')}>
            <CardHeader className="text-center">
              <div className="mx-auto h-12 w-12 rounded-lg bg-secondary flex items-center justify-center mb-2">
                <FileSpreadsheet className="h-6 w-6 text-secondary-foreground" />
              </div>
              <CardTitle>CSV Template (.csv)</CardTitle>
              <CardDescription>
                Universal format compatible with any spreadsheet app
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <Button variant="outline" className="w-full">
                <Download className="h-4 w-4 mr-2" />
                Download CSV
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Template Fields</CardTitle>
            <CardDescription>
              All the fields included in the template. Required fields are marked with a checkmark.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">Req.</TableHead>
                  <TableHead>Field Name</TableHead>
                  <TableHead>Example Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {TEMPLATE_COLUMNS.map(col => (
                  <TableRow key={col.field}>
                    <TableCell>
                      {col.required && (
                        <CheckCircle className="h-4 w-4 text-success" />
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{col.label}</TableCell>
                    <TableCell className="text-muted-foreground font-mono text-sm">
                      {col.example || <span className="font-sans">Can be left blank</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Tips for Using the Template</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-3">
              <CheckCircle className="h-5 w-5 text-success shrink-0 mt-0.5" />
              <p className="text-muted-foreground">
                <strong className="text-foreground">Date format:</strong> Use YYYY-MM-DD format (e.g., 2027-01-15)
              </p>
            </div>
            <div className="flex gap-3">
              <CheckCircle className="h-5 w-5 text-success shrink-0 mt-0.5" />
              <p className="text-muted-foreground">
                <strong className="text-foreground">Monetary values:</strong> Enter as plain numbers without currency symbols (e.g., 1500.00)
              </p>
            </div>
            <div className="flex gap-3">
              <CheckCircle className="h-5 w-5 text-success shrink-0 mt-0.5" />
              <p className="text-muted-foreground">
                <strong className="text-foreground">One row per paystub:</strong> Each row represents one employee's paystub for the specified pay period
              </p>
            </div>
            <div className="flex gap-3">
              <CheckCircle className="h-5 w-5 text-success shrink-0 mt-0.5" />
              <p className="text-muted-foreground">
                <strong className="text-foreground">Other optional fields:</strong> Leave blank if not applicable
              </p>
            </div>
            {TAX_TIPS.map(tip => (
              <div key={tip} className="flex gap-3">
                <CheckCircle className="h-5 w-5 text-success shrink-0 mt-0.5" />
                <p className="text-muted-foreground">{tip}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}