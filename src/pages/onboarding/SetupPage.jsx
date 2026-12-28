import { useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, Building2, Landmark, MapPin } from 'lucide-react'
import { branchApi, businessApi } from '@/lib/api/departments'
import { authApi } from '@/lib/api/auth'
import { apiError } from '@/lib/api/axios'
import { useAuthStore } from '@/store/authStore'
import { INDIA_STATES } from '@/lib/indiaStates'
import { cn } from '@/lib/utils'
import { Button, Field, Input, Select, ErrorBanner } from '@/components/ui/kit'
import { Spinner } from '@/components/ui/Spinner'
import logoFull from '@/assets/brand/logo-full.png'

/*
 * First run after sign-up: every location the organisation works from, and
 * for each one whether it uses the organisation's own legal details (PAN,
 * PF / ESI codes, salary account) or a separate company's. A separate
 * company can be shared by several branches; its details are edited on the
 * first branch that uses it. Saved through the ordinary branch and business
 * APIs, so all of it can be changed later in Settings → Branches / Businesses.
 */

const ENTITY_FIELDS = ['name', 'legal_name', 'pan', 'tan', 'gstin', 'pf_establishment_code', 'esi_employer_code']
let seq = 0
const nextKey = (p) => `${p}${++seq}`
const blankEntity = (name = '') => ({ key: nextKey('e'), id: null, ...Object.fromEntries(ENTITY_FIELDS.map((f) => [f, ''])), name })
// A new branch starts in the first branch's state (most branches share it); it can be changed.
const newBranch = (state = '') => ({ key: nextKey('n'), id: null, name: '', city: '', state, address_line1: '', entity: 'same' })

function fromServer(branches, businesses) {
  const entities = Object.fromEntries(businesses.map((b) => [`b${b.id}`, {
    key: `b${b.id}`, id: b.id, ...Object.fromEntries(ENTITY_FIELDS.map((f) => [f, b[f] ?? ''])),
  }]))
  const rows = branches.map((b) => ({
    key: `r${b.id}`, id: b.id, name: b.name ?? '', city: b.city ?? '', state: b.state ?? '', address_line1: b.address_line1 ?? '',
    entity: b.business_id ? `b${b.business_id}` : 'same',
  }))
  return { rows: rows.length ? rows : [newBranch()], entities }
}

export default function SetupPage() {
  const company = useAuthStore((s) => s.company)
  const setSession = useAuthStore((s) => s.setSession)
  const navigate = useNavigate()
  const qc = useQueryClient()

  const initial = useQuery({
    queryKey: ['setup-structure'],
    queryFn: async () => {
      const [branches, businesses] = await Promise.all([branchApi.list(), businessApi.list()])
      return fromServer(branches.data.data ?? [], businesses.data.data ?? [])
    },
    staleTime: Infinity,
    gcTime: 0,
  })

  if (initial.isLoading) return <div className="flex min-h-screen items-center justify-center"><Spinner /></div>
  if (initial.isError) {
    return (
      <div className="mx-auto max-w-md p-10">
        <ErrorBanner message="Your branches couldn’t be loaded. Check your connection and reload the page." />
      </div>
    )
  }

  const finish = async () => {
    const { data } = await authApi.me()
    setSession(data.data)
    qc.invalidateQueries()
    navigate('/settings/quick-setup', { replace: true })
  }

  return <SetupForm initial={initial.data} companyName={company?.name ?? 'your organisation'} onDone={finish} />
}

function SetupForm({ initial, companyName, onDone }) {
  const [rows, setRows] = useState(initial.rows)
  const [entities, setEntities] = useState(initial.entities)

  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const setEntity = (key, patch) => setEntities((es) => ({ ...es, [key]: { ...es[key], ...patch } }))
  const addEntityFor = (row) => {
    const entity = blankEntity(row.name)
    setEntities((es) => ({ ...es, [entity.key]: entity }))
    setRow(row.key, { entity: entity.key })
  }
  /** "A separate company": reuse the last one this branch had, or start a new one. */
  const chooseSeparate = (row) => {
    if (row.entity !== 'same') return
    if (row.lastEntity && entities[row.lastEntity]) return setRow(row.key, { entity: row.lastEntity })
    addEntityFor(row)
  }

  // Only companies some branch points at are saved; each is edited on the first branch using it.
  const usedEntities = useMemo(() => Object.values(entities).filter((e) => rows.some((r) => r.entity === e.key)), [entities, rows])
  const editorOf = (entityKey) => rows.find((r) => r.entity === entityKey)?.key
  const missing = rows.some((r) => !r.name.trim()) || usedEntities.some((e) => !e.name.trim())

  const save = useMutation({
    mutationFn: async () => {
      // Created ids are written back as they arrive, so a retry after a failure never duplicates.
      const ids = {}
      for (const e of usedEntities) {
        const payload = Object.fromEntries(ENTITY_FIELDS.map((f) => [f, e[f]?.trim() || null]))
        if (e.id) {
          await businessApi.update(e.id, payload)
          ids[e.key] = e.id
        } else {
          const { data } = await businessApi.create(payload)
          ids[e.key] = data.data.id
          setEntity(e.key, { id: data.data.id })
        }
      }
      for (const r of rows) {
        const payload = {
          name: r.name.trim(), city: r.city.trim() || null, state: r.state || null, address_line1: r.address_line1.trim() || null,
          business_id: r.entity === 'same' ? null : ids[r.entity],
        }
        if (r.id) {
          await branchApi.update(r.id, payload)
        } else {
          const { data } = await branchApi.create(payload)
          setRow(r.key, { id: data.data.id })
        }
      }
    },
    onSuccess: onDone,
  })

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <img src={logoFull} alt="PeopleNex HRMS" className="h-8 w-auto" />
          <Link to="/dashboard" className="text-sm font-medium text-fg-muted hover:text-fg">Skip for now</Link>
        </div>
      </header>

      <form className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_320px]"
        onSubmit={(e) => { e.preventDefault(); if (!missing) save.mutate() }}>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">Where do your people work?</h1>
          <p className="mt-2 max-w-[62ch] text-fg-muted">
            Add each branch, showroom or office. A branch can use {companyName}’s legal details, or those of a separate
            company you run. That company’s PAN, PF and ESI codes then go on the branch’s payslips and returns.
          </p>

          <ol className="mt-8 space-y-4">
            {rows.map((row, i) => (
              <BranchCard key={row.key} index={i} row={row} entities={entities} companyName={companyName}
                editsEntity={row.entity !== 'same' && editorOf(row.entity) === row.key}
                onChange={(patch) => setRow(row.key, patch)}
                onEntityChange={(patch) => setEntity(row.entity, patch)}
                onSame={() => setRow(row.key, { entity: 'same', lastEntity: row.entity !== 'same' ? row.entity : row.lastEntity })}
                onSeparate={() => chooseSeparate(row)}
                onNewEntity={() => addEntityFor(row)}
                onRemove={!row.id && rows.length > 1 ? () => setRows((rs) => rs.filter((r) => r.key !== row.key)) : null} />
            ))}
          </ol>

          <button type="button" onClick={() => setRows((rs) => [...rs, newBranch(rs[0]?.state ?? '')])}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong py-3.5 text-sm font-medium text-fg-muted transition-colors hover:border-primary hover:text-primary">
            <Plus size={16} aria-hidden="true" /> Add another branch
          </button>

          <ErrorBanner error={save.error} message={save.error ? apiError(save.error) : undefined} className="mt-6" />

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={save.isPending} disabled={missing}>Save branches</Button>
            {missing && <p className="text-sm text-fg-subtle">Every branch and company needs a name.</p>}
          </div>
        </div>

        <OrgOutline rows={rows} entities={usedEntities} companyName={companyName} />
      </form>
    </div>
  )
}

function BranchCard({ index, row, entities, companyName, editsEntity, onChange, onEntityChange, onSame, onSeparate, onNewEntity, onRemove }) {
  const separate = row.entity !== 'same'
  const entity = separate ? entities[row.entity] : null
  const choices = Object.values(entities).filter((e) => e.key === row.entity || e.name.trim())
  const id = (f) => `${row.key}-${f}`

  return (
    <li className="rounded-xl border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-fg">{row.name.trim() || (index === 0 ? 'Your first branch' : `Branch ${index + 1}`)}</h2>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${row.name.trim() || 'this branch'}`}
            className="rounded-md p-1.5 text-fg-subtle hover:bg-danger-soft hover:text-danger">
            <Trash2 size={16} />
          </button>
        )}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Branch name" required htmlFor={id('name')}>
          <Input id={id('name')} value={row.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="e.g. Kannur showroom" required />
        </Field>
        <Field label="Address" htmlFor={id('addr')}>
          <Input id={id('addr')} value={row.address_line1} onChange={(e) => onChange({ address_line1: e.target.value })} />
        </Field>
        <Field label="City" htmlFor={id('city')}>
          <Input id={id('city')} value={row.city} onChange={(e) => onChange({ city: e.target.value })} />
        </Field>
        <Field label="State" htmlFor={id('state')} hint="Sets professional tax for this branch.">
          <Select id={id('state')} value={row.state} onChange={(e) => onChange({ state: e.target.value })}>
            <option value="">Choose a state</option>
            {INDIA_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-fg">Legal details</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <ChoiceTile name={id('legal')} checked={!separate} onChange={onSame} icon={Building2}
            title={`Same as ${companyName}`} description="Uses the organisation’s PAN, PF / ESI codes and salary account." />
          <ChoiceTile name={id('legal')} checked={separate} onChange={onSeparate} icon={Landmark}
            title="A separate company" description="Its own PAN, PF / ESI codes and salary account." />
        </div>
      </fieldset>

      {separate && entity && (
        <div className="mt-4 rounded-lg bg-surface-muted p-4">
          {choices.length > 1 && (
            <Field label="Which company?" htmlFor={id('entity')} className="mb-4">
              <Select id={id('entity')} value={row.entity}
                onChange={(e) => (e.target.value === '__new' ? onNewEntity() : onChange({ entity: e.target.value }))}>
                {choices.map((e) => <option key={e.key} value={e.key}>{e.name.trim() || 'New company'}</option>)}
                <option value="__new">Add another company…</option>
              </Select>
            </Field>
          )}
          {editsEntity
            ? <EntityFields entity={entity} prefix={id('e')} onChange={onEntityChange} />
            : <p className="text-sm text-fg-muted">Uses <span className="font-medium text-fg">{entity.name.trim() || 'this company'}</span>’s details, entered on an earlier branch.</p>}
        </div>
      )}
    </li>
  )
}

function EntityFields({ entity, prefix, onChange }) {
  const upper = (f) => (e) => onChange({ [f]: e.target.value.toUpperCase() })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Company name" required htmlFor={`${prefix}-name`}>
        <Input id={`${prefix}-name`} value={entity.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="e.g. Legacy Motors" required />
      </Field>
      <Field label="Registered (legal) name" htmlFor={`${prefix}-legal`}>
        <Input id={`${prefix}-legal`} value={entity.legal_name} onChange={(e) => onChange({ legal_name: e.target.value })} placeholder="e.g. Legacy Motors Pvt Ltd" />
      </Field>
      <Field label="PAN" htmlFor={`${prefix}-pan`}>
        <Input id={`${prefix}-pan`} value={entity.pan} onChange={upper('pan')} placeholder="ABCDE1234F" maxLength={10} className="num" />
      </Field>
      <Field label="TAN" htmlFor={`${prefix}-tan`}>
        <Input id={`${prefix}-tan`} value={entity.tan} onChange={upper('tan')} placeholder="ABCD12345E" maxLength={10} className="num" />
      </Field>
      <Field label="PF establishment code" htmlFor={`${prefix}-pf`}>
        <Input id={`${prefix}-pf`} value={entity.pf_establishment_code} onChange={upper('pf_establishment_code')} placeholder="KRKCH0012345" className="num" />
      </Field>
      <Field label="ESI employer code" htmlFor={`${prefix}-esi`} hint="17 digits">
        <Input id={`${prefix}-esi`} value={entity.esi_employer_code} onChange={(e) => onChange({ esi_employer_code: e.target.value })} inputMode="numeric" className="num" />
      </Field>
      <Field label="GSTIN" htmlFor={`${prefix}-gst`} className="sm:col-span-2" hint="The salary bank account can be added later in Settings → Businesses.">
        <Input id={`${prefix}-gst`} value={entity.gstin} onChange={upper('gstin')} placeholder="32ABCDE1234F1Z5" maxLength={15} className="num" />
      </Field>
    </div>
  )
}

function ChoiceTile({ name, checked, onChange, icon: Icon, title, description }) {
  return (
    <label className={cn('flex cursor-pointer gap-3 rounded-lg border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
      checked ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:border-border-strong')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <Icon size={18} aria-hidden="true" className={cn('mt-0.5 shrink-0', checked ? 'text-primary' : 'text-fg-subtle')} />
      <span>
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="mt-0.5 block text-xs text-fg-muted">{description}</span>
      </span>
    </label>
  )
}

/** The structure being built, live: the organisation, each separate company, and the branches under each. */
function OrgOutline({ rows, entities, companyName }) {
  const own = rows.filter((r) => r.entity === 'same')
  const groups = [
    ...(own.length || !entities.length ? [{ key: 'same', title: companyName, note: 'Organisation’s own details', branches: own }] : []),
    ...entities.map((e) => ({ key: e.key, title: e.name.trim() || 'New company', note: e.pan || 'Separate company', branches: rows.filter((r) => r.entity === e.key) })),
  ]

  return (
    <aside aria-label="Your organisation" className="lg:sticky lg:top-8 lg:self-start">
      <div className="rounded-xl border border-border bg-surface p-5">
        <p className="text-sm font-semibold text-fg">Your organisation</p>
        <p className="mt-0.5 text-xs text-fg-subtle">
          {rows.length} {rows.length === 1 ? 'branch' : 'branches'}, {groups.length} {groups.length === 1 ? 'set' : 'sets'} of legal details
        </p>
        <ul className="mt-4 space-y-4">
          {groups.map((g) => (
            <li key={g.key}>
              <div className="flex items-center gap-2">
                <Landmark size={15} aria-hidden="true" className="shrink-0 text-primary" />
                <span className="truncate text-sm font-medium text-fg">{g.title}</span>
              </div>
              <p className="num ml-[23px] text-xs text-fg-subtle">{g.note}</p>
              <ul className="ml-[7px] mt-1.5 border-l border-border pl-4">
                {g.branches.map((b) => (
                  <li key={b.key} className="flex items-center gap-2 py-1 text-sm text-fg-muted">
                    <MapPin size={13} aria-hidden="true" className="shrink-0 text-fg-subtle" />
                    <span className="truncate">{b.name.trim() || 'Unnamed branch'}{b.city.trim() ? `, ${b.city.trim()}` : ''}</span>
                  </li>
                ))}
                {!g.branches.length && <li className="py-1 text-sm text-fg-subtle">No branches yet</li>}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
