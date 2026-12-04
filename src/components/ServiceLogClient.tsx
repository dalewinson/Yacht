'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { fmtDate } from '@/lib/utils'
import { uploadServiceMedia, deleteServiceMedia, serviceMediaUrl, type ServiceAttachment } from '@/lib/service-media'
import type { Database } from '@/types/database'

type Equipment = Database['public']['Tables']['equipment']['Row']
type ServiceLog = Database['public']['Tables']['service_log']['Row'] & { service_log_attachments?: ServiceAttachment[] }
type Task = Database['public']['Tables']['service_tasks']['Row']
type ContactLite = { id: string; name: string; company: string | null }

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

export default function ServiceLogClient({
  entries: initial,
  equipment,
  tasks,
  contacts = [],
  vesselId,
}: {
  entries: ServiceLog[]
  equipment: Equipment[]
  tasks: Task[]
  contacts?: ContactLite[]
  vesselId: string | null
}) {
  const [entries, setEntries] = useState<ServiceLog[]>(initial)
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState<ServiceLog | null>(null)
  const [eqFilter, setEqFilter] = useState('')
  const [newPresetEq, setNewPresetEq] = useState('')
  const searchParams = useSearchParams()

  // Deep-links from the equipment window:
  //   ?eq=<name>       → pre-filter the list to that equipment
  //   ?new=<equipmentId> → open a new service entry pre-scoped to that equipment
  useEffect(() => {
    const eq = searchParams.get('eq')
    if (eq) setEqFilter(eq)
    const nw = searchParams.get('new')
    if (nw) { setNewPresetEq(nw); setShowNew(true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const eqNames = Array.from(new Set(entries.map(e => e.equipment_name))).sort((a, b) => a.localeCompare(b))
  const shown = eqFilter ? entries.filter(e => e.equipment_name === eqFilter) : entries

  const tasksByEq: Record<string, Task[]> = {}
  for (const t of tasks) (tasksByEq[t.equipment_id] ??= []).push(t)

  function onSaved(entry: ServiceLog) {
    setEntries(prev => prev.some(x => x.id === entry.id) ? prev.map(x => x.id === entry.id ? entry : x) : [entry, ...prev])
    setShowNew(false); setEditing(null)
  }

  async function remove(entry: ServiceLog) {
    if (!confirm('Delete this service record?')) return
    const supabase = createClient()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from('service_log').delete().eq('id', entry.id)
    setEntries(prev => prev.filter(e => e.id !== entry.id))
  }

  const fmtCost = (c: number | null) => (c == null ? '—' : `$${c.toLocaleString('en-US')}`)

  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2">
          <select
            value={eqFilter}
            onChange={e => setEqFilter(e.target.value)}
            className="px-[9px] py-[6px] text-[12px] border border-[var(--color-border-secondary)] rounded-[var(--border-radius-md)] bg-[var(--color-background-primary)] text-[var(--color-text-primary)] max-w-[220px]"
          >
            <option value="">All equipment</option>
            {eqNames.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          {eqFilter && (
            <button onClick={() => setEqFilter('')} className="text-[11px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] inline-flex items-center gap-1">
              <i className="ti ti-x text-[12px]" /> Clear
            </button>
          )}
        </div>
        <button
          onClick={() => setShowNew(true)}
          disabled={!vesselId}
          className="inline-flex items-center gap-1.5 px-3 py-[6px] text-[12px] bg-[#185FA5] text-white rounded-[var(--border-radius-md)] hover:bg-[#0C447C] disabled:opacity-50"
        >
          <i className="ti ti-plus text-[13px]" /> Log service
        </button>
      </div>

      <div className="bg-[var(--color-background-primary)] border border-[var(--color-border-tertiary)] rounded-[var(--border-radius-lg)] overflow-x-auto">
        <table className="w-full sm:min-w-[680px] text-[12px] border-collapse table-fixed">
          <thead>
            <tr>
              <th className="text-left font-medium text-[var(--color-text-secondary)] text-[11px] px-4 pb-[7px] pt-3 border-b border-[var(--color-border-tertiary)] w-[22%] sm:w-[13%]">Date</th>
              <th className="hidden sm:table-cell text-left font-medium text-[var(--color-text-secondary)] text-[11px] px-2 pb-[7px] pt-3 border-b border-[var(--color-border-tertiary)] w-[20%]">Equipment</th>
              <th className="text-left font-medium text-[var(--color-text-secondary)] text-[11px] px-2 pb-[7px] pt-3 border-b border-[var(--color-border-tertiary)] w-[58%] sm:w-[34%]">Work performed</th>
              <th className="hidden sm:table-cell text-left font-medium text-[var(--color-text-secondary)] text-[11px] px-2 pb-[7px] pt-3 border-b border-[var(--color-border-tertiary)] w-[13%]">Vendor / Tech</th>
              <th className="hidden sm:table-cell text-left font-medium text-[var(--color-text-secondary)] text-[11px] px-2 pb-[7px] pt-3 border-b border-[var(--color-border-tertiary)] w-[12%]">Cost</th>
              <th className="w-[20%] sm:w-[8%] border-b border-[var(--color-border-tertiary)]"></th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={6} className="text-center text-[var(--color-text-secondary)] py-8">{eqFilter ? `No service records for ${eqFilter}.` : 'No service records yet. Click “Log service” to add the first.'}</td></tr>
            ) : shown.map(e => (
              <tr key={e.id} className="hover:bg-[var(--color-background-secondary)] align-top">
                <td className="px-4 py-2 border-b border-[var(--color-border-tertiary)]">
                  <button onClick={() => setEditing(e)} className="text-[#185FA5] hover:underline">{fmtDate(e.date)}</button>
                </td>
                <td className="hidden sm:table-cell px-2 py-2 border-b border-[var(--color-border-tertiary)] font-medium overflow-hidden text-ellipsis">{e.equipment_name}</td>
                <td className="px-2 py-2 border-b border-[var(--color-border-tertiary)] text-[var(--color-text-primary)]">
                  <span className="sm:hidden block text-[10px] text-[var(--color-text-tertiary)]">{e.equipment_name}</span>
                  {e.work_performed}
                  {e.service_log_attachments && e.service_log_attachments.length > 0 && (
                    <a href={serviceMediaUrl(e.service_log_attachments[0].storage_path)} target="_blank" rel="noopener noreferrer" title={`${e.service_log_attachments.length} attachment${e.service_log_attachments.length > 1 ? 's' : ''}`} className="text-[var(--color-text-tertiary)] hover:text-[#185FA5] ml-1 inline-flex items-center">
                      <i className="ti ti-paperclip text-[12px]" />{e.service_log_attachments.length > 1 && <span className="text-[10px]">{e.service_log_attachments.length}</span>}
                    </a>
                  )}
                  {e.parts_used && <span className="block text-[10px] text-[var(--color-text-tertiary)] mt-0.5">Parts: {e.parts_used}</span>}
                </td>
                <td className="hidden sm:table-cell px-2 py-2 border-b border-[var(--color-border-tertiary)] text-[var(--color-text-secondary)]">{e.vendor || e.tech ? <>{e.vendor && <span className="block text-[var(--color-text-primary)]">{e.vendor}</span>}{e.tech && <span className="block">{e.tech}</span>}</> : '—'}</td>
                <td className="hidden sm:table-cell px-2 py-2 border-b border-[var(--color-border-tertiary)] text-[var(--color-text-secondary)]">{fmtCost(e.cost)}</td>
                <td className="px-2 py-2 border-b border-[var(--color-border-tertiary)] text-right whitespace-nowrap">
                  <button onClick={() => setEditing(e)} className="text-[var(--color-text-tertiary)] hover:text-[#185FA5] mr-2" title="Edit">
                    <i className="ti ti-edit text-[14px]" />
                  </button>
                  <button onClick={() => remove(e)} className="text-[var(--color-text-tertiary)] hover:text-[#A32D2D]" title="Delete">
                    <i className="ti ti-trash text-[14px]" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(showNew || editing) && vesselId && (
        <LogServiceModal
          vesselId={vesselId}
          equipment={equipment}
          tasksByEq={tasksByEq}
          contacts={contacts}
          pastVendors={entries.map(x => x.vendor)}
          entry={editing}
          presetEquipmentId={editing ? '' : newPresetEq}
          onClose={() => { setShowNew(false); setEditing(null); setNewPresetEq('') }}
          onSaved={onSaved}
        />
      )}
    </>
  )
}

function LogServiceModal({
  vesselId, equipment, tasksByEq, contacts, pastVendors, entry, presetEquipmentId, onClose, onSaved,
}: {
  vesselId: string
  equipment: Equipment[]
  tasksByEq: Record<string, Task[]>
  contacts: ContactLite[]
  pastVendors: (string | null)[]
  entry: ServiceLog | null
  presetEquipmentId?: string
  onClose: () => void
  onSaved: (entry: ServiceLog) => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [equipmentId, setEquipmentId] = useState(entry?.equipment_id ?? presetEquipmentId ?? '')
  const [otherName, setOtherName]     = useState(entry && !entry.equipment_id ? entry.equipment_name : '')
  const [date, setDate]               = useState(entry?.date ?? today)
  const [work, setWork]               = useState(entry?.work_performed ?? '')
  const [vendor, setVendor]           = useState(entry?.vendor ?? '')
  const [tech, setTech]               = useState(entry?.tech ?? '')
  const [cost, setCost]               = useState(entry?.cost?.toString() ?? '')
  const [parts, setParts]             = useState(entry?.parts_used ?? '')
  const [notes, setNotes]             = useState(entry?.notes ?? '')
  const [completed, setCompleted]     = useState<Set<string>>(new Set())
  const [currentHours, setCurrentHours] = useState('')
  const [saving, setSaving]           = useState(false)
  const [error, setError]             = useState('')
  // Invoice / file attachments.
  const [files, setFiles]             = useState<File[]>([])
  const [attachments, setAttachments] = useState<ServiceAttachment[]>([])
  // After saving, optionally resolve open tickets for the same equipment.
  const [resolveStep, setResolveStep] = useState<{ saved: ServiceLog; tickets: { id: string; title: string }[]; checked: Set<string>; text: string } | null>(null)

  // Load existing attachments when editing.
  useEffect(() => {
    if (!entry) return
    const supabase = createClient()
    ;(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any).from('service_log_attachments')
        .select('id, storage_path, content_type, filename').eq('service_log_id', entry.id).order('created_at')
      setAttachments((data ?? []) as ServiceAttachment[])
    })()
  }, [entry])

  async function removeAttachment(a: ServiceAttachment) {
    if (!confirm('Remove this attachment?')) return
    await deleteServiceMedia(a)
    setAttachments(prev => prev.filter(x => x.id !== a.id))
  }

  // Vendor suggestions: companies from this boat's contacts, plus vendors used
  // on earlier entries. Tech suggestions narrow to the chosen vendor's people.
  const vendorOptions = (() => {
    const seen = new Map<string, string>()
    for (const v of [...contacts.map(c => c.company), ...pastVendors]) {
      const t = (v ?? '').trim()
      if (t && !seen.has(norm(t))) seen.set(norm(t), t)
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b))
  })()
  const vendorKey = norm(vendor)
  const techOptions = vendorKey && contacts.some(c => norm(c.company) === vendorKey)
    ? contacts.filter(c => norm(c.company) === vendorKey)
    : contacts
  function pickTech(value: string) {
    setTech(value)
    // Picking a known person with no vendor set fills in their company.
    if (!vendor.trim()) {
      const c = contacts.find(x => norm(x.name) === norm(value))
      if (c?.company) setVendor(c.company)
    }
  }

  const selected = equipment.find(e => e.id === equipmentId) ?? null
  // Only scheduled tasks (with an interval) can be "completed"/reset — not
  // inspection-only check items.
  const eqTasks = selected ? (tasksByEq[selected.id] ?? []).filter(t => t.interval_type != null && t.interval_value != null) : []

  function pickEquipment(id: string) {
    setEquipmentId(id)
    const eq = equipment.find(e => e.id === id)
    setCurrentHours(eq?.current_hours?.toString() ?? '')
    setCompleted(new Set())
  }
  function toggleTask(id: string) {
    setCompleted(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault()
    if (!work.trim()) { setError('Describe the work performed.'); return }
    const equipmentName = selected ? selected.name : otherName.trim()
    if (!equipmentName) { setError('Pick equipment or enter a name.'); return }

    setSaving(true); setError('')
    const supabase = createClient()

    const payload = {
      equipment_id: selected?.id ?? null,
      equipment_name: equipmentName,
      date,
      work_performed: work.trim(),
      vendor: vendor.trim() || null,
      tech: tech.trim() || null,
      cost: cost ? Number(cost) : null,
      parts_used: parts.trim() || null,
      notes: notes.trim() || null,
    }

    let saved, e1
    try {
      if (entry) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;({ data: saved, error: e1 } = await (supabase as any).from('service_log').update(payload).eq('id', entry.id).select().single())
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;({ data: saved, error: e1 } = await (supabase as any).from('service_log').insert({ vessel_id: vesselId, ...payload }).select().single())
      }
    } catch {
      setError('Couldn’t save — check your connection and tap Save again. Your entry is still here.')
      setSaving(false); return
    }
    if (e1) { setError(e1.message); setSaving(false); return }

    // Upload any newly-attached invoices/files to the saved entry.
    if (files.length) {
      try { for (const f of files) await uploadServiceMedia((saved as ServiceLog).id, f) } catch { /* best-effort */ }
      setFiles([])
    }

    // Side-effects below are best-effort: the service record is already saved,
    // so a network blip here must not block completion or duplicate the entry.
    try {
      const hrs = currentHours ? parseInt(currentHours) : selected?.current_hours ?? null
      if (selected && currentHours) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('equipment').update({ current_hours: parseInt(currentHours) }).eq('id', selected.id)
      }
      for (const t of eqTasks) {
        if (!completed.has(t.id)) continue
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const patch: any = { last_done_date: date }
        if (t.interval_type === 'hours' && hrs != null) patch.last_done_hours = hrs
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('service_tasks').update(patch).eq('id', t.id)
      }

      // If this equipment has open tickets, offer to resolve them (new entries only).
      if (!entry && selected) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: openT } = await (supabase as any)
          .from('tickets').select('id,title')
          .eq('vessel_id', vesselId).eq('equipment_id', selected.id)
          .in('status', ['open', 'in_progress'])
        const list = (openT ?? []) as { id: string; title: string }[]
        if (list.length) {
          setSaving(false)
          setResolveStep({ saved: saved as ServiceLog, tickets: list, checked: new Set(list.map(t => t.id)), text: work.trim() })
          return
        }
      }
    } catch { /* best-effort side-effects */ }

    onSaved(saved as ServiceLog)
  }

  async function confirmResolve(resolve: boolean) {
    if (!resolveStep) return
    if (resolve) {
      setSaving(true)
      try {
        const supabase = createClient()
        for (const t of resolveStep.tickets) {
          if (!resolveStep.checked.has(t.id)) continue
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (supabase as any).from('tickets').update({ status: 'resolved', resolution: resolveStep.text.trim() || null }).eq('id', t.id)
        }
      } catch { /* service record is saved; resolving tickets is best-effort */ }
    }
    onSaved(resolveStep.saved)
  }

  const cls = "w-full px-[9px] py-[6px] text-[12px] border border-[var(--color-border-secondary)] rounded-[var(--border-radius-md)] bg-[var(--color-background-primary)] text-[var(--color-text-primary)]"
  const field = (label: string, input: React.ReactNode) => (
    <div><label className="block text-[11px] text-[var(--color-text-secondary)] mb-[3px]">{label}</label>{input}</div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 bg-black/40 p-4">
      <div className="bg-[var(--color-background-primary)] border border-[var(--color-border-tertiary)] rounded-[var(--border-radius-lg)] w-full max-w-[520px] max-h-[85vh] overflow-y-auto p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[15px] font-medium text-[var(--color-text-primary)]">{resolveStep ? 'Resolve open tickets?' : entry ? 'Edit service record' : 'Log service'}</h2>
          <button onClick={() => resolveStep ? confirmResolve(false) : onClose()} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] text-xl leading-none">×</button>
        </div>

        {resolveStep ? (
          <div className="space-y-3">
            <p className="text-[12px] text-[var(--color-text-secondary)]">
              {selected?.name} has {resolveStep.tickets.length} open ticket{resolveStep.tickets.length > 1 ? 's' : ''}. Mark any resolved with this service?
            </p>
            <div className="space-y-1.5">
              {resolveStep.tickets.map(t => (
                <label key={t.id} className="flex items-start gap-2 text-[12px] text-[var(--color-text-primary)] cursor-pointer">
                  <input type="checkbox" className="mt-[3px]" checked={resolveStep.checked.has(t.id)}
                    onChange={() => setResolveStep(prev => {
                      if (!prev) return prev
                      const checked = new Set(prev.checked)
                      checked.has(t.id) ? checked.delete(t.id) : checked.add(t.id)
                      return { ...prev, checked }
                    })} />
                  <span>{t.title}</span>
                </label>
              ))}
            </div>
            <div>
              <label className="block text-[11px] text-[var(--color-text-secondary)] mb-[3px]">Resolution (saved on the resolved tickets)</label>
              <textarea value={resolveStep.text} rows={2} onChange={e => setResolveStep(prev => prev ? { ...prev, text: e.target.value } : prev)} className={`${cls} resize-y`} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => confirmResolve(false)} className="px-3 py-[5px] text-[12px] border border-[var(--color-border-secondary)] rounded-[var(--border-radius-md)] hover:bg-[var(--color-background-secondary)]">Skip</button>
              <button type="button" onClick={() => confirmResolve(true)} disabled={saving || resolveStep.checked.size === 0}
                className="inline-flex items-center gap-1 px-3 py-[5px] text-[12px] bg-[#185FA5] text-white rounded-[var(--border-radius-md)] hover:bg-[#0C447C] disabled:opacity-50">
                <i className="ti ti-check text-[13px]" /> {saving ? 'Resolving…' : `Resolve ${resolveStep.checked.size}`}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={save} className="space-y-[10px]">
          <div className="grid grid-cols-2 gap-[10px]">
            {field('Equipment',
              <select value={equipmentId} onChange={e => pickEquipment(e.target.value)} className={cls}>
                <option value="">— Other / general —</option>
                {equipment.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            )}
            {field('Date', <input type="date" value={date} onChange={e => setDate(e.target.value)} className={cls} />)}
          </div>

          {!selected && field('Equipment / area name',
            <input type="text" value={otherName} onChange={e => setOtherName(e.target.value)} placeholder="e.g. Hull, General" className={cls} />
          )}

          {field('Work performed *',
            <textarea value={work} onChange={e => setWork(e.target.value)} rows={2} placeholder="e.g. Changed engine oil & filter" className={`${cls} resize-y`} />
          )}

          <datalist id="svc-vendor-options">{vendorOptions.map(v => <option key={v} value={v} />)}</datalist>
          <datalist id="svc-tech-options">{techOptions.map(c => <option key={c.id} value={c.name}>{c.company ?? ''}</option>)}</datalist>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-[10px]">
            {field('Vendor', <input type="text" list="svc-vendor-options" autoComplete="off" value={vendor} onChange={e => setVendor(e.target.value)} placeholder="Company" className={cls} />)}
            {field('Tech', <input type="text" list="svc-tech-options" autoComplete="off" value={tech} onChange={e => pickTech(e.target.value)} className={cls} />)}
            {field('Cost ($)', <input type="number" min="0" step="0.01" value={cost} onChange={e => setCost(e.target.value)} className={cls} />)}
          </div>

          {field('Parts used', <input type="text" value={parts} onChange={e => setParts(e.target.value)} placeholder="e.g. 2x oil filter, 8qt oil" className={cls} />)}
          {field('Notes', <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className={`${cls} resize-y`} />)}

          {/* Invoice / attachments */}
          <div>
            <label className="block text-[11px] text-[var(--color-text-secondary)] mb-[3px]">Invoice / attachments</label>
            {attachments.length > 0 && (
              <div className="space-y-1 mb-1.5">
                {attachments.map(a => (
                  <div key={a.id} className="flex items-center justify-between text-[11px] bg-[var(--color-background-secondary)] rounded-[var(--border-radius-md)] px-2 py-1">
                    <a href={serviceMediaUrl(a.storage_path)} target="_blank" rel="noopener noreferrer" className="text-[#185FA5] hover:underline truncate inline-flex items-center gap-1 min-w-0">
                      <i className={`ti ${(a.content_type ?? '').includes('pdf') ? 'ti-file-type-pdf' : 'ti-paperclip'} text-[12px] flex-shrink-0`} />
                      <span className="truncate">{a.filename ?? 'attachment'}</span>
                    </a>
                    <button type="button" onClick={() => removeAttachment(a)} className="text-[var(--color-text-tertiary)] hover:text-[#A32D2D] ml-2 flex-shrink-0" title="Remove"><i className="ti ti-x text-[12px]" /></button>
                  </div>
                ))}
              </div>
            )}
            <input type="file" accept="image/*,application/pdf" multiple
              onChange={e => setFiles(Array.from(e.target.files ?? []))}
              className="block w-full text-[11px] text-[var(--color-text-secondary)] file:mr-2 file:px-2 file:py-1 file:text-[11px] file:border file:border-[var(--color-border-secondary)] file:rounded-[var(--border-radius-md)] file:bg-[var(--color-background-secondary)] file:text-[var(--color-text-primary)]" />
            {files.length > 0 && <p className="text-[10px] text-[var(--color-text-tertiary)] mt-1">{files.length} file{files.length > 1 ? 's' : ''} to upload on save.</p>}
          </div>

          {selected && eqTasks.length > 0 && (
            <div className="border border-[var(--color-border-tertiary)] rounded-[var(--border-radius-md)] p-3 bg-[var(--color-background-secondary)] space-y-2">
              <div className="text-[11px] font-medium text-[var(--color-text-primary)]">This service completed:</div>
              <div className="space-y-1">
                {eqTasks.map(t => (
                  <label key={t.id} className="flex items-center gap-2 text-[12px] text-[var(--color-text-primary)] cursor-pointer">
                    <input type="checkbox" checked={completed.has(t.id)} onChange={() => toggleTask(t.id)} />
                    {t.name} <span className="text-[10px] text-[var(--color-text-tertiary)]">(every {t.interval_value} {t.interval_type === 'hours' ? 'hrs' : 'mo'})</span>
                  </label>
                ))}
              </div>
              {[...completed].some(id => eqTasks.find(t => t.id === id)?.interval_type === 'hours') && field('Current hours (resets hours-based tasks)',
                <input type="number" min="0" value={currentHours} onChange={e => setCurrentHours(e.target.value)} placeholder="e.g. 2480" className={cls} />
              )}
              <p className="text-[10px] text-[var(--color-text-tertiary)]">Checking a task resets its countdown to this date{currentHours ? '/hours' : ''}.</p>
            </div>
          )}

          {error && <p className="text-[12px] text-[#A32D2D]">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-3 py-[5px] text-[12px] border border-[var(--color-border-secondary)] rounded-[var(--border-radius-md)] hover:bg-[var(--color-background-secondary)]">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1 px-3 py-[5px] text-[12px] bg-[#185FA5] text-white rounded-[var(--border-radius-md)] hover:bg-[#0C447C] disabled:opacity-50">
              <i className="ti ti-device-floppy text-[13px]" /> {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  )
}
