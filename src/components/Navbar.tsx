'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeToggle } from './ThemeToggle';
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

export function Navbar() {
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
    <header className="sticky top-0 z-20 border-b border-black/10 dark:border-white/10 bg-surface-light/90 dark:bg-surface-dark/90 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 py-3 flex items-center gap-4">
        <span className="font-semibold text-sm shrink-0">Gestionale</span>

        {APP_ENV !== 'production' && (
          <span className="text-[10px] font-bold uppercase tracking-wide rounded px-1.5 py-0.5 bg-warning/15 text-warning">
            {APP_ENV}
          </span>
        )}

        <nav className="hidden md:flex items-center gap-1 text-sm ml-4 overflow-x-auto">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap ${
                pathname === link.href
                  ? 'bg-brand text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          {user && (
            <button onClick={handleLogout} className="btn-secondary text-xs">
              Esci
            </button>
          )}
        </div>
      </div>

      <nav className="md:hidden flex items-center gap-1 text-xs px-4 pb-2 overflow-x-auto">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
              pathname === link.href ? 'bg-brand text-white' : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
