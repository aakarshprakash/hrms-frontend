import { Component } from 'react'
import { AlertCircle } from 'lucide-react'

/** Catches render errors so one broken screen doesn't blank the whole app. */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Render error:', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600"><AlertCircle size={20} /></div>
          <h2 className="text-lg font-semibold text-slate-900">Something went wrong</h2>
          <p className="mt-1 text-sm text-slate-500">This screen hit an unexpected error. Reload to try again.</p>
          <button type="button" onClick={() => window.location.reload()}
            className="mt-4 inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700">Reload</button>
        </div>
      </div>
    )
  }
}
