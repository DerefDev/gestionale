'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { LeaveBalance, Payslip } from '@/types/database.types';

export function usePayslips() {
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalance | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const supabase = createClient();
    setLoading(true);

    const [{ data: payslipData }, { data: balanceData }] = await Promise.all([
      supabase
        .from('payslips')
        .select('*')
        .order('period_year', { ascending: false })
        .order('period_month', { ascending: false }),
      supabase.from('leave_balances').select('*').maybeSingle(),
    ]);

    setPayslips((payslipData as Payslip[]) ?? []);
    setLeaveBalance((balanceData as LeaveBalance) ?? { user_id: '', ferie_balance: 0, rol_balance: 0 });
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { payslips, leaveBalance, loading, refresh };
}
