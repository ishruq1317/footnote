// Charts: one library (Recharts). Every chart has a one-sentence summary and a "view as table"
// switch; units are always shown; scope colours never change; axes start at zero.
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SCOPES, type Scope } from '@/engine'
import { fmtMonth, fmtNumber, fmtTonnes } from '@/lib/format'
import { SCOPE_VAR } from '@/lib/scope'

export interface TableSpec {
  columns: string[]
  rows: (string | number)[][]
}

export function ChartFrame({ title, summary, table, children, className }: { title: string; summary: string; table: TableSpec; children: ReactNode; className?: string }) {
  const { t, i18n } = useTranslation()
  const [asTable, setAsTable] = useState(false)
  const id = useId()
  return (
    <figure className={className} aria-labelledby={`${id}-t`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={`${id}-t`} className="font-serif text-xl">{title}</h3>
          <figcaption className="text-sm text-muted-foreground">{summary}</figcaption>
        </div>
        <Button variant="ghost" size="sm" className="no-print min-h-11 shrink-0 md:min-h-7" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          {asTable ? t('charts.viewChart') : t('charts.viewTable')}
        </Button>
      </div>
      <div className="mt-3">
        {asTable ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {table.columns.map((c, i) => <TableHead key={c} className={i > 0 ? 'text-right' : ''}>{c}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((r, i) => (
                  <TableRow key={i}>
                    {r.map((c, j) => <TableCell key={j} className={j > 0 ? 'text-right tabular-nums' : ''}>{typeof c === 'number' ? fmtNumber(c, i18n.language, 2) : c}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div aria-hidden="true">{children}</div>
        )}
      </div>
    </figure>
  )
}

const axis = { stroke: 'var(--stone)', fontSize: 12, tickLine: false, axisLine: false } as const
const grid = <CartesianGrid vertical={false} stroke="var(--rule)" />

function TooltipBox({ title, lines }: { title: string; lines: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="rounded-md border border-rule bg-popover px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-medium">{title}</p>
      {lines.map((l) => (
        <p key={l.label} className="flex items-center gap-2 tabular-nums">
          {l.color && <span className="size-2 rounded-sm" style={{ background: l.color }} />}
          <span className="text-muted-foreground">{l.label}</span>
          <span className="ml-auto pl-3">{l.value}</span>
        </p>
      ))}
    </div>
  )
}

/** Monthly footprint, stacked by scope. */
export function MonthlyChart({ data }: { data: { month: string; scope: Record<Scope, number> }[] }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const rows = data.map((d) => ({ name: fmtMonth(d.month, lang), s1: d.scope[1] / 1000, s2: d.scope[2] / 1000, s3: d.scope[3] / 1000 }))
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="25%">
        {grid}
        <XAxis dataKey="name" {...axis} />
        <YAxis {...axis} width={48} tickFormatter={(v: number) => fmtNumber(v, lang, 1)} label={{ value: t('units.tCO2e'), angle: -90, position: 'insideLeft', fill: 'var(--stone)', fontSize: 12 }} />
        <Tooltip
          cursor={{ fill: 'var(--secondary)' }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipBox
                title={String(label)}
                lines={SCOPES.map((s) => ({ color: SCOPE_VAR[s], label: t(`scopes.${s}`), value: `${fmtNumber(Number(payload.find((p) => p.dataKey === `s${s}`)?.value ?? 0), lang, 2)} ${t('units.tCO2e')}` }))}
              />
            ) : null
          }
        />
        <Legend iconType="square" wrapperStyle={{ fontSize: 12, color: 'var(--stone)' }} />
        {SCOPES.map((s) => (
          <Bar key={s} dataKey={`s${s}`} name={t(`scopes.${s}`)} stackId="a" fill={SCOPE_VAR[s]} stroke="var(--background)" strokeWidth={2} radius={s === 3 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Horizontal bars, one per item, coloured by scope, with the value written at the end. */
export function RankedBars({ data }: { data: { label: string; kg: number; scope: Scope }[] }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const rows = data.map((d) => ({ ...d, t: d.kg / 1000 }))
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, rows.length * 34 + 30)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }} barCategoryGap={6}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="label" {...axis} width={150} tick={{ fill: 'var(--ink)', fontSize: 12 }} />
        <Tooltip
          cursor={{ fill: 'var(--secondary)' }}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <TooltipBox title={String(payload[0].payload.label)} lines={[{ color: SCOPE_VAR[payload[0].payload.scope as Scope], label: t(`scopes.${payload[0].payload.scope}`), value: `${fmtTonnes(payload[0].payload.kg, lang)} ${t('units.tCO2e')}` }]} />
            ) : null
          }
        />
        <Bar
          dataKey="t"
          radius={[0, 4, 4, 0]}
          isAnimationActive={false}
          shape={(props: unknown) => {
            const p = props as { x: number; y: number; width: number; height: number; payload: { scope: Scope; kg: number } }
            return (
              <g>
                <rect x={p.x} y={p.y} width={Math.max(p.width, 1)} height={p.height} rx={4} fill={SCOPE_VAR[p.payload.scope]} />
                <text x={p.x + Math.max(p.width, 1) + 6} y={p.y + p.height / 2} dominantBaseline="central" fontSize={12} fill="var(--ink)">
                  {fmtTonnes(p.payload.kg, lang)} t
                </text>
              </g>
            )
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Target path (straight line), actual years and the projection with planned actions. */
export function TargetChart({ points }: { points: { year: number; path: number; actual?: number; projected?: number }[] }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const rows = points.map((p) => ({ year: String(p.year), path: p.path / 1000, actual: p.actual === undefined ? undefined : p.actual / 1000, projected: p.projected === undefined ? undefined : p.projected / 1000 }))
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        {grid}
        <XAxis dataKey="year" {...axis} />
        <YAxis {...axis} width={48} domain={[0, 'auto']} tickFormatter={(v: number) => fmtNumber(v, lang, 0)} label={{ value: t('units.tCO2e'), angle: -90, position: 'insideLeft', fill: 'var(--stone)', fontSize: 12 }} />
        <Tooltip
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipBox title={String(label)} lines={payload.filter((p) => p.value !== undefined).map((p) => ({ color: String(p.color), label: String(p.name), value: `${fmtNumber(Number(p.value), lang, 1)} ${t('units.tCO2e')}` }))} />
            ) : null
          }
        />
        <Legend wrapperStyle={{ fontSize: 12, color: 'var(--stone)' }} />
        <Line dataKey="path" name={t('charts.targetPath')} stroke="var(--stone)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
        <Line dataKey="projected" name={t('charts.projected')} stroke="var(--scope-2)" strokeWidth={2} connectNulls dot={{ r: 4 }} isAnimationActive={false} />
        <Scatter dataKey="actual" name={t('charts.actual')} fill="var(--pine)" stroke="var(--background)" strokeWidth={2} isAnimationActive={false} shape="circle" />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
