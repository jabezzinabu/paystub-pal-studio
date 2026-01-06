import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useCompany } from '@/hooks/useCompany';
import { usePaystubs, PaystubWithEmployee } from '@/hooks/usePaystubs';
import { useGeneratePdf } from '@/hooks/useGeneratePdf';
import { useDownloadZip } from '@/hooks/useDownloadZip';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { PaystubPreviewModal } from '@/components/PaystubPreviewModal';
import { 
  ArrowLeft, 
  FileText, 
  History as HistoryIcon, 
  Download, 
  FileArchive, 
  Loader2,
  Eye
} from 'lucide-react';

export default function History() {
  const { user, loading: authLoading } = useAuth();
  const { data: company } = useCompany();
  const { data: paystubs, isLoading } = usePaystubs();
  const generatePdf = useGeneratePdf();
  const downloadZip = useDownloadZip();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [generatingIds, setGeneratingIds] = useState<Set<string>>(new Set());
  const [previewPaystub, setPreviewPaystub] = useState<PaystubWithEmployee | null>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === paystubs?.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paystubs?.map(p => p.id) || []));
    }
  };

  const handleDownloadPdf = async (paystubId: string, pdfUrl: string | null) => {
    if (!pdfUrl) {
      setGeneratingIds(prev => new Set(prev).add(paystubId));
      try {
        const result = await generatePdf.mutateAsync([paystubId]);
        if (result.results?.[0]?.pdf_url) {
          window.open(result.results[0].pdf_url, '_blank');
        }
        toast({ title: 'PDF generated and opened' });
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error generating PDF', description: error.message });
      } finally {
        setGeneratingIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(paystubId);
          return newSet;
        });
      }
    } else {
      try {
        const { data } = await supabase.storage.from('paystubs').createSignedUrl(pdfUrl, 60 * 60);
        if (data?.signedUrl) {
          window.open(data.signedUrl, '_blank');
        }
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error downloading PDF', description: error.message });
      }
    }
  };

  const handlePreviewDownload = async () => {
    if (!previewPaystub) return;
    await handleDownloadPdf(previewPaystub.id, previewPaystub.pdf_url);
  };

  const handleBulkDownload = async () => {
    if (selectedIds.size === 0) {
      toast({ variant: 'destructive', title: 'No paystubs selected' });
      return;
    }

    try {
      const result = await downloadZip.mutateAsync(Array.from(selectedIds));
      if (result.download_url) {
        window.open(result.download_url, '_blank');
        toast({ title: `Downloaded ${result.files_count} paystubs as ZIP` });
      }
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error creating ZIP', description: error.message });
    }
  };

  const handleGenerateAll = async () => {
    const missingPdfs = paystubs?.filter(p => !p.pdf_url) || [];
    if (missingPdfs.length === 0) {
      toast({ title: 'All paystubs already have PDFs' });
      return;
    }

    const ids = missingPdfs.map(p => p.id);
    setGeneratingIds(new Set(ids));

    try {
      await generatePdf.mutateAsync(ids);
      toast({ title: `Generated ${ids.length} PDFs` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error generating PDFs', description: error.message });
    } finally {
      setGeneratingIds(new Set());
    }
  };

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

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <HistoryIcon className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Paystub History</h1>
              <p className="text-muted-foreground">View and download generated paystubs</p>
            </div>
          </div>
          
          <div className="flex gap-2">
            {paystubs?.some(p => !p.pdf_url) && (
              <Button variant="outline" onClick={handleGenerateAll} disabled={generatePdf.isPending}>
                {generatePdf.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileText className="h-4 w-4 mr-2" />}
                Generate All PDFs
              </Button>
            )}
            <Button 
              onClick={handleBulkDownload} 
              disabled={selectedIds.size === 0 || downloadZip.isPending}
            >
              {downloadZip.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <FileArchive className="h-4 w-4 mr-2" />
              )}
              Download Selected ({selectedIds.size})
            </Button>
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
                <Link to="/generate" className="mt-4 inline-block">
                  <Button variant="outline" size="sm">Generate Paystubs</Button>
                </Link>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">
                      <Checkbox 
                        checked={selectedIds.size === paystubs.length && paystubs.length > 0}
                        onCheckedChange={toggleSelectAll}
                      />
                    </TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Pay Date</TableHead>
                    <TableHead>Pay Period</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paystubs.map(stub => (
                    <TableRow 
                      key={stub.id} 
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => setPreviewPaystub(stub)}
                    >
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox 
                          checked={selectedIds.has(stub.id)}
                          onCheckedChange={() => toggleSelect(stub.id)}
                        />
                      </TableCell>
                      <TableCell className="font-medium">
                        {stub.employees.first_name} {stub.employees.last_name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {stub.employees.department || '-'}
                      </TableCell>
                      <TableCell>{new Date(stub.pay_date).toLocaleDateString()}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {new Date(stub.pay_period_start).toLocaleDateString()} - {new Date(stub.pay_period_end).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">${stub.gross_pay.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">${stub.net_pay.toFixed(2)}</TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => setPreviewPaystub(stub)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => handleDownloadPdf(stub.id, stub.pdf_url)}
                            disabled={generatingIds.has(stub.id)}
                          >
                            {generatingIds.has(stub.id) ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>

      <PaystubPreviewModal
        paystub={previewPaystub}
        company={company || null}
        open={!!previewPaystub}
        onOpenChange={(open) => !open && setPreviewPaystub(null)}
        onDownload={handlePreviewDownload}
        isDownloading={previewPaystub ? generatingIds.has(previewPaystub.id) : false}
      />
    </div>
  );
}
