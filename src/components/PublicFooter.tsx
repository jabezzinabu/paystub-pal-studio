import { Link } from 'react-router-dom';
import { SUPPORT_EMAIL } from '@/lib/plan';

export function PublicFooter() {
  return (
    <footer className="bg-primary px-4 py-8 text-primary-foreground md:px-8">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-10 gap-y-3">
        <p className="max-w-2xl text-sm text-white/75">
          Paystub Buddy makes pay stubs for employers. It doesn’t file taxes, move money or give tax advice.
          {SUPPORT_EMAIL && ' When you write to us, please leave out pay records and Social Security numbers.'}
        </p>
        <nav className="flex flex-wrap gap-x-6 font-semibold">
          <Link className="flex h-11 items-center hover:underline" to="/privacy">Privacy</Link>
          <Link className="flex h-11 items-center hover:underline" to="/auth">Sign in</Link>
          {SUPPORT_EMAIL && <a className="flex h-11 items-center hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
        </nav>
      </div>
    </footer>
  );
}
