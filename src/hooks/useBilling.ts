import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { readBilling } from '@/lib/billing';

export function useBilling() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['billing', user?.id],
    queryFn: () => readBilling(),
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
