import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useCompany } from '@/hooks/useCompany';
import { useEmployees } from '@/hooks/useEmployees';
import { usePaystubs } from '@/hooks/usePaystubs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FileText, 
  Users, 
  Download, 
  Upload, 
  Building2, 
  LogOut,
  ArrowRight,
  FileSpreadsheet,
  History
} from 'lucide-react';

export default function Dashboard() {
  const { user, loading: authLoading, signOut } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const { data: employees, isLoading: employeesLoading } = useEmployees();
  const { data: paystubs, isLoading: paystubsLoading } = usePaystubs();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!authLoading && user && !companyLoading && !company) {
      navigate('/onboarding');
    }
  }, [user, authLoading, company, companyLoading, navigate]);

  if (authLoading || companyLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-12 w-64 mb-8" />
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map(i => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const activeEmployees = employees?.filter(e => e.is_active) || [];
  const recentPaystubs = paystubs?.slice(0, 5) || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-foreground">PayStub Pro</h1>
              <p className="text-sm text-muted-foreground">{company?.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/settings">
              <Button variant="ghost" size="sm">
                <Building2 className="h-4 w-4 mr-2" />
                Settings
              </Button>
            </Link>
            <Button variant="ghost" size="sm" onClick={() => signOut()}>
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Stats */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Employees
              </CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {employeesLoading ? <Skeleton className="h-8 w-16" /> : activeEmployees.length}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Active employees
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Paystubs Generated
              </CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {paystubsLoading ? <Skeleton className="h-8 w-16" /> : paystubs?.length || 0}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Total all time
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                This Month
              </CardTitle>
              <History className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {paystubsLoading ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  paystubs?.filter(p => {
                    const date = new Date(p.created_at);
                    const now = new Date();
                    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
                  }).length || 0
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Paystubs this month
              </p>
            </CardContent>
          </Card>

          <Card className="bg-primary text-primary-foreground">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-primary-foreground/80">
                Quick Action
              </CardTitle>
              <Upload className="h-4 w-4 text-primary-foreground/80" />
            </CardHeader>
            <CardContent>
              <Link to="/generate">
                <Button variant="secondary" size="sm" className="mt-2">
                  Generate Paystubs
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Main Actions */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-8">
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center mb-2">
                <Download className="h-6 w-6 text-primary" />
              </div>
              <CardTitle>Download Template</CardTitle>
              <CardDescription>
                Get our Excel template with all required fields for bulk paystub generation
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/template">
                <Button className="w-full">
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Get Template
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="h-12 w-12 rounded-lg bg-accent/10 flex items-center justify-center mb-2">
                <Upload className="h-6 w-6 text-accent" />
              </div>
              <CardTitle>Generate Paystubs</CardTitle>
              <CardDescription>
                Upload your filled spreadsheet to generate paystubs for all employees
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/generate">
                <Button className="w-full" variant="outline">
                  <Upload className="h-4 w-4 mr-2" />
                  Upload & Generate
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="h-12 w-12 rounded-lg bg-secondary flex items-center justify-center mb-2">
                <Users className="h-6 w-6 text-secondary-foreground" />
              </div>
              <CardTitle>Manage Employees</CardTitle>
              <CardDescription>
                View and manage your employee profiles and their paystub history
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/employees">
                <Button className="w-full" variant="outline">
                  <Users className="h-4 w-4 mr-2" />
                  View Employees
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Paystubs</CardTitle>
            <CardDescription>
              Recently generated paystubs
            </CardDescription>
          </CardHeader>
          <CardContent>
            {paystubsLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : recentPaystubs.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No paystubs generated yet</p>
                <p className="text-sm">Upload a spreadsheet to get started</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentPaystubs.map(paystub => (
                  <div 
                    key={paystub.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <p className="font-medium">
                          {paystub.employees.first_name} {paystub.employees.last_name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Pay date: {new Date(paystub.pay_date).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">${paystub.net_pay.toFixed(2)}</p>
                      <p className="text-xs text-muted-foreground">Net Pay</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {recentPaystubs.length > 0 && (
              <div className="mt-4 text-center">
                <Link to="/history">
                  <Button variant="ghost" size="sm">
                    View All Paystubs
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}