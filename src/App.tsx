import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import AppShell from '@/components/AppShell';
import Login from '@/pages/Login';
import { lazy, Suspense } from 'react';
import Coming from '@/pages/Coming';
import { Skeleton } from '@/components/ui';
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Upload = lazy(() => import('@/pages/Upload'));
const Students = lazy(() => import('@/pages/Students'));
const StudentProfile = lazy(() => import('@/pages/StudentProfile'));
const Analytics = lazy(() => import('@/pages/Analytics'));
const Reports = lazy(() => import('@/pages/Reports'));
const HistoryList = lazy(() => import('@/pages/History').then((m) => ({ default: m.HistoryList })));
const HistoryDetail = lazy(() => import('@/pages/History').then((m) => ({ default: m.HistoryDetail })));
const Settings = lazy(() => import('@/pages/Settings'));

function Gate() {
  const { status } = useAuth();
  if (status === 'checking') {
    return <div className="min-h-screen grid place-items-center"><Loader2 className="animate-spin text-ink-mute" aria-label="Loading" /></div>;
  }
  if (status === 'out') return <Login />;
  return (
    <Suspense fallback={<div className="p-8"><Skeleton h="h-40" /></div>}><Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="upload" element={<Upload />} />
        <Route path="students" element={<Students />} />
        <Route path="students/:id" element={<StudentProfile />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="reports" element={<Reports />} />
        <Route path="history" element={<HistoryList />} />
        <Route path="history/:id" element={<HistoryDetail />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Coming title="Page not found" phase={1} note="Use the navigation to go back." />} />
      </Route>
    </Routes></Suspense>
  );
}

export default function App() {
  return <BrowserRouter><AuthProvider><Gate /></AuthProvider></BrowserRouter>;
}
