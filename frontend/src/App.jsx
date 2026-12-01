import { Navigate, Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { SignInPage, SignUpPage } from './pages/AuthPages'
import { CitizenReportPage } from './pages/CitizenReportPage'
import { CitizenIssuesPage } from './pages/CitizenIssuesPage'
import { PortalStubPage } from './pages/PortalStubPage'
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

      <Route
        path="/admin"
        element={
          <RoleRoute role="admin"><PortalStubPage
            title="Ward Officer Triage Console"
            routePath="/admin"
            requiredRole="admin"
            summary="40:30:30 ranked priority queue, single-marker Leaflet map, severity/category override controls, department & crew assignment, and evidence review."
          /></RoleRoute>
        }
      />
      <Route
        path="/worker"
        element={
          <RoleRoute role="worker"><PortalStubPage
            title="Field Worker Assigned Tasks"
            routePath="/worker"
            requiredRole="worker"
            summary="Task-scoped incident queue, Start Work transition, geo-tagged post-repair photo upload, and advisory Proof-of-Resolution verdict status."
          /></RoleRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
