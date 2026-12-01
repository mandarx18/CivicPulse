import { Navigate, Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { SignInPage, SignUpPage } from './pages/AuthPages'
import { CitizenReportPage } from './pages/CitizenReportPage'
import { CitizenIssuesPage } from './pages/CitizenIssuesPage'
import { WorkerTasksPage } from './pages/WorkerTasksPage'
import { WorkerTaskDetailPage } from './pages/WorkerTaskDetailPage'
import { AdminIssuesPage } from './pages/AdminIssuesPage'
import { AdminWorkersPage } from './pages/AdminWorkersPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/sign-in/*" element={<SignInPage />} />
      <Route path="/sign-up/*" element={<SignUpPage />} />

      {/* Two-page Citizen Dashboard */}
      <Route path="/report" element={<CitizenReportPage />} />
      <Route path="/my-issues" element={<CitizenIssuesPage />} />
      <Route path="/issues/:id" element={<CitizenIssuesPage />} />

      {/* Two-page Field Worker Dashboard */}
      <Route path="/worker" element={<WorkerTasksPage />} />
      <Route path="/worker/tasks/:id" element={<WorkerTaskDetailPage />} />

      {/* Two-page Admin / Ward Officer Dashboard */}
      <Route path="/admin" element={<AdminIssuesPage />} />
      <Route path="/admin/workers" element={<AdminWorkersPage />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
