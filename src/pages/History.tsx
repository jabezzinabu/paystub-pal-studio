import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { usePaystubs } from '@/hooks/usePaystubs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, FileText, History as HistoryIcon } from 'lucide-react';

export default function History() {
  const { user, loading: authLoading } = useAuth();
  const { data: paystubs, isLoading } = usePaystubs();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4">
          <Link to="/dashboard">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Dashboard
            </Button>
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="flex items-center gap-4 mb-8">
          <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
            <HistoryIcon className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Paystub History</h1>
            <p className="text-muted-foreground">View all generated paystubs</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Paystubs</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : !paystubs?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No paystubs yet</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Pay Date</TableHead>
                    <TableHead>Pay Period</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paystubs.map(stub => (
                    <TableRow key={stub.id}>
                      <TableCell className="font-medium">
                        {stub.employees.first_name} {stub.employees.last_name}
                      </TableCell>
                      <TableCell>{new Date(stub.pay_date).toLocaleDateString()}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(stub.pay_period_start).toLocaleDateString()} - {new Date(stub.pay_period_end).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">${stub.gross_pay.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">${stub.net_pay.toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}