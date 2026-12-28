import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useCompany } from '@/hooks/useCompany';
import { NavLink } from '@/components/NavLink';
import { PlanNotice } from '@/components/PlanNotice';
import { Skeleton } from '@/components/ui/skeleton';

const PAGES = [
  { title: 'Payday', url: '/dashboard' },
  { title: 'Pay stubs', url: '/history' },
  { title: 'People', url: '/employees' },
  { title: 'Settings', url: '/settings' },
];

interface DashboardLayoutProps {
  children: React.ReactNode;
  /** Lets a page run to the edges of the window. */
  bleed?: boolean;
}

export function DashboardLayout({ children, bleed }: DashboardLayoutProps) {
  const { user, loading: authLoading, signOut } = useAuth();
  const { data: company, isLoading: companyLoading } = useCompany();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) navigate('/auth');
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!authLoading && user && !companyLoading && !company) navigate('/onboarding');
  }, [user, authLoading, company, companyLoading, navigate]);

  if (authLoading || companyLoading) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 p-8 pt-24">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!user || !company) return null;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-8 border-b bg-background px-4 md:h-16 md:px-8">
        <Link to="/dashboard" className="mr-auto py-3 text-lg font-extrabold tracking-tight md:mr-0">Paystub Buddy</Link>
        <nav aria-label="App" className="order-last -mx-1 flex w-full self-stretch md:order-none md:mx-0 md:w-auto">
          {PAGES.map(({ title, url }) => (
            <NavLink
              key={url}
              to={url}
              className="flex h-11 flex-1 items-center justify-center whitespace-nowrap px-1 font-medium text-muted-foreground transition hover:text-foreground md:h-auto md:flex-none md:px-3.5"
              activeClassName="font-bold text-foreground shadow-[inset_0_-4px_hsl(var(--canary))]"
            >
              {title}
            </NavLink>
          ))}
        </nav>
        <span className="ml-auto hidden max-w-60 truncate text-muted-foreground lg:block">{company.name}</span>
        <button type="button" className="h-11 font-medium text-muted-foreground hover:text-foreground md:ml-auto lg:ml-0" onClick={() => signOut()}>
          Sign out
        </button>
      </header>
      <PlanNotice />
      <main className={bleed ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8 md:py-12'}>
        {children}
      </main>
    </div>
  );
}

/** The title at the top of a page, with its main buttons. */
export function PageTitle({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div className="max-w-2xl">
        <h1>{title}</h1>
        {children && <p className="mt-3 text-lg text-muted-foreground">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
