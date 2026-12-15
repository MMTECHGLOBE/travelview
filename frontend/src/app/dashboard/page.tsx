'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function DashboardRootRedirect() {
  const router = useRouter();
  const { loading, user, defaultDashboard } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
    } else {
      router.replace(defaultDashboard || '/dashboard/corporate');
    }
  }, [loading, user, defaultDashboard, router]);

  return (
    <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#071511] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-[#1B5A48]" />
    </div>
  );
}
