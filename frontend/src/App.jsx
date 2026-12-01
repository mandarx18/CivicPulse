import { Navigate, Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { SignInPage, SignUpPage } from './pages/AuthPages'
import { PortalStubPage } from './pages/PortalStubPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/sign-in/*" element={<SignInPage />} />
      <Route path="/sign-up/*" element={<SignUpPage />} />

      <Route
        path="/report"
        element={
          <PortalStubPage
            title="Report a Civic Issue"
            routePath="/report"
            requiredRole="citizen"
            summary="Photo picker/preview, GPS acquisition with manual map pin fallback, CLIP category analysis, duplicate candidate dialog (50m + similarity), and atomic submission."
          />
        }
      />
      <Route
        path="/my-issues"
        element={
          <PortalStubPage
            title="My Reported Issues"
            routePath="/my-issues"
            requiredRole="citizen"
            summary="Tracking cards for linked incidents, status timeline events, grouped unique reporter counts, approved resolution evidence, and post-closure feedback."
          />
        }
      />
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
      <Route
        path="/worker"
        element={
          <PortalStubPage
            title="Field Worker Assigned Tasks"
            routePath="/worker"
            requiredRole="worker"
            summary="Task-scoped incident queue, Start Work transition, geo-tagged post-repair photo upload, and advisory Proof-of-Resolution verdict status."
          />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
