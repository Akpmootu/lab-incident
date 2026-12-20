import { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Layout from './components/Layout';
import { PageSkeleton } from './components/Skeleton';
const LandingPage = lazy(() => import('./pages/LandingPage'));
const IncidentForm = lazy(() => import('./pages/IncidentForm'));
const IncidentReport = lazy(() => import('./pages/IncidentReport'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ChartDashboard = lazy(() => import('./pages/ChartDashboard'));
const DataTable = lazy(() => import('./pages/DataTable'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const NotificationSettings = lazy(() => import('./pages/NotificationSettings'));
const OfflineDrafts = lazy(() => import('./pages/OfflineDrafts'));
const SystemStatus = lazy(() => import('./pages/SystemStatus'));
const IncidentDetail = lazy(() => import('./pages/IncidentDetail'));
const RiskMatrix = lazy(() => import('./pages/RiskMatrix'));

export default function App() {
  const [isAppLoading, setIsAppLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsAppLoading(false);
    }, 450);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <AnimatePresence>
        {isAppLoading && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="fixed inset-0 z-[9999] bg-slate-50 flex flex-col items-center justify-center"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="flex flex-col items-center gap-6"
            >
              <div className="relative w-24 h-24 rounded-3xl shadow-2xl shadow-maroon-500/30">
                <div className="absolute inset-0 rounded-3xl border-2 border-maroon-300/40 animate-ping"></div>
                <motion.img
                  src="/icon.svg"
                  alt=""
                  animate={{ scale: [1, 1.06, 1] }}
                  transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                  className="relative h-24 w-24 rounded-3xl"
                />
              </div>
              <div className="text-center space-y-2">
                <h1 className="text-3xl font-bold text-slate-800 tracking-tight">ระบบบันทึกอุบัติการณ์ความเสี่ยง</h1>
                <p className="text-sm font-medium text-slate-500 tracking-widest uppercase">(Kongrha Lab Incident)</p>
              </div>
              <div className="w-48 h-1.5 bg-slate-200 rounded-full overflow-hidden mt-4">
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 1.5, ease: "easeInOut" }}
                  className="h-full bg-maroon-700 rounded-full"
                ></motion.div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Router>
        <Layout>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/report" element={<IncidentForm />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/charts" element={<ChartDashboard />} />
              <Route path="/risk-matrix" element={<RiskMatrix />} />
              <Route path="/data" element={<DataTable />} />
              <Route path="/audit" element={<AuditLog />} />
              <Route path="/settings/notifications" element={<NotificationSettings />} />
              <Route path="/offline-drafts" element={<OfflineDrafts />} />
              <Route path="/system-status" element={<SystemStatus />} />
              <Route path="/incident/:id" element={<IncidentDetail />} />
              <Route path="/incident/:id/report" element={<IncidentReport />} />
            </Routes>
          </Suspense>
        </Layout>
      </Router>
    </>
  );
}
