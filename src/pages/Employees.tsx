import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useCompany } from '@/hooks/useCompany';
import { useEmployees, useBulkDeleteEmployees } from '@/hooks/useEmployees';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import { ArrowLeft, Users, Eye, Upload, Pencil, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function Employees() {
  const { user, loading: authLoading } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const { data: employees, isLoading } = useEmployees();
  const bulkDeleteEmployees = useBulkDeleteEmployees();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [editMode, setEditMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Fetch latest YTD data for all employees
  const { data: ytdData } = useQuery({
    queryKey: ['employees-ytd-summary', company?.id],
    queryFn: async () => {
      if (!company?.id) return {};
      
      const { data, error } = await supabase
        .from('employee_ytd_imports')
        .select('employee_id, ytd_gross_pay, import_date, created_at')
        .eq('company_id', company.id)
        .order('import_date', { ascending: false })
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const ytdMap: Record<string, number | null> = {};
      data?.forEach(record => {
        if (record.employee_id && !(record.employee_id in ytdMap)) {
          ytdMap[record.employee_id] = record.ytd_gross_pay;
        }
      });
      
      return ytdMap;
    },
    enabled: !!company?.id,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  useEffect(() => {
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  if (!companyLoading && !company) {
    navigate('/onboarding');
    return null;
  }

  const formatCurrency = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '--';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };

  const toggleSelectAll = () => {
    if (!employees) return;
    if (selectedIds.length === employees.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(employees.map(e => e.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleExitEditMode = () => {
    setEditMode(false);
    setSelectedIds([]);
  };

  const handleDelete = async () => {
    try {
      await bulkDeleteEmployees.mutateAsync(selectedIds);
      toast({
        title: 'Employees deleted',
        description: `Successfully deleted ${selectedIds.length} employee(s).`,
      });
      setSelectedIds([]);
      setEditMode(false);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to delete employees. They may have associated paystubs.',
        variant: 'destructive',
      });
    }
    setDeleteDialogOpen(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/dashboard">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Dashboard
            </Button>
          </Link>
          <div className="flex gap-2">
            {editMode ? (
              <>
                <Button 
                  variant="destructive" 
                  size="sm" 
                  disabled={selectedIds.length === 0}
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete ({selectedIds.length})
                </Button>
                <Button variant="outline" size="sm" onClick={handleExitEditMode}>
                  <X className="mr-2 h-4 w-4" />
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setEditMode(true)}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit
                </Button>
                <Button onClick={() => navigate('/import')}>
                  <Upload className="mr-2 h-4 w-4" /> Import from PDF
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center gap-4 mb-8">
          <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Employees</h1>
            <p className="text-muted-foreground">Manage your employees and their YTD information</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Employees</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : !employees?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No employees yet</p>
                <p className="text-sm mb-4">Upload a PDF to import employees</p>
                <Button onClick={() => navigate('/import')}>
                  <Upload className="mr-2 h-4 w-4" /> Import Employees
                </Button>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {editMode && (
                      <TableHead className="w-12">
                        <Checkbox 
                          checked={selectedIds.length === employees.length}
                          onCheckedChange={toggleSelectAll}
                        />
                      </TableHead>
                    )}
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead className="text-right">YTD Gross</TableHead>
                    <TableHead>Status</TableHead>
                    {!editMode && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map(emp => (
                    <TableRow 
                      key={emp.id} 
                      className={`${editMode ? '' : 'cursor-pointer hover:bg-muted/50'} ${selectedIds.includes(emp.id) ? 'bg-muted/50' : ''}`}
                      onClick={() => !editMode && navigate(`/employees/${emp.id}`)}
                    >
                      {editMode && (
                        <TableCell onClick={e => e.stopPropagation()}>
                          <Checkbox 
                            checked={selectedIds.includes(emp.id)}
                            onCheckedChange={() => toggleSelect(emp.id)}
                          />
                        </TableCell>
                      )}
                      <TableCell className="font-medium">
                        {emp.first_name} {emp.last_name}
                      </TableCell>
                      <TableCell>{emp.email || '--'}</TableCell>
                      <TableCell>{emp.department || '--'}</TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(ytdData?.[emp.id])}
                      </TableCell>
                      <TableCell>
                        <Badge variant={emp.is_active ? 'default' : 'secondary'}>
                          {emp.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      {!editMode && (
                        <TableCell className="text-right">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/employees/${emp.id}`);
                            }}
                          >
                            <Eye className="h-4 w-4 mr-1" /> View
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.length} employee(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the selected employees and remove their data from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}