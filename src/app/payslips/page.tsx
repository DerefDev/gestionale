'use client';

import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { PayslipUploader } from '@/components/payslip/PayslipUploader';
import { PayslipConfirmForm } from '@/components/payslip/PayslipConfirmForm';
import { PayslipList } from '@/components/payslip/PayslipList';
import { LeaveBalanceCard } from '@/components/payslip/LeaveBalanceCard';
import { LeaveProjectionCard } from '@/components/payslip/LeaveProjectionCard';
import { BridgeDaysCard } from '@/components/payslip/BridgeDaysCard';
import { useAccounts } from '@/lib/hooks/useAccounts';
import { usePayslips } from '@/lib/hooks/usePayslips';
import { useSimulatedDate } from '@/context/SimulatedDateProvider';
import type { ParsedPayslipFields } from '@/lib/ocr/parsePayslip';

export default function PayslipsPage() {
  const { accounts } = useAccounts();
  const { payslips, leaveBalance, refresh } = usePayslips();
  const { now } = useSimulatedDate();
  const [extracted, setExtracted] = useState<{ fields: ParsedPayslipFields; rawText: string } | null>(null);

  return (
    <AppShell>
      <h1 className="text-xl font-semibold">Cedolini, Ferie & ROL</h1>

      {accounts.length === 0 && (
        <p className="text-sm rounded-lg bg-warning/10 text-warning px-3 py-2">
          Crea prima un conto nella sezione Finanza per poter registrare l&apos;accredito dello
          stipendio.
        </p>
      )}

      <LeaveBalanceCard leaveBalance={leaveBalance} />

      <div className="grid md:grid-cols-2 gap-4">
        <PayslipUploader onExtracted={(fields, rawText) => setExtracted({ fields, rawText })} />
        <PayslipConfirmForm
          accounts={accounts}
          leaveBalance={leaveBalance}
          extracted={extracted}
          onSaved={() => {
            setExtracted(null);
            refresh();
          }}
        />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <LeaveProjectionCard leaveBalance={leaveBalance} now={now} />
        <BridgeDaysCard leaveBalance={leaveBalance} now={now} />
      </div>

      <PayslipList payslips={payslips} onChanged={refresh} />
    </AppShell>
  );
}
