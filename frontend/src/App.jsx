import { Navigate, Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { SignInPage, SignUpPage } from './pages/AuthPages'
import { CitizenReportPage } from './pages/CitizenReportPage'
import { CitizenIssuesPage } from './pages/CitizenIssuesPage'
import { WorkerTasksPage } from './pages/WorkerTasksPage'
import { WorkerTaskDetailPage } from './pages/WorkerTaskDetailPage'
import { AdminIssuesPage } from './pages/AdminIssuesPage'
import { AdminWardInfoPage } from './pages/AdminWardInfoPage'
import { AdminWorkersPage } from './pages/AdminWorkersPage'
import { useCivicAuth } from './auth/authContext'

function RoleRoute({ role, children }) {
  const auth = useCivicAuth()
  if (!auth.isLoaded) return null
  if (!auth.isSignedIn) return <Navigate to="/sign-in" replace />
  if (auth.role !== role) return <Navigate to={auth.homePath || '/'} replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/sign-in/*" element={<SignInPage />} />
      <Route path="/sign-up/*" element={<SignUpPage />} />

      {/* Two-page Citizen Dashboard */}
      <Route path="/report" element={<RoleRoute role="citizen"><CitizenReportPage /></RoleRoute>} />
      <Route path="/my-issues" element={<RoleRoute role="citizen"><CitizenIssuesPage /></RoleRoute>} />
      <Route path="/issues/:id" element={<RoleRoute role="citizen"><CitizenIssuesPage /></RoleRoute>} />
      {/* Two-page Field Worker Dashboard */}
      <Route path="/worker" element={<RoleRoute role="worker"><WorkerTasksPage /></RoleRoute>} />
      <Route path="/worker/tasks/:id" element={<RoleRoute role="worker"><WorkerTaskDetailPage /></RoleRoute>} />

      {/* Admin / Ward Officer Dashboard */}
      <Route path="/admin" element={<RoleRoute role="admin"><AdminIssuesPage /></RoleRoute>} />
      <Route path="/admin/workers" element={<RoleRoute role="admin"><AdminWorkersPage /></RoleRoute>} />
      <Route path="/admin/ward-info" element={<RoleRoute role="admin"><AdminWardInfoPage /></RoleRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
