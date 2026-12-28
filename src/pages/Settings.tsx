import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/lib/auth';
import { useBilling } from '@/hooks/useBilling';
import { useCompany, useUpdateCompany } from '@/hooks/useCompany';
import { readBilling } from '@/lib/billing';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout, PageTitle } from '@/components/layouts/DashboardLayout';
import { PlanSettings } from '@/components/PlanSettings';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Building2, Upload, Loader2 } from 'lucide-react';

const companySchema = z.object({
  name: z.string().min(1, 'Company name is required'),
  address_line1: z.string().optional(),
  address_line2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip_code: z.string().optional(),
  ein: z.string().optional(),
});

type CompanyFormData = z.infer<typeof companySchema>;

export default function Settings() {
  const { user, loading: authLoading } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const { data: billing } = useBilling();
  const updateCompany = useUpdateCompany();
  const queryClient = useQueryClient();
  const [search, setSearch] = useSearchParams();
  const backFromStripe = search.get('plan');
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState('company');
  const showPlan = !!billing?.is_on && !billing.never_pays;
  const [isUploading, setIsUploading] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const form = useForm<CompanyFormData>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      name: '',
      address_line1: '',
      address_line2: '',
      city: '',
      state: '',
      zip_code: '',
      ein: '',
    },
  });

  useEffect(() => {
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (company) {
      form.reset({
        name: company.name || '',
        address_line1: company.address_line1 || '',
        address_line2: company.address_line2 || '',
        city: company.city || '',
        state: company.state || '',
        zip_code: company.zip_code || '',
        ein: company.ein || '',
      });
      if (company.logo_url) {
        loadLogoUrl(company.logo_url);
      }
    }
  }, [company, form]);

  // Stripe sends people back here, so ask it where the plan stands now
  useEffect(() => {
    if (!user || !backFromStripe) return;
    setSearch({ tab: 'plan' }, { replace: true });
    readBilling(true).then((now) => {
      queryClient.setQueryData(['billing', user.id], now);
      if (backFromStripe !== 'started') return;
      if (!now?.has_plan) throw new Error('Not there yet');
      toast({ title: 'Your plan is on' });
    }).catch(() => {
      toast({ title: 'Your plan is still being checked', description: 'Reload this page in a minute. You don’t need to pay again.' });
    });
  }, [user, backFromStripe, setSearch, queryClient, toast]);

  const loadLogoUrl = async (path: string) => {
    if (path.startsWith('http')) {
      setLogoUrl(path);
    } else {
      const { data } = supabase.storage.from('company-assets').getPublicUrl(path);
      setLogoUrl(data.publicUrl);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !company) return;

    setIsUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${company.id}/logo.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('company-assets')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      await updateCompany.mutateAsync({ id: company.id, logo_url: fileName });

      const { data } = supabase.storage.from('company-assets').getPublicUrl(fileName);
      setLogoUrl(data.publicUrl + '?t=' + Date.now());

      toast({ title: 'Logo uploaded successfully' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Upload failed', description: error.message });
    } finally {
      setIsUploading(false);
    }
  };

  const onSubmit = async (data: CompanyFormData) => {
    if (!company) return;

    try {
      await updateCompany.mutateAsync({
        id: company.id,
        name: data.name,
        address_line1: data.address_line1 || null,
        address_line2: data.address_line2 || null,
        city: data.city || null,
        state: data.state || null,
        zip_code: data.zip_code || null,
        ein: data.ein || null,
      });

      toast({ title: 'Settings saved successfully' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error saving settings', description: error.message });
    }
  };

  if (authLoading || companyLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-3xl">
        <PageTitle title="Settings">Your company details go on every stub.</PageTitle>

        <Tabs
          value={showPlan && search.get('tab') === 'plan' ? 'plan' : tab}
          onValueChange={(next) => { setTab(next); setSearch(next === 'plan' ? { tab: next } : {}, { replace: true }); }}
          className="space-y-6"
        >
          <TabsList className={cn('grid w-full', showPlan ? 'grid-cols-3' : 'grid-cols-2')}>
            <TabsTrigger value="company">Company</TabsTrigger>
            <TabsTrigger value="branding">Logo</TabsTrigger>
            {showPlan && <TabsTrigger value="plan">Plan</TabsTrigger>}
          </TabsList>

          <TabsContent value="company">
            <Card>
              <CardHeader>
                <CardTitle>
                  Company details
                </CardTitle>
                <CardDescription>
                  Shown on every stub, apart from the second address line
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="name">Company name</Label>
                    <Input id="name" {...form.register('name')} />
                    {form.formState.errors.name && (
                      <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                    )}
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="address_line1">Address</Label>
                      <Input id="address_line1" {...form.register('address_line1')} placeholder="123 Main St" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="address_line2">Suite or unit</Label>
                      <Input id="address_line2" {...form.register('address_line2')} placeholder="Suite 100" />
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="city">City</Label>
                      <Input id="city" {...form.register('city')} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="state">State</Label>
                      <Input id="state" {...form.register('state')} placeholder="CA" maxLength={2} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="zip_code">ZIP</Label>
                      <Input id="zip_code" {...form.register('zip_code')} placeholder="12345" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ein">EIN</Label>
                    <Input id="ein" {...form.register('ein')} placeholder="XX-XXXXXXX" />
                    <p className="text-xs text-muted-foreground">Optional. Your tax number as an employer.</p>
                  </div>

                  <Button type="submit" disabled={updateCompany.isPending}>
                    {updateCompany.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Save
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {showPlan && <TabsContent value="plan"><PlanSettings billing={billing} /></TabsContent>}

          <TabsContent value="branding">
            <Card>
              <CardHeader>
                <CardTitle>
                  Company logo
                </CardTitle>
                <CardDescription>
                  Your logo is saved here, but it isn’t printed on stubs yet
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-start gap-6">
                  <div className="h-24 w-24 rounded-lg border-2 border-dashed border-muted-foreground/25 flex items-center justify-center overflow-hidden bg-muted">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Company logo" className="h-full w-full object-contain" />
                    ) : (
                      <Building2 className="h-8 w-8 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 space-y-4">
                    <div>
                      <h4 className="font-medium mb-1">Upload Logo</h4>
                      <p className="text-sm text-muted-foreground">
                        Recommended: 200x200px or larger, PNG or JPG format
                      </p>
                    </div>
                    <div>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg"
                        onChange={handleLogoUpload}
                        className="hidden"
                        id="logo-upload"
                        disabled={isUploading}
                      />
                      <label htmlFor="logo-upload">
                        <Button asChild variant="outline" disabled={isUploading}>
                          <span>
                            {isUploading ? (
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4 mr-2" />
                            )}
                            {isUploading ? 'Uploading...' : 'Choose File'}
                          </span>
                        </Button>
                      </label>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
