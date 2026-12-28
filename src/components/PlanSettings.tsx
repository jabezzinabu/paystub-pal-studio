import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { FAILED_PAYMENT, openStripe, type Billing } from '@/lib/billing';
import { EMPLOYEE_LIMIT, MONTHLY_PRICE } from '@/lib/plan';

const longDate = (date: string) =>
  new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** The company's plan, in Settings. Paying, changing a card and cancelling all happen on Stripe's own pages. */
export function PlanSettings({ billing }: { billing: Billing }) {
  const { toast } = useToast();
  const [opening, setOpening] = useState(false);

  // The browser's Back button can bring this page back just as it was left
  useEffect(() => {
    const reset = () => setOpening(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const failed = FAILED_PAYMENT.includes(billing.status);
  const running = billing.has_plan || failed;
  const until = billing.paid_until && longDate(billing.paid_until);

  const open = async () => {
    setOpening(true);
    try {
      await openStripe(running ? 'manage' : 'start');
    } catch (error) {
      toast({ variant: 'destructive', title: 'The plan page didn’t open', description: error instanceof Error ? error.message : undefined });
      setOpening(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{running ? 'Your plan' : `$${MONTHLY_PRICE} a month`}</CardTitle>
        <CardDescription>
          {failed
            ? 'Your last payment didn’t go through. Update your card to keep making stubs.'
            : running
              ? `$${MONTHLY_PRICE} a month. ${until ? `${billing.is_ending ? 'It ends on' : 'It renews on'} ${until}.` : ''}`
              : `Every payday, for up to ${EMPLOYEE_LIMIT} employees.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!running && (
          <p>
            Your first payday is free. The plan starts when you pay, then renews at ${MONTHLY_PRICE} every month until you cancel.
            You can cancel here at any time, and it runs to the end of the month you’ve paid for.
          </p>
        )}
        <p className="text-muted-foreground">Stubs you’ve already made stay yours to download, with or without a plan.</p>
        {billing.can_pay ? (
          <Button size="lg" onClick={open} disabled={opening}>
            {opening && <Loader2 className="animate-spin" />}
            {failed ? 'Update your card' : running ? 'Change card, see invoices or cancel' : `Start the plan, $${MONTHLY_PRICE} a month`}
          </Button>
        ) : (
          <p>Ask your company’s admin to change the plan.</p>
        )}
        <p className="text-sm text-muted-foreground">You pay on Stripe’s own page. We never see your card number.</p>
      </CardContent>
    </Card>
  );
}
