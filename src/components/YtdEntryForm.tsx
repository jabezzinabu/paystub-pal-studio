import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from "date-fns";

interface YtdFormData {
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_local_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_other_deductions: number;
  ytd_net_pay: number;
  import_date: string;
  notes: string;
}

interface YtdEntryFormProps {
  initialData?: Partial<YtdFormData>;
  onSubmit: (data: YtdFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function YtdEntryForm({ initialData, onSubmit, onCancel, isLoading }: YtdEntryFormProps) {
  const [formData, setFormData] = useState<YtdFormData>({
    ytd_gross_pay: initialData?.ytd_gross_pay ?? 0,
    ytd_federal_tax: initialData?.ytd_federal_tax ?? 0,
    ytd_state_tax: initialData?.ytd_state_tax ?? 0,
    ytd_local_tax: initialData?.ytd_local_tax ?? 0,
    ytd_social_security: initialData?.ytd_social_security ?? 0,
    ytd_medicare: initialData?.ytd_medicare ?? 0,
    ytd_other_deductions: initialData?.ytd_other_deductions ?? 0,
    ytd_net_pay: initialData?.ytd_net_pay ?? 0,
    import_date: initialData?.import_date ?? format(new Date(), 'yyyy-MM-dd'),
    notes: initialData?.notes ?? '',
  });

  const handleChange = (field: keyof YtdFormData, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">YTD Values</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Earnings Section */}
          <div className="space-y-4">
            <h4 className="font-medium text-sm text-muted-foreground">Earnings</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ytd_gross_pay">YTD Gross Pay</Label>
                <Input
                  id="ytd_gross_pay"
                  type="number"
                  step="0.01"
                  value={formData.ytd_gross_pay}
                  onChange={(e) => handleChange('ytd_gross_pay', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ytd_net_pay">YTD Net Pay</Label>
                <Input
                  id="ytd_net_pay"
                  type="number"
                  step="0.01"
                  value={formData.ytd_net_pay}
                  onChange={(e) => handleChange('ytd_net_pay', parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          {/* Taxes Section */}
          <div className="space-y-4">
            <h4 className="font-medium text-sm text-muted-foreground">Taxes</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ytd_federal_tax">Federal Tax</Label>
                <Input
                  id="ytd_federal_tax"
                  type="number"
                  step="0.01"
                  value={formData.ytd_federal_tax}
                  onChange={(e) => handleChange('ytd_federal_tax', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ytd_state_tax">State Tax</Label>
                <Input
                  id="ytd_state_tax"
                  type="number"
                  step="0.01"
                  value={formData.ytd_state_tax}
                  onChange={(e) => handleChange('ytd_state_tax', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ytd_local_tax">Local Tax</Label>
                <Input
                  id="ytd_local_tax"
                  type="number"
                  step="0.01"
                  value={formData.ytd_local_tax}
                  onChange={(e) => handleChange('ytd_local_tax', parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          {/* Deductions Section */}
          <div className="space-y-4">
            <h4 className="font-medium text-sm text-muted-foreground">FICA & Other Deductions</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ytd_social_security">Social Security</Label>
                <Input
                  id="ytd_social_security"
                  type="number"
                  step="0.01"
                  value={formData.ytd_social_security}
                  onChange={(e) => handleChange('ytd_social_security', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ytd_medicare">Medicare</Label>
                <Input
                  id="ytd_medicare"
                  type="number"
                  step="0.01"
                  value={formData.ytd_medicare}
                  onChange={(e) => handleChange('ytd_medicare', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ytd_other_deductions">Other Deductions</Label>
                <Input
                  id="ytd_other_deductions"
                  type="number"
                  step="0.01"
                  value={formData.ytd_other_deductions}
                  onChange={(e) => handleChange('ytd_other_deductions', parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          {/* Metadata Section */}
          <div className="space-y-4">
            <h4 className="font-medium text-sm text-muted-foreground">Record Details</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="import_date">Effective Date</Label>
                <Input
                  id="import_date"
                  type="date"
                  value={formData.import_date}
                  onChange={(e) => handleChange('import_date', e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                placeholder="Optional notes about the source of this data..."
                value={formData.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
              />
            </div>
          </div>

          {/* Summary */}
          <div className="bg-muted/50 rounded-lg p-4">
            <h4 className="font-medium text-sm mb-2">Summary</h4>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <span className="text-muted-foreground">YTD Gross:</span>
              <span className="font-medium">{formatCurrency(formData.ytd_gross_pay)}</span>
              <span className="text-muted-foreground">Total Taxes:</span>
              <span className="font-medium">{formatCurrency(formData.ytd_federal_tax + formData.ytd_state_tax + formData.ytd_local_tax)}</span>
              <span className="text-muted-foreground">Total FICA:</span>
              <span className="font-medium">{formatCurrency(formData.ytd_social_security + formData.ytd_medicare)}</span>
              <span className="text-muted-foreground">YTD Net:</span>
              <span className="font-medium">{formatCurrency(formData.ytd_net_pay)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Saving...' : 'Save YTD Record'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
