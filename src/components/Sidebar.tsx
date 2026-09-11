'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthProvider';

const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV ?? 'development';

const LINKS = [
  { href: '/', label: 'Dashboard' },
  { href: '/payslips', label: 'Cedolini & Ferie' },
  { href: '/finance', label: 'Finanza' },
  { href: '/subscriptions', label: 'Abbonamenti' },
  { href: '/settings', label: 'Impostazioni' },
];

/**
 * Contenuto della sidebar di navigazione. Puramente presentazionale: e'
 * <AppShell> a decidere se mostrarla come pannello fisso (desktop/landscape)
 * o come cassetto a scomparsa (mobile/portrait) - vedi commento li'.
 */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex h-full w-64 flex-col bg-surface-light dark:bg-surface-dark">
      <div className="flex items-center gap-2 px-4 py-4">
        <span className="font-semibold text-sm">Gestionale</span>
        {APP_ENV !== 'production' && (
          <span className="text-[10px] font-bold uppercase tracking-wide rounded px-1.5 py-0.5 bg-warning/15 text-warning">
            {APP_ENV}
          </span>
        )}
      </div>

      <nav className="flex-1 space-y-1 px-2 overflow-y-auto">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            className={`block px-3 py-2 rounded-lg text-sm ${
              pathname === link.href ? 'bg-brand text-white' : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {user && (
        <div className="p-3 border-t border-black/10 dark:border-white/10">
          <button onClick={handleLogout} className="btn-secondary text-xs w-full">
            Esci
          </button>
        </div>
      )}
    </div>
  );
}
