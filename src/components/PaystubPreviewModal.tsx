import { PaystubWithEmployee } from '@/hooks/usePaystubs';
import { Company } from '@/hooks/useCompany';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Download, X } from 'lucide-react';
import { parsePayDate } from '@/lib/taxTables';

interface PaystubPreviewModalProps {
  paystub: PaystubWithEmployee | null;
  company: Company | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDownload: () => void;
  isDownloading?: boolean;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

function formatDate(dateStr: string): string {
  return parsePayDate(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function PaystubPreviewModal({
  paystub,
  company,
  open,
  onOpenChange,
  onDownload,
  isDownloading,
}: PaystubPreviewModalProps) {
  if (!paystub) return null;

  const companyAddress = [
    company?.address_line1,
    [company?.city, company?.state, company?.zip_code].filter(Boolean).join(', '),
  ].filter(Boolean).join(', ');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <DialogTitle className="text-xl">Earnings Statement</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Pay Date: {formatDate(paystub.pay_date)}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
          </Button>
        </DialogHeader>

        <div className="space-y-6">
          {/* Header Section */}
          <div className="flex justify-between items-start bg-muted/50 p-4 rounded-lg">
            <div>
              <h3 className="font-semibold text-lg">{company?.name || 'Company'}</h3>
              <p className="text-sm text-muted-foreground">{companyAddress}</p>
              {company?.ein && (
                <p className="text-sm text-muted-foreground">EIN: {company.ein}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Pay Period</p>
              <p className="font-medium">
                {formatDate(paystub.pay_period_start)} - {formatDate(paystub.pay_period_end)}
              </p>
            </div>
          </div>

          {/* Employee Info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-muted/30 p-3 rounded-lg">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Employee</p>
              <p className="font-semibold">
                {paystub.employees.first_name} {paystub.employees.last_name}
              </p>
              {paystub.employees.employee_id_number && (
                <p className="text-sm text-muted-foreground">ID: {paystub.employees.employee_id_number}</p>
              )}
              {paystub.employees.department && (
                <p className="text-sm text-muted-foreground">{paystub.employees.department}</p>
              )}
            </div>
            <div className="bg-primary/10 p-3 rounded-lg">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Net Pay</p>
              <p className="text-2xl font-bold text-primary">{formatCurrency(paystub.net_pay)}</p>
            </div>
          </div>

          <Separator />

          {/* Earnings Table */}
          <div>
            <h4 className="font-semibold mb-3">Earnings</h4>
            <div className="space-y-2 text-sm">
              <div className="grid grid-cols-4 gap-2 text-muted-foreground font-medium">
                <span>Description</span>
                <span className="text-right">Hours</span>
                <span className="text-right">Rate</span>
                <span className="text-right">Amount</span>
              </div>
              <div className="grid grid-cols-4 gap-2 py-1.5 border-b">
                <span>Regular</span>
                <span className="text-right">{paystub.regular_hours?.toFixed(2) || '0.00'}</span>
                <span className="text-right">{formatCurrency(paystub.regular_rate || 0)}</span>
                <span className="text-right">{formatCurrency(paystub.regular_pay || 0)}</span>
              </div>
              {(paystub.overtime_hours || 0) > 0 && (
                <div className="grid grid-cols-4 gap-2 py-1.5 border-b">
                  <span>Overtime</span>
                  <span className="text-right">{paystub.overtime_hours?.toFixed(2)}</span>
                  <span className="text-right">{formatCurrency(paystub.overtime_rate || 0)}</span>
                  <span className="text-right">{formatCurrency(paystub.overtime_pay || 0)}</span>
                </div>
              )}
              {(paystub.bonus || 0) > 0 && (
                <div className="grid grid-cols-4 gap-2 py-1.5 border-b">
                  <span>Bonus</span>
                  <span className="text-right">-</span>
                  <span className="text-right">-</span>
                  <span className="text-right">{formatCurrency(paystub.bonus)}</span>
                </div>
              )}
              {(paystub.commission || 0) > 0 && (
                <div className="grid grid-cols-4 gap-2 py-1.5 border-b">
                  <span>Commission</span>
                  <span className="text-right">-</span>
                  <span className="text-right">-</span>
                  <span className="text-right">{formatCurrency(paystub.commission)}</span>
                </div>
              )}
              <div className="grid grid-cols-4 gap-2 py-1.5 font-semibold bg-muted/50 rounded px-2">
                <span className="col-span-3">Gross Pay</span>
                <span className="text-right">{formatCurrency(paystub.gross_pay)}</span>
              </div>
            </div>
          </div>

          {/* Deductions Table */}
          <div>
            <h4 className="font-semibold mb-3">Deductions</h4>
            <div className="space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2 text-muted-foreground font-medium">
                <span>Description</span>
                <span className="text-right">Amount</span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                <span>Federal Tax</span>
                <span className="text-right">{formatCurrency(paystub.federal_tax || 0)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                <span>State Tax</span>
                <span className="text-right">{formatCurrency(paystub.state_tax || 0)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                <span>Social Security</span>
                <span className="text-right">{formatCurrency(paystub.social_security || 0)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                <span>Medicare</span>
                <span className="text-right">{formatCurrency(paystub.medicare || 0)}</span>
              </div>
              {(paystub.health_insurance || 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                  <span>Health Insurance</span>
                  <span className="text-right">{formatCurrency(paystub.health_insurance)}</span>
                </div>
              )}
              {(paystub.dental_insurance || 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                  <span>Dental Insurance</span>
                  <span className="text-right">{formatCurrency(paystub.dental_insurance)}</span>
                </div>
              )}
              {(paystub.vision_insurance || 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                  <span>Vision Insurance</span>
                  <span className="text-right">{formatCurrency(paystub.vision_insurance)}</span>
                </div>
              )}
              {(paystub.retirement_401k || 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                  <span>401(k)</span>
                  <span className="text-right">{formatCurrency(paystub.retirement_401k)}</span>
                </div>
              )}
              {(paystub.other_deductions || 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 py-1.5 border-b">
                  <span>Other Deductions</span>
                  <span className="text-right">{formatCurrency(paystub.other_deductions)}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 py-1.5 font-semibold bg-muted/50 rounded px-2">
                <span>Total Deductions</span>
                <span className="text-right">{formatCurrency(paystub.total_deductions)}</span>
              </div>
            </div>
          </div>

          <Separator />

          {/* Summary */}
          <div className="bg-primary text-primary-foreground p-4 rounded-lg">
            <div className="flex justify-between items-center mb-2">
              <span>Gross Pay</span>
              <span>{formatCurrency(paystub.gross_pay)}</span>
            </div>
            <div className="flex justify-between items-center mb-2">
              <span>Total Deductions</span>
              <span>-{formatCurrency(paystub.total_deductions)}</span>
            </div>
            <Separator className="my-2 bg-primary-foreground/20" />
            <div className="flex justify-between items-center text-lg font-bold">
              <span>NET PAY</span>
              <span>{formatCurrency(paystub.net_pay)}</span>
            </div>
          </div>

          {/* YTD Summary */}
          <div>
            <h4 className="font-semibold mb-3">Year-to-Date Summary</h4>
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted/30 p-3 rounded-lg">
                <p className="text-xs text-muted-foreground">YTD Gross</p>
                <p className="font-semibold">{formatCurrency(paystub.ytd_gross_pay || 0)}</p>
              </div>
              <div className="bg-muted/30 p-3 rounded-lg">
                <p className="text-xs text-muted-foreground">YTD Federal Tax</p>
                <p className="font-semibold">{formatCurrency(paystub.ytd_federal_tax || 0)}</p>
              </div>
              <div className="bg-muted/30 p-3 rounded-lg">
                <p className="text-xs text-muted-foreground">YTD State Tax</p>
                <p className="font-semibold">{formatCurrency(paystub.ytd_state_tax || 0)}</p>
              </div>
              <div className="bg-muted/30 p-3 rounded-lg">
                <p className="text-xs text-muted-foreground">YTD SS</p>
                <p className="font-semibold">{formatCurrency(paystub.ytd_social_security || 0)}</p>
              </div>
              <div className="bg-muted/30 p-3 rounded-lg">
                <p className="text-xs text-muted-foreground">YTD Medicare</p>
                <p className="font-semibold">{formatCurrency(paystub.ytd_medicare || 0)}</p>
              </div>
              <div className="bg-muted/30 p-3 rounded-lg">
                <p className="text-xs text-muted-foreground">YTD Net</p>
                <p className="font-semibold">{formatCurrency(paystub.ytd_net_pay || 0)}</p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button onClick={onDownload} disabled={isDownloading}>
              <Download className="h-4 w-4 mr-2" />
              {isDownloading ? 'Generating...' : 'Download PDF'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
