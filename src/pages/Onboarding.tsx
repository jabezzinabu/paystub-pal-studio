import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { StubSide } from '@/components/StubSide';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useQueryClient } from '@tanstack/react-query';
import { useCompany } from '@/hooks/useCompany';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';

const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];

export default function Onboarding() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEmployer, setIsEmployer] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    zip_code: '',
    ein: '',
  });

  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { data: company } = useCompany();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth', { replace: true });
    }
  }, [authLoading, user, navigate]);

  // Once there's a company there's nothing left to set up. This also moves on after the form saves.
  useEffect(() => {
    if (company) navigate('/dashboard', { replace: true });
  }, [company, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast({
        variant: 'destructive',
        title: 'Company name required',
        description: 'Please enter your company name.',
      });
      return;
    }

    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Not authenticated',
        description: 'Please sign in first.',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const { data, error } = await supabase.functions.invoke('internal-setup', {
        body: {
          companyData: {
            name: formData.name,
            address_line1: formData.address_line1 || null,
            address_line2: formData.address_line2 || null,
            city: formData.city || null,
            state: formData.state || null,
            zip_code: formData.zip_code || null,
            ein: formData.ein || null,
            logo_url: null,
          },
        },
      });

      if (error) {
        throw new Error(error.message);
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      // Earlier versions kept the key in the browser.
      localStorage.removeItem('internal-setup-key');

      // The app still remembers "no company" from before, and would send them straight back here
      await queryClient.invalidateQueries({ queryKey: ['company'] });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast({
        variant: 'destructive',
        title: 'Error creating company',
        description: errorMessage,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <StubSide company={formData.name.trim()}>
            <h1>Set up your company</h1>
            <p className="mb-7 mt-3 text-muted-foreground">
              These details go on every stub. Only the name is needed now, and you can change them in Settings.
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Company name</Label>
                <Input
                  id="name"
                  placeholder="Reyes &amp; Co."
                  value={formData.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="ein">EIN (Employer Identification Number)</Label>
                <Input
                  id="ein"
                  placeholder="XX-XXXXXXX"
                  value={formData.ein}
                  onChange={(e) => updateField('ein', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address_line1">Address</Label>
                <Input
                  id="address_line1"
                  placeholder="123 Main Street"
                  value={formData.address_line1}
                  onChange={(e) => updateField('address_line1', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address_line2">Suite or unit</Label>
                <Input
                  id="address_line2"
                  placeholder="Suite 100"
                  value={formData.address_line2}
                  onChange={(e) => updateField('address_line2', e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
                <div className="col-span-2 space-y-2 sm:col-span-3">
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    placeholder="New York"
                    value={formData.city}
                    onChange={(e) => updateField('city', e.target.value)}
                  />
                </div>
                <div className="space-y-2 sm:col-span-1">
                  <Label htmlFor="state">State</Label>
                  <Select
                    value={formData.state}
                    onValueChange={(value) => updateField('state', value)}
                  >
                    <SelectTrigger id="state">
                      <SelectValue placeholder="--" />
                    </SelectTrigger>
                    <SelectContent>
                      {US_STATES.map(state => (
                        <SelectItem key={state} value={state}>{state}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="zip_code">ZIP</Label>
                  <Input
                    id="zip_code"
                    placeholder="10001"
                    value={formData.zip_code}
                    onChange={(e) => updateField('zip_code', e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-accent p-4">
                <Checkbox
                  id="is-employer"
                  className="mt-0.5"
                  checked={isEmployer}
                  onCheckedChange={(checked) => setIsEmployer(checked === true)}
                />
                <Label htmlFor="is-employer" className="font-normal leading-snug">
                  I’m an employer, and I’ll only make stubs for wages my company really pays.
                </Label>
              </div>

              <Button 
                type="submit" 
                size="lg"
                className="w-full"
                disabled={isSubmitting || !isEmployer}
              >
                {isSubmitting && <Loader2 className="animate-spin" />}
                Continue
              </Button>
            </form>
    </StubSide>
  );
}
