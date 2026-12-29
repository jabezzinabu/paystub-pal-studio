import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PaidBy } from "@/components/PaidBy";
import type { Employee } from "@/hooks/useEmployees";

interface EmployeeEditFormProps {
  employee: Employee;
  onSubmit: (data: Partial<Employee>) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function EmployeeEditForm({ employee, onSubmit, onCancel, isLoading }: EmployeeEditFormProps) {
  const [formData, setFormData] = useState({
    first_name: employee.first_name,
    last_name: employee.last_name,
    email: employee.email || '',
    employee_id_number: employee.employee_id_number || '',
    ssn_last_four: employee.ssn_last_four || '',
    department: employee.department || '',
    job_title: employee.job_title || '',
    address_line1: employee.address_line1 || '',
    address_line2: employee.address_line2 || '',
    city: employee.city || '',
    state: employee.state || '',
    zip_code: employee.zip_code || '',
    paid_by: employee.annual_salary ? 'year' : 'hour',
    pay_rate: employee.pay_rate?.toString() || '',
    annual_salary: employee.annual_salary?.toString() || '',
    pay_frequency: employee.pay_frequency || 'bi-weekly',
    filing_status: employee.filing_status || 'single',
    federal_allowances: employee.federal_allowances?.toString() || '0',
    state_allowances: employee.state_allowances?.toString() || '0',
    hire_date: employee.hire_date || '',
    is_active: employee.is_active ?? true,
  });

  const handleChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      first_name: formData.first_name,
      last_name: formData.last_name,
      email: formData.email || null,
      employee_id_number: formData.employee_id_number || null,
      ssn_last_four: formData.ssn_last_four || null,
      department: formData.department || null,
      job_title: formData.job_title || null,
      address_line1: formData.address_line1 || null,
      address_line2: formData.address_line2 || null,
      city: formData.city || null,
      state: formData.state || null,
      zip_code: formData.zip_code || null,
      pay_rate: formData.paid_by === 'hour' && formData.pay_rate ? parseFloat(formData.pay_rate) : null,
      annual_salary: formData.paid_by === 'year' && formData.annual_salary ? parseFloat(formData.annual_salary) : null,
      pay_frequency: formData.pay_frequency as Employee['pay_frequency'],
      filing_status: formData.filing_status as Employee['filing_status'],
      federal_allowances: formData.federal_allowances ? parseInt(formData.federal_allowances) : 0,
      state_allowances: formData.state_allowances ? parseInt(formData.state_allowances) : 0,
      hire_date: formData.hire_date || null,
      is_active: formData.is_active,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">About them</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">First name</Label>
              <Input
                id="first_name"
                value={formData.first_name}
                onChange={(e) => handleChange('first_name', e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last name</Label>
              <Input
                id="last_name"
                value={formData.last_name}
                onChange={(e) => handleChange('last_name', e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="employee_id_number">Employee number</Label>
              <Input
                id="employee_id_number"
                value={formData.employee_id_number}
                onChange={(e) => handleChange('employee_id_number', e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ssn_last_four">Last 4 digits of their SSN</Label>
              <Input
                id="ssn_last_four"
                maxLength={4}
                value={formData.ssn_last_four}
                onChange={(e) => handleChange('ssn_last_four', e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hire_date">Hire date</Label>
              <Input
                id="hire_date"
                type="date"
                value={formData.hire_date}
                onChange={(e) => handleChange('hire_date', e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Pay and job</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="department">Department</Label>
              <Input
                id="department"
                value={formData.department}
                onChange={(e) => handleChange('department', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="job_title">Job title</Label>
              <Input
                id="job_title"
                value={formData.job_title}
                onChange={(e) => handleChange('job_title', e.target.value)}
              />
            </div>
          </div>
          <PaidBy value={formData.paid_by} onChange={(value) => handleChange('paid_by', value)} />
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="pay">{formData.paid_by === 'year' ? 'Salary a year' : 'Hourly rate'}</Label>
              <Input
                id="pay"
                type="number"
                min="0.01"
                step="0.01"
                value={formData.paid_by === 'year' ? formData.annual_salary : formData.pay_rate}
                onChange={(e) => handleChange(formData.paid_by === 'year' ? 'annual_salary' : 'pay_rate', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay_frequency">Paid</Label>
              <Select value={formData.pay_frequency} onValueChange={(v) => handleChange('pay_frequency', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Every week</SelectItem>
                  <SelectItem value="bi-weekly">Every two weeks</SelectItem>
                  <SelectItem value="semi-monthly">Twice a month</SelectItem>
                  <SelectItem value="monthly">Once a month</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="filing_status">Filing status, from their W-4</Label>
              <Select value={formData.filing_status} onValueChange={(v) => handleChange('filing_status', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single</SelectItem>
                  <SelectItem value="married_filing_jointly">Married, filing jointly</SelectItem>
                  <SelectItem value="married_filing_separately">Married, filing separately</SelectItem>
                  <SelectItem value="head_of_household">Head of household</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Payday</Label>
              <Select value={formData.is_active ? 'active' : 'inactive'} onValueChange={(v) => handleChange('is_active', v === 'active')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">On payday</SelectItem>
                  <SelectItem value="inactive">Off payday</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="federal_allowances">Federal allowances</Label>
              <Input
                id="federal_allowances"
                type="number"
                value={formData.federal_allowances}
                onChange={(e) => handleChange('federal_allowances', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="state_allowances">State allowances</Label>
              <Input
                id="state_allowances"
                type="number"
                value={formData.state_allowances}
                onChange={(e) => handleChange('state_allowances', e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Address</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="address_line1">Street address</Label>
            <Input
              id="address_line1"
              value={formData.address_line1}
              onChange={(e) => handleChange('address_line1', e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address_line2">Apartment or unit</Label>
            <Input
              id="address_line2"
              value={formData.address_line2}
              onChange={(e) => handleChange('address_line2', e.target.value)}
              placeholder="Apt, Suite, etc."
            />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                value={formData.city}
                onChange={(e) => handleChange('city', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Input
                id="state"
                maxLength={2}
                value={formData.state}
                onChange={(e) => handleChange('state', e.target.value.toUpperCase())}
                placeholder="CA"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="zip_code">ZIP</Label>
              <Input
                id="zip_code"
                value={formData.zip_code}
                onChange={(e) => handleChange('zip_code', e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isLoading}>
          {isLoading ? 'Saving...' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
