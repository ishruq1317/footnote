// Shared by the entry form, the CSV import and recalculation, so all three validate the same way.
import { z } from 'zod'
import { calculate, CATEGORIES, CATEGORY_KEYS, QUALITY, type Category, type Conversion, type Factor, type Result } from '@/engine'
import { COUNTRIES } from './countries'
import { supabase } from './supabase'

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)), 'date')

export const activitySchema = z
  .object({
    site_id: z.string().uuid(),
    category: z.enum(CATEGORY_KEYS as [Category, ...Category[]]),
    quantity: z.number().finite().min(0).max(1e11),
    unit: z.string(),
    period_start: isoDate,
    period_end: isoDate,
    quality: z.enum(QUALITY),
    region: z.enum(COUNTRIES).nullable(),
    notes: z.string().max(2000).nullable(),
  })
  .refine((a) => (CATEGORIES[a.category].units as readonly string[]).includes(a.unit), { path: ['unit'], message: 'unit' })
  .refine((a) => a.period_end >= a.period_start, { path: ['period_end'], message: 'period' })
  .refine((a) => !('needsRegion' in CATEGORIES[a.category]) || a.region, { path: ['region'], message: 'region' })

export type ActivityDraft = z.infer<typeof activitySchema>

export function resultsFor(a: Pick<ActivityDraft, 'category' | 'quantity' | 'unit' | 'period_start'> & { region: string | null }, siteCountry: string, factors: Factor[], conversions: Conversion[]): Result[] {
  return calculate({ category: a.category, quantity: a.quantity, unit: a.unit, period_start: a.period_start, region: a.region ?? siteCountry }, factors, conversions)
}

/** Saves the record and its results in one transaction. Returns null for a duplicate import. */
export async function saveActivity(
  orgId: string,
  draft: ActivityDraft & { id?: string; evidence_path?: string | null; import_hash?: string | null },
  results: Result[],
): Promise<string | null> {
  const { data, error } = await supabase.rpc('save_activity', {
    p_activity: { ...draft, organisation_id: orgId },
    p_results: results,
  })
  if (error) throw error
  return data as string | null
}

export const EVIDENCE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/csv']
export const EVIDENCE_MAX = 10 * 1024 * 1024

export async function uploadEvidence(orgId: string, file: File): Promise<string> {
  if (!EVIDENCE_TYPES.includes(file.type) || file.size > EVIDENCE_MAX) throw new Error('evidence-type')
  const path = `${orgId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`
  const { error } = await supabase.storage.from('evidence').upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

export async function evidenceUrl(path: string) {
  const { data, error } = await supabase.storage.from('evidence').createSignedUrl(path, 60)
  if (error) throw error
  return data.signedUrl
}
