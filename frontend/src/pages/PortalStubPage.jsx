import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Loader2, Play, RefreshCw } from 'lucide-react'
import { Navbar } from '../components/Navbar'
import { useCivicAuth } from '../auth/authContext'
import { apiRequest } from '../api/client'

export function PortalStubPage({ title, routePath, requiredRole, summary }) {
  const { role, displayName, getToken } = useCivicAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (requiredRole === 'admin') {
        const [issues, users, workers] = await Promise.all([
          apiRequest('/admin/issues', { getToken }),
          apiRequest('/admin/users', { getToken }),
          apiRequest('/admin/workers', { getToken }),
        ])
        setData({ issues, users: users.users || [], workers })
      } else {
        setData({ tasks: await apiRequest('/worker/tasks', { getToken }) })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [getToken, requiredRole])

  useEffect(() => {
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const setRole = async (clerkUserId, nextRole) => {
    await apiRequest(`/admin/users/${clerkUserId}/role`, { method: 'PATCH', body: { role: nextRole }, getToken })
    await load()
  }

  const startTask = async (taskId) => {
    await apiRequest(`/worker/tasks/${taskId}/start`, { method: 'POST', getToken })
    await load()
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-civic-blue">
            Route {routePath} · Role: {requiredRole}
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-navy-900">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{summary}</p>

          <div className="mt-6 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            <span>Signed in as <strong>{displayName}</strong> · <code>{role}</code></span>
            <button type="button" onClick={load} className="inline-flex items-center gap-1 font-bold"><RefreshCw className="h-4 w-4" />Refresh</button>
          </div>

          {loading && <p className="mt-6 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Loading live data…</p>}
          {error && <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-900">{error}</p>}

          {!loading && !error && requiredRole === 'admin' && data && (
            <div className="mt-6 space-y-6">
              <section><h2 className="font-bold">Clerk users and roles</h2><div className="mt-2 space-y-2">{data.users.map((user) => (
                <div key={user.clerkUserId} className="flex items-center justify-between rounded-lg border p-3 text-sm"><span>{user.name || user.email || user.clerkUserId}</span><select value={user.role || ''} onChange={(e) => setRole(user.clerkUserId, e.target.value)} className="rounded border p-2"><option value="" disabled>Assign role</option><option value="citizen">Citizen</option><option value="worker">Worker</option><option value="admin">Admin</option></select></div>
              ))}</div></section>
              <section><h2 className="font-bold">Ranked issue queue ({data.issues.length})</h2><div className="mt-2 space-y-2">{data.issues.map((issue) => <div key={issue.id} className="rounded-lg border p-3 text-sm"><strong>{issue.category}</strong> · severity {issue.severity}/5 · score {issue.priority_score} · {issue.status}</div>)}</div></section>
            </div>
          )}

          {!loading && !error && requiredRole === 'worker' && data && (
            <section className="mt-6"><h2 className="font-bold">Assigned tasks ({data.tasks.length})</h2><div className="mt-2 space-y-2">{data.tasks.map((task) => <div key={task.id} className="flex items-center justify-between rounded-lg border p-3 text-sm"><span><strong>{task.issue?.category}</strong> · {task.status}</span>{task.status === 'assigned' && <button type="button" onClick={() => startTask(task.id)} className="inline-flex items-center gap-1 rounded bg-navy-900 px-3 py-2 text-white"><Play className="h-4 w-4" />Start</button>}</div>)}</div></section>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Landing Page
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
