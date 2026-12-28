import { Link } from 'react-router-dom';
import { useBilling } from '@/hooks/useBilling';
import { FAILED_PAYMENT } from '@/lib/billing';
import { MONTHLY_PRICE } from '@/lib/plan';

/** A line under the menu when the next payday needs a plan, or a payment failed. */
export function PlanNotice() {
  const { data: billing } = useBilling();
  if (!billing?.is_on || billing.never_pays) return null;

  const failed = FAILED_PAYMENT.includes(billing.status);
  if (!failed && (billing.has_plan || !billing.free_date)) return null;

  return (
    <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-1 bg-canary px-4 py-3 md:px-8">
      <p>
        {failed
          ? 'Your last payment didn’t go through. Update your card to keep making stubs.'
          : `Your first payday was free. The next one needs the plan, $${MONTHLY_PRICE} a month. The stubs you’ve made stay yours to download.`}
      </p>
      <Link to="/settings?tab=plan" className="font-bold underline underline-offset-4">{failed ? 'Update your card' : 'See the plan'}</Link>
    </div>
  );
}
