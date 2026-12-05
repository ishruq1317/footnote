import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Conversion, Row } from '@/engine'
import { useAuth } from './auth'
import { getPrefs, setPrefs } from './prefs'
import { supabase } from './supabase'
import type { Action, Activity, Organisation, Role, Site, StoredFactor, StoredResult, Target } from './types'

const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 }

interface OrgState {
  memberships: { org: Organisation; role: Role }[]
  org: Organisation | null
  role: Role | null
  sites: Site[]
  activities: Activity[]
  results: StoredResult[]
  factors: StoredFactor[]
  conversions: Conversion[]
  target: Target | null
  actions: Action[]
  rows: Row[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  selectOrg: (id: string) => void
  can: (min: Role) => boolean
}

const empty = {
  sites: [] as Site[],
  activities: [] as Activity[],
  results: [] as StoredResult[],
  factors: [] as StoredFactor[],
  conversions: [] as Conversion[],
  target: null as Target | null,
  actions: [] as Action[],
}

const OrgContext = createContext<OrgState | null>(null)

// shortcut: loads all of a company's data into the browser; add server-side paging past ~20k records.
async function selectAll<T>(table: string, orgId: string | null): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from(table).select('*').range(from, from + 999)
    if (orgId) q = q.eq('organisation_id', orgId)
    const { data, error } = await q
    if (error) throw error
    out.push(...(data as T[]))
    if (data.length < 1000) return out
  }
}

export function OrgProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [memberships, setMemberships] = useState<OrgState['memberships']>([])
  const [orgId, setOrgId] = useState<string | null>(null)
  const wanted = useRef<string | null>(null)
  const [data, setData] = useState(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!user) return
    setError(null)
    try {
      const { data: ms, error: e } = await supabase.from('memberships').select('role, organisations(*)').eq('user_id', user.id)
      if (e) throw e
      const list = (ms as unknown as { role: Role; organisations: Organisation }[])
        .filter((m) => m.organisations)
        .map((m) => ({ org: m.organisations, role: m.role }))
      setMemberships(list)
      const preferred = wanted.current ?? getPrefs().orgId
      const current = list.find((m) => m.org.id === preferred) ?? list[0]
      if (!current) {
        setOrgId(null)
        setData(empty)
        return
      }
      setOrgId(current.org.id)
      const id = current.org.id
      const [sites, activities, results, factors, conversions, targets, actions] = await Promise.all([
        selectAll<Site>('sites', id),
        selectAll<Activity>('activity_records', id),
        selectAll<StoredResult>('results', id),
        selectAll<StoredFactor>('emission_factors', null),
        selectAll<Conversion>('unit_conversions', null),
        selectAll<Target>('targets', id),
        selectAll<Action>('actions', id),
      ])
      const num = <T extends object>(rows: T[], keys: (keyof T)[]) =>
        rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, r[k] === null ? null : Number(r[k])])) }))
      setData({
        sites,
        activities: num(activities, ['quantity']),
        results: num(results, ['kg_co2e', 'quantity', 'factor_value']),
        factors: num(factors, ['kg_co2e_per_unit']),
        conversions: num(conversions, ['multiplier']),
        target: num(targets, ['reduction_pct'])[0] ?? null,
        actions: num(actions, ['expected_saving_kg', 'cost']),
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void reload()
  }, [reload])

  const value = useMemo<OrgState>(() => {
    const current = memberships.find((m) => m.org.id === orgId) ?? null
    const byId = new Map(data.activities.map((a) => [a.id, a]))
    const rows: Row[] = data.results.flatMap((r) => {
      const a = byId.get(r.activity_id)
      return a ? [{ activity_id: a.id, site_id: a.site_id, category: a.category, quality: a.quality, period_start: a.period_start, period_end: a.period_end, result: r }] : []
    })
    return {
      memberships,
      org: current?.org ?? null,
      role: current?.role ?? null,
      ...data,
      rows,
      loading,
      error,
      reload,
      selectOrg: (id) => {
        setPrefs({ orgId: id })
        wanted.current = id
        void reload()
      },
      can: (min) => !!current && RANK[current.role] >= RANK[min],
    }
  }, [memberships, orgId, data, loading, error, reload])

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>
}

export function useOrg() {
  const ctx = useContext(OrgContext)
  if (!ctx) throw new Error('useOrg outside OrgProvider')
  return ctx
}
