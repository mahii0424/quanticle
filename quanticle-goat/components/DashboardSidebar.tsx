'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Search, ClipboardList, FlaskConical, BarChart3,
  FileText, BookOpen, FolderOpen, Database, ArrowLeft
} from 'lucide-react';

const navItems = [
  { href: '/dashboard/gap', label: 'The GAP', icon: Search },
  { href: '/dashboard/systematic', label: 'Systematic Review', icon: ClipboardList },
  { href: '/dashboard/simulation', label: 'Simulation', icon: FlaskConical },
  { href: '/dashboard/meta', label: 'Meta-Analysis', icon: BarChart3 },
  { href: '/dashboard/protocols', label: 'Protocols', icon: FileText },
  { href: '/dashboard/papers', label: 'Papers', icon: BookOpen },
  { href: '/dashboard/projects', label: 'Projects', icon: FolderOpen },
  { href: '/dashboard/data', label: 'Data Hub', icon: Database },
];

export default function DashboardSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-64 bg-zinc-900/50 border-r border-zinc-800 min-h-screen flex flex-col">
      <div className="p-6 border-b border-zinc-800">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
            <span className="text-zinc-950 font-bold text-sm">Q</span>
          </div>
          <span className="text-lg font-bold text-white">Quanticle</span>
        </Link>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-zinc-800">
        <Link href="/" className="flex items-center gap-2 text-zinc-500 hover:text-zinc-300 text-sm transition-colors px-3 py-2">
          <ArrowLeft size={16} />
          Back to home
        </Link>
      </div>
    </aside>
  );
}
