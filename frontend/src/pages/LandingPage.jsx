import { Footer } from '../components/Footer'
import { HeroSection } from '../components/HeroSection'
import { Navbar } from '../components/Navbar'
import { ProblemCategoriesSection } from '../components/ProblemCategoriesSection'
import { RolePortalsSection } from '../components/RolePortalsSection'
import { TrustArchitectureSection } from '../components/TrustArchitectureSection'
import { WorkflowSection } from '../components/WorkflowSection'

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <Navbar />
      <main id="main-content">
        <HeroSection />
        <ProblemCategoriesSection />
        <WorkflowSection />
        <RolePortalsSection />
        <TrustArchitectureSection />
      </main>
      <Footer />
    </div>
  )
}
