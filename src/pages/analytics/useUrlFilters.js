import { useSearchParams } from 'react-router-dom'

/** Filters kept in the URL so a view can be bookmarked or shared. Empty values drop out. */
export function useUrlFilters(defaults) {
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, params.get(k) ?? v]))
  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
  return { filters, update, query }
}
