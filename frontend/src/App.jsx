import { Navigate, Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { SignInPage, SignUpPage } from './pages/AuthPages'
import { CitizenReportPage } from './pages/CitizenReportPage'
import { CitizenIssuesPage } from './pages/CitizenIssuesPage'
import { WorkerTasksPage } from './pages/WorkerTasksPage'
import { WorkerTaskDetailPage } from './pages/WorkerTaskDetailPage'
import { PortalStubPage } from './pages/PortalStubPage'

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

      {/* Field Worker Dashboard */}
      <Route path="/worker" element={<WorkerTasksPage />} />
      <Route path="/worker/tasks/:id" element={<WorkerTaskDetailPage />} />

      <Route
        path="/admin"
        element={
          <PortalStubPage
            title="Ward Officer Triage Console"
            routePath="/admin"
            requiredRole="officer"
            summary="40:30:30 ranked priority queue, single-marker Leaflet map, severity/category override controls, department & crew assignment, and evidence review."
          />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
