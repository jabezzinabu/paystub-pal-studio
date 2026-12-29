import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useCompany } from "@/hooks/useCompany";
import { useEmployees, useUpdateEmployee } from "@/hooks/useEmployees";
import { useYtdImports, useCreateYtdImport, useUpdateYtdImport, useDeleteYtdImport } from "@/hooks/useImportPaystubs";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { YtdEntryForm } from "@/components/YtdEntryForm";
import { EmployeeEditForm } from "@/components/EmployeeEditForm";
import { ArrowLeft, Plus, Pencil, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { parsePayDate } from '@/lib/taxTables';
import { usePaystubs } from '@/hooks/usePaystubs';
import { useYtdTotals } from '@/hooks/useYtdTotals';
import { payText } from '@/components/PaperStub';

export default function EmployeeDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const { data: employees } = useEmployees();
  const { data: ytdImports } = useYtdImports(id);
  const { data: stubs } = usePaystubs(id);
  const { totals, isLoading: ytdLoading } = useYtdTotals(id);
  const createYtdImport = useCreateYtdImport();
  const updateYtdImport = useUpdateYtdImport();
  const deleteYtdImport = useDeleteYtdImport();
  const updateEmployee = useUpdateEmployee();
  const { toast } = useToast();
  
  const [showYtdForm, setShowYtdForm] = useState(false);
  const [showEmployeeForm, setShowEmployeeForm] = useState(false);
  const [editingYtdRecord, setEditingYtdRecord] = useState<string | null>(null);
  const [deletingYtdRecord, setDeletingYtdRecord] = useState<string | null>(null);

  // Auth redirect
  if (!authLoading && !user) {
    navigate('/auth');
    return null;
  }

  if (!companyLoading && !company) {
    navigate('/onboarding');
    return null;
  }

  const employee = employees?.find(e => e.id === id);

  if (!employee) {
    return (
      <DashboardLayout>
        <Button variant="ghost" onClick={() => navigate('/employees')} className="-ml-4 mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> All people
        </Button>
        <p className="text-muted-foreground">Employee not found.</p>
      </DashboardLayout>
    );
  }

  const formatCurrency = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '--';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };

  const current = id ? totals.get(id) : undefined;
  // Only totals entered by hand or from a PDF can be edited. A stub's totals belong to the stub.
  const latestYtd = ytdImports?.[0];
  const editingYtd = editingYtdRecord ? ytdImports?.find(r => r.id === editingYtdRecord) : null;

  const handleYtdSubmit = async (data: any) => {
    if (!id) return;
    
    await createYtdImport.mutateAsync({
      employee_id: id,
      import_date: data.import_date,
      ytd_gross_pay: data.ytd_gross_pay,
      ytd_federal_tax: data.ytd_federal_tax,
      ytd_state_tax: data.ytd_state_tax,
      ytd_local_tax: data.ytd_local_tax,
      ytd_social_security: data.ytd_social_security,
      ytd_medicare: data.ytd_medicare,
      ytd_other_deductions: data.ytd_other_deductions,
      ytd_net_pay: data.ytd_net_pay,
      notes: data.notes,
    });
    setShowYtdForm(false);
    toast({ title: 'Totals saved', description: 'The next stub adds to them.' });
  };

  const handleYtdUpdate = async (data: any) => {
    if (!editingYtdRecord) return;
    
    await updateYtdImport.mutateAsync({
      id: editingYtdRecord,
      import_date: data.import_date,
      ytd_gross_pay: data.ytd_gross_pay,
      ytd_federal_tax: data.ytd_federal_tax,
      ytd_state_tax: data.ytd_state_tax,
      ytd_local_tax: data.ytd_local_tax,
      ytd_social_security: data.ytd_social_security,
      ytd_medicare: data.ytd_medicare,
      ytd_other_deductions: data.ytd_other_deductions,
      ytd_net_pay: data.ytd_net_pay,
      notes: data.notes,
    });
    setEditingYtdRecord(null);
    toast({ title: 'Totals updated', description: 'The changes have been saved.' });
  };

  const handleYtdDelete = async () => {
    if (!deletingYtdRecord) return;
    
    try {
      await deleteYtdImport.mutateAsync(deletingYtdRecord);
      setDeletingYtdRecord(null);
      toast({ title: 'Totals deleted', description: 'The next stub no longer counts them.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error deleting record', description: error.message });
    }
  };

  const handleEmployeeUpdate = async (data: any) => {
    if (!id) return;
    
    await updateEmployee.mutateAsync({ id, ...data });
    setShowEmployeeForm(false);
    toast({ title: 'Employee updated', description: 'The employee information has been saved.' });
  };

  return (
    <DashboardLayout>
      <div>
        <Button variant="ghost" onClick={() => navigate('/employees')} className="-ml-4 mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> All people
        </Button>

        {/* Employee Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
          <div>
            <h1>
              {employee.first_name} {employee.last_name}
            </h1>
            <p className="text-muted-foreground mt-1">
              {[employee.job_title, employee.department].filter(Boolean).join(', ') || (employee.pay_rate || employee.annual_salary ? payText(employee) : 'Add their pay with Edit')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={employee.is_active ? "default" : "secondary"}>
              {employee.is_active ? 'On payday' : 'Off payday'}
            </Badge>
            <Button variant="outline" size="sm" onClick={() => setShowEmployeeForm(true)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </Button>
          </div>
        </div>

        {/* Employee Edit Dialog */}
        <Dialog open={showEmployeeForm} onOpenChange={setShowEmployeeForm}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit {employee.first_name} {employee.last_name}</DialogTitle>
            </DialogHeader>
            <EmployeeEditForm
              employee={employee}
              onSubmit={handleEmployeeUpdate}
              onCancel={() => setShowEmployeeForm(false)}
              isLoading={updateEmployee.isPending}
            />
          </DialogContent>
        </Dialog>

        <Tabs defaultValue="ytd" className="space-y-6">
          <TabsList>
            <TabsTrigger value="ytd">Pay</TabsTrigger>
            <TabsTrigger value="profile">Details</TabsTrigger>
          </TabsList>

          {/* Profile Tab */}
          <TabsContent value="profile" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    About them
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Email</span>
                    <span>{employee.email || '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Last 4 digits of SSN</span>
                    <span>{employee.ssn_last_four ? `***-**-${employee.ssn_last_four}` : '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Employee number</span>
                    <span>{employee.employee_id_number || '--'}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Address
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Street</span>
                    <span>{employee.address_line1 || '--'}</span>
                  </div>
                  {employee.address_line2 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Line 2</span>
                      <span>{employee.address_line2}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">City, state, ZIP</span>
                    <span>
                      {[employee.city, employee.state, employee.zip_code].filter(Boolean).join(', ') || '--'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Pay
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{employee.annual_salary ? 'Salary a year' : 'Hourly rate'}</span>
                    <span>{formatCurrency(employee.annual_salary || employee.pay_rate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Paid</span>
                    <span className="capitalize">{employee.pay_frequency?.replace('-', ' ') || '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Filing status</span>
                    <span className="capitalize">{employee.filing_status?.replace(/_/g, ' ') || '--'}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Employment
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Hire date</span>
                    <span>{employee.hire_date ? format(parsePayDate(employee.hire_date), 'MMM d, yyyy') : '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Department</span>
                    <span>{employee.department || '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Job title</span>
                    <span>{employee.job_title || '--'}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* YTD Tab */}
          <TabsContent value="ytd" className="space-y-6">
            
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg">Pay so far</CardTitle>
                <div className="flex gap-2">
                  {latestYtd && (
                    <Button size="sm" variant="outline" onClick={() => setEditingYtdRecord(latestYtd.id)}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit entered totals
                    </Button>
                  )}
                  <Dialog open={showYtdForm} onOpenChange={setShowYtdForm}>
                    <DialogTrigger asChild>
                      <Button size="sm">
                        <Plus className="mr-2 h-4 w-4" /> Enter totals
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Enter totals for {employee.first_name} {employee.last_name}</DialogTitle>
                      </DialogHeader>
                      <YtdEntryForm
                        initialData={latestYtd ? {
                          ytd_gross_pay: latestYtd.ytd_gross_pay ?? 0,
                          ytd_federal_tax: latestYtd.ytd_federal_tax ?? 0,
                          ytd_state_tax: latestYtd.ytd_state_tax ?? 0,
                          ytd_local_tax: latestYtd.ytd_local_tax ?? 0,
                          ytd_social_security: latestYtd.ytd_social_security ?? 0,
                          ytd_medicare: latestYtd.ytd_medicare ?? 0,
                          ytd_other_deductions: latestYtd.ytd_other_deductions ?? 0,
                          ytd_net_pay: latestYtd.ytd_net_pay ?? 0,
                        } : undefined}
                        onSubmit={handleYtdSubmit}
                        onCancel={() => setShowYtdForm(false)}
                        isLoading={createYtdImport.isPending}
                      />
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent>
                {ytdLoading ? (
                  <p className="text-muted-foreground">Loading totals...</p>
                ) : current ? (
                  <>
                    <p className="text-sm text-muted-foreground mb-4">As of {format(parsePayDate(current.date), 'MMM d, yyyy')}</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                      {([
                        ['Gross pay', current.ytd_gross_pay],
                        ['Take-home pay', current.ytd_net_pay],
                        ['Federal tax', current.ytd_federal_tax],
                        ['State tax', current.ytd_state_tax],
                        ['Social Security', current.ytd_social_security],
                        ['Medicare', current.ytd_medicare],
                      ] as const).map(([name, amount]) => (
                        <div key={name}>
                          <p className="text-sm text-muted-foreground">{name}</p>
                          <p className="text-xl font-bold">{formatCurrency(amount)}</p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground mb-4">No stubs yet. If you’ve already paid them this year, enter their totals so far.</p>
                    <Button onClick={() => setShowYtdForm(true)}>
                      <Plus className="mr-2 h-4 w-4" /> Enter totals
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Edit YTD Dialog */}
            <Dialog open={!!editingYtdRecord} onOpenChange={(open) => !open && setEditingYtdRecord(null)}>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Edit these totals</DialogTitle>
                </DialogHeader>
                {editingYtd && (
                  <YtdEntryForm
                    initialData={{
                      ytd_gross_pay: editingYtd.ytd_gross_pay ?? 0,
                      ytd_federal_tax: editingYtd.ytd_federal_tax ?? 0,
                      ytd_state_tax: editingYtd.ytd_state_tax ?? 0,
                      ytd_local_tax: editingYtd.ytd_local_tax ?? 0,
                      ytd_social_security: editingYtd.ytd_social_security ?? 0,
                      ytd_medicare: editingYtd.ytd_medicare ?? 0,
                      ytd_other_deductions: editingYtd.ytd_other_deductions ?? 0,
                      ytd_net_pay: editingYtd.ytd_net_pay ?? 0,
                      import_date: editingYtd.import_date,
                      notes: editingYtd.notes ?? '',
                    }}
                    onSubmit={handleYtdUpdate}
                    onCancel={() => setEditingYtdRecord(null)}
                    isLoading={updateYtdImport.isPending}
                  />
                )}
              </DialogContent>
            </Dialog>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Stubs</CardTitle>
              </CardHeader>
              <CardContent>
                {stubs && stubs.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Pay date</TableHead>
                        <TableHead className="text-right">Gross</TableHead>
                        <TableHead className="text-right">Take-home</TableHead>
                        <TableHead className="text-right">Gross that year</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stubs.map((stub) => (
                        <TableRow key={stub.id}>
                          <TableCell>{format(parsePayDate(stub.pay_date), 'MMM d, yyyy')}</TableCell>
                          <TableCell className="text-right">{formatCurrency(stub.gross_pay)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(stub.net_pay)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(stub.ytd_gross_pay)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-muted-foreground text-center py-4">No stubs made for them yet.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Totals entered by hand or from a PDF</CardTitle>
              </CardHeader>
              <CardContent>
                {ytdImports && ytdImports.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Source</TableHead>
                        <TableHead className="text-right">Gross Pay</TableHead>
                        <TableHead className="text-right">Net Pay</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ytdImports.map((record) => (
                        <TableRow key={record.id}>
                          <TableCell>{format(parsePayDate(record.import_date), 'MMM d, yyyy')}</TableCell>
                          <TableCell className="max-w-[150px] truncate">
                            {record.source_document || 'Manual entry'}
                          </TableCell>
                          <TableCell className="text-right">{formatCurrency(record.ytd_gross_pay)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(record.ytd_net_pay)}</TableCell>
                          <TableCell className="max-w-[200px] truncate text-muted-foreground">
                            {record.notes || '--'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setEditingYtdRecord(record.id)}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => setDeletingYtdRecord(record.id)}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-muted-foreground text-center py-4">None. Totals from your stubs are counted without this.</p>
                )}
              </CardContent>
            </Card>

            {/* Delete Confirmation Dialog */}
            <Dialog open={!!deletingYtdRecord} onOpenChange={(open) => !open && setDeletingYtdRecord(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete these totals?</DialogTitle>
                  <DialogDescription>
                    The next stub won’t count them, and nothing brings them back.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDeletingYtdRecord(null)}>
                    Cancel
                  </Button>
                  <Button 
                    variant="destructive" 
                    onClick={handleYtdDelete}
                    disabled={deleteYtdImport.isPending}
                  >
                    {deleteYtdImport.isPending ? 'Deleting...' : 'Delete'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
