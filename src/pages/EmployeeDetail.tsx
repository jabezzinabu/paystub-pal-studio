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
import { ArrowLeft, Plus, DollarSign, User, Calendar, Building, Pencil, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { parsePayDate } from '@/lib/taxTables';

export default function EmployeeDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const { data: employees } = useEmployees();
  const { data: ytdImports, isLoading: ytdLoading } = useYtdImports(id);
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
        <Button variant="ghost" onClick={() => navigate('/employees')} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Employees
        </Button>
        <p className="text-muted-foreground">Employee not found.</p>
      </DashboardLayout>
    );
  }

  const formatCurrency = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '--';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };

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
    toast({ title: 'YTD record created', description: 'The YTD values have been saved.' });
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
    toast({ title: 'YTD record updated', description: 'The changes have been saved.' });
  };

  const handleYtdDelete = async () => {
    if (!deletingYtdRecord) return;
    
    try {
      await deleteYtdImport.mutateAsync(deletingYtdRecord);
      setDeletingYtdRecord(null);
      toast({ title: 'YTD record deleted', description: 'The import has been removed.' });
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
      <div className="max-w-5xl mx-auto">
        <Button variant="ghost" onClick={() => navigate('/employees')} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Employees
        </Button>

        {/* Employee Header */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">
              {employee.first_name} {employee.last_name}
            </h1>
            <p className="text-muted-foreground mt-1">
              {employee.job_title || 'No job title'} • {employee.department || 'No department'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={employee.is_active ? "default" : "secondary"}>
              {employee.is_active ? 'Active' : 'Inactive'}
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
              <DialogTitle>Edit Employee: {employee.first_name} {employee.last_name}</DialogTitle>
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
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="ytd">YTD Information</TabsTrigger>
          </TabsList>

          {/* Profile Tab */}
          <TabsContent value="profile" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <User className="h-4 w-4" /> Personal Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Email</span>
                    <span>{employee.email || '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">SSN (Last 4)</span>
                    <span>{employee.ssn_last_four ? `***-**-${employee.ssn_last_four}` : '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Employee ID</span>
                    <span>{employee.employee_id_number || '--'}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Building className="h-4 w-4" /> Address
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
                    <span className="text-muted-foreground">City, State ZIP</span>
                    <span>
                      {[employee.city, employee.state, employee.zip_code].filter(Boolean).join(', ') || '--'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <DollarSign className="h-4 w-4" /> Pay Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pay Rate</span>
                    <span>{formatCurrency(employee.pay_rate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pay Frequency</span>
                    <span className="capitalize">{employee.pay_frequency?.replace('-', ' ') || '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Filing Status</span>
                    <span className="capitalize">{employee.filing_status?.replace(/_/g, ' ') || '--'}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Calendar className="h-4 w-4" /> Employment
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Hire Date</span>
                    <span>{employee.hire_date ? format(parsePayDate(employee.hire_date), 'MMM d, yyyy') : '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Department</span>
                    <span>{employee.department || '--'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Job Title</span>
                    <span>{employee.job_title || '--'}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* YTD Tab */}
          <TabsContent value="ytd" className="space-y-6">
            {/* Current YTD Values */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg">Current YTD Values</CardTitle>
                <div className="flex gap-2">
                  {latestYtd && (
                    <Button size="sm" variant="outline" onClick={() => setEditingYtdRecord(latestYtd.id)}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit Current
                    </Button>
                  )}
                  <Dialog open={showYtdForm} onOpenChange={setShowYtdForm}>
                    <DialogTrigger asChild>
                      <Button size="sm">
                        <Plus className="mr-2 h-4 w-4" /> Add YTD Record
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Add YTD Record for {employee.first_name} {employee.last_name}</DialogTitle>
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
                  <p className="text-muted-foreground">Loading YTD data...</p>
                ) : latestYtd ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <p className="text-sm text-muted-foreground">YTD Gross Pay</p>
                      <p className="text-2xl font-bold">{formatCurrency(latestYtd.ytd_gross_pay)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Federal Tax</p>
                      <p className="text-2xl font-bold">{formatCurrency(latestYtd.ytd_federal_tax)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">State Tax</p>
                      <p className="text-2xl font-bold">{formatCurrency(latestYtd.ytd_state_tax)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">YTD Net Pay</p>
                      <p className="text-2xl font-bold">{formatCurrency(latestYtd.ytd_net_pay)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Social Security</p>
                      <p className="text-lg font-semibold">{formatCurrency(latestYtd.ytd_social_security)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Medicare</p>
                      <p className="text-lg font-semibold">{formatCurrency(latestYtd.ytd_medicare)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Local Tax</p>
                      <p className="text-lg font-semibold">{formatCurrency(latestYtd.ytd_local_tax)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Other Deductions</p>
                      <p className="text-lg font-semibold">{formatCurrency(latestYtd.ytd_other_deductions)}</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground mb-4">No YTD data available for this employee.</p>
                    <Button onClick={() => setShowYtdForm(true)}>
                      <Plus className="mr-2 h-4 w-4" /> Add YTD Record
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Edit YTD Dialog */}
            <Dialog open={!!editingYtdRecord} onOpenChange={(open) => !open && setEditingYtdRecord(null)}>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Edit YTD Record</DialogTitle>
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

            {/* YTD Import History */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">YTD Import History</CardTitle>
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
                  <p className="text-muted-foreground text-center py-4">No import history available.</p>
                )}
              </CardContent>
            </Card>

            {/* Delete Confirmation Dialog */}
            <Dialog open={!!deletingYtdRecord} onOpenChange={(open) => !open && setDeletingYtdRecord(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete YTD Import</DialogTitle>
                  <DialogDescription>
                    Are you sure you want to delete this YTD import record? This action cannot be undone.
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
