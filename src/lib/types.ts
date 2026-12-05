import type { Category, Factor, Quality, Result } from '@/engine'

export type Role = 'viewer' | 'editor' | 'owner'

export interface Organisation {
  id: string
  name: string
  country: string
  employees: number | null
  revenue: number | null
  currency: string
  reporting_year: number
  base_year: number | null
  is_demo: boolean
  created_at: string
}

export interface Site {
  id: string
  organisation_id: string
  name: string
  country: string
}

export interface Activity {
  id: string
  organisation_id: string
  site_id: string
  category: Category
  quantity: number
  unit: string
  period_start: string
  period_end: string
  quality: Quality
  region: string | null
  evidence_path: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface StoredResult extends Result {
  id: string
  organisation_id: string
  activity_id: string
  stale: boolean
  calculated_at: string
}

export interface Target {
  id: string
  organisation_id: string
  base_year: number
  target_year: number
  reduction_pct: number
  scopes: '1+2' | '1+2+3'
}

export interface Action {
  id: string
  organisation_id: string
  title: string
  expected_saving_kg: number
  cost: number | null
  owner_name: string | null
  due_date: string | null
  status: 'planned' | 'in_progress' | 'done'
}

export interface StoredFactor extends Factor {
  source_ref: string | null
  retrieved_on: string | null
  notes: string | null
  created_at: string
}

export interface AuditEntry {
  id: number
  table_name: string
  record_id: string
  action: 'insert' | 'update' | 'delete'
  actor: string | null
  at: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}
