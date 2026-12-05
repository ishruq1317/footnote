// A trail is how a figure was made: which records, which factors, how much was measured.
import type { Factor, Quality, Result } from '@/engine'

export interface TrailPart {
  factorId: string
  version: number
  value: number // kg CO2e per unit
  unit: string
  quantity: number // summed, in the factor's unit
  kg: number
  source: string
  sourceUrl: string | null
  licence: string | null
  year: number
  isSample: boolean
  note: Result['note']
}

export interface Trail {
  activityIds: string[]
  parts: TrailPart[]
  quality: Record<Quality, number> // kg by quality flag
}

export interface TrailRow {
  activity_id: string
  quality: Quality
  result: Result
  kg?: number // allocated share; defaults to the whole result
}

export function buildTrail(rows: TrailRow[], factors: Map<string, Factor>): Trail {
  const parts = new Map<string, TrailPart>()
  const quality: Record<Quality, number> = { measured: 0, calculated: 0, estimated: 0 }
  const ids = new Set<string>()
  for (const r of rows) {
    const kg = r.kg ?? r.result.kg_co2e
    const share = r.result.kg_co2e ? kg / r.result.kg_co2e : 1
    ids.add(r.activity_id)
    quality[r.quality] += kg
    const f = factors.get(r.result.factor_id)
    const key = r.result.factor_id + (r.result.note ?? '')
    const p = parts.get(key) ?? {
      factorId: r.result.factor_id,
      version: r.result.factor_version,
      value: r.result.factor_value,
      unit: r.result.unit,
      quantity: 0,
      kg: 0,
      source: f?.source_name ?? '',
      sourceUrl: f?.source_url ?? null,
      licence: f?.licence ?? null,
      year: f?.year ?? 0,
      isSample: !!f?.is_sample,
      note: r.result.note,
    }
    p.quantity += r.result.quantity * share
    p.kg += kg
    parts.set(key, p)
  }
  return { activityIds: [...ids], parts: [...parts.values()].sort((a, b) => b.kg - a.kg), quality }
}

export const emptyTrail = (): Trail => ({ activityIds: [], parts: [], quality: { measured: 0, calculated: 0, estimated: 0 } })
