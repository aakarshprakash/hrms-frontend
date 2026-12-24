import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Search, ArrowRight, LifeBuoy } from 'lucide-react'
import { useRole } from '@/hooks/useRole'
import { SECTIONS, reachablePages, settingsNavFor } from '@/lib/navigation'
import { PAGE_GUIDES, COMMON_TASKS } from '@/lib/helpGuide'
import { PageHeader, Card, Input, EmptyState } from '@/components/ui/kit'

/** Every page this user can open, grouped as in the menu, each with what it is for and how to use it. */
export default function HelpPage() {
  const { can, hasFeature } = useRole()
  const [query, setQuery] = useState('')

  const groups = useMemo(() => {
    const ctx = { can, hasFeature }
    const byGroup = new Map()
    for (const p of reachablePages(SECTIONS, ctx)) {
      byGroup.set(p.group, [...(byGroup.get(p.group) ?? []), p])
    }
    for (const s of settingsNavFor(ctx)) {
      byGroup.set(`Settings · ${s.label}`, s.items.map((i) => ({ to: i.to, label: i.label, icon: i.icon })))
    }
    return [...byGroup].map(([label, pages]) => ({ label, pages }))
  }, [can, hasFeature])

  const reachable = useMemo(() => new Set(groups.flatMap((g) => g.pages.map((p) => p.to))), [groups])
  const tasks = COMMON_TASKS.filter((t) => t.needs.every((n) => reachable.has(n)))

  const q = query.trim().toLowerCase()
  const matches = (p) => !q || `${p.label} ${PAGE_GUIDES[p.to]?.summary ?? ''}`.toLowerCase().includes(q)
  const shown = groups.map((g) => ({ ...g, pages: g.pages.filter(matches) })).filter((g) => g.pages.length)

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Help" icon={BookOpen} subtitle="What each part of PeopleNex does and how to use it. Only the pages you can open are listed." />

      <div className="relative mb-6">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search help, e.g. payslip, late, branch"
          aria-label="Search help" className="pl-9" />
      </div>

      {!q && tasks.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Common tasks</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tasks.map((t) => (
              <Link key={t.title} to={t.to}
                className="group rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:outline-2 focus-visible:outline-primary">
                <p className="flex items-center justify-between gap-2 font-medium text-slate-900">
                  {t.title}
                  <ArrowRight size={15} className="shrink-0 text-slate-400 group-hover:text-primary" />
                </p>
                <p className="mt-1 text-sm text-slate-600">{t.text}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {shown.length === 0 && <EmptyState icon={Search} title="Nothing matches" description="Try another word, or ask support below." />}

      <div className="space-y-6">
        {shown.map((g) => (
          <section key={g.label}>
            <h2 className="mb-3 text-base font-semibold text-slate-900">{g.label}</h2>
            <Card padded={false}>
              <ul className="divide-y divide-slate-100">
                {g.pages.map((p) => <HelpRow key={p.to + p.label} page={p} />)}
              </ul>
            </Card>
          </section>
        ))}
      </div>

      <Card className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <LifeBuoy size={20} className="shrink-0 text-primary" />
          <div>
            <p className="font-medium text-slate-900">Still stuck?</p>
            <p className="text-sm text-slate-600">Write to us and we’ll help you set it up.</p>
          </div>
        </div>
        <a href="mailto:support@peoplenex.online" className="text-sm font-medium text-primary hover:underline">support@peoplenex.online</a>
      </Card>
    </div>
  )
}

function HelpRow({ page }) {
  const guide = PAGE_GUIDES[page.to]
  const Icon = page.icon
  return (
    <li className="flex gap-4 p-4 sm:p-5">
      {Icon && <Icon size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-medium text-slate-900">{page.label}</p>
          <Link to={page.to} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Open <ArrowRight size={14} />
          </Link>
        </div>
        {guide?.summary && <p className="mt-1 text-sm text-slate-600">{guide.summary}</p>}
        {guide?.steps?.length > 0 && (
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600 marker:text-slate-400">
            {guide.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        )}
      </div>
    </li>
  )
}
