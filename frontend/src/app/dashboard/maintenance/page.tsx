'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Package,
  Plus,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  acceptMaintenanceRequest,
  addMaintenanceMaterial,
  assignMaintenanceRequest,
  completeMaintenanceRequest,
  createMaintenanceRequest,
  fetchMaintenanceOverview,
  MaintenanceOverviewResponse,
  verifyMaintenanceRequest,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

const CATEGORIES = [
  { key: 'AIR_CONDITIONING', label: 'Air Conditioning' },
  { key: 'ELECTRICAL', label: 'Electrical' },
  { key: 'PLUMBING', label: 'Plumbing' },
  { key: 'FURNITURE', label: 'Furniture' },
  { key: 'GENERATOR', label: 'Generator' },
  { key: 'ELEVATOR', label: 'Elevator' },
  { key: 'KITCHEN_EQUIPMENT', label: 'Kitchen Equipment' },
  { key: 'BATHROOM', label: 'Bathroom' },
  { key: 'PAINTING', label: 'Painting' },
  { key: 'STRUCTURAL', label: 'Structural Repairs' },
  { key: 'OTHER', label: 'Other Facilities' },
];

async function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function MaintenanceDashboardPage() {
  const { staffProfile } = useAuth();
  const isCorporate =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';
  const canCreate = [
    'super_admin',
    'branch_manager',
    'maintenance_supervisor',
    'front_desk',
    'housekeeping',
  ].includes(staffProfile?.role || '');
  const canAssign = ['super_admin', 'branch_manager', 'maintenance_supervisor'].includes(
    staffProfile?.role || ''
  );
  const canWork = [
    'super_admin',
    'branch_manager',
    'maintenance_supervisor',
    'maintenance_technician',
    'maintenance',
  ].includes(staffProfile?.role || '');
  const canVerify = ['super_admin', 'branch_manager', 'maintenance_supervisor'].includes(
    staffProfile?.role || ''
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [data, setData] = useState<MaintenanceOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Request Form
  const [roomId, setRoomId] = useState('');
  const [facilityArea, setFacilityArea] = useState('');
  const [category, setCategory] = useState('AIR_CONDITIONING');
  const [priority, setPriority] = useState('MEDIUM');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [createBeforePhotos, setCreateBeforePhotos] = useState<string[]>([]);

  // Active expanded card for Assign / Materials / Complete
  const [activeId, setActiveId] = useState<string | null>(null);
  const [assignTechId, setAssignTechId] = useState('');
  const [matInvId, setMatInvId] = useState('');
  const [matName, setMatName] = useState('');
  const [matQty, setMatQty] = useState('1');
  const [matUnit, setMatUnit] = useState('pcs');
  const [matCost, setMatCost] = useState('0');
  const [workPerformed, setWorkPerformed] = useState('');
  const [laborCost, setLaborCost] = useState('0');
  const [completeBeforePhotos, setCompleteBeforePhotos] = useState<string[]>([]);
  const [completeAfterPhotos, setCompleteAfterPhotos] = useState<string[]>([]);

  useEffect(() => {
    if (!staffProfile) return;
    if (isCorporate) {
      fetchPublicBranches().then(setBranches).catch(() => {});
    } else if (staffProfile.branchId) {
      setBranchId(staffProfile.branchId);
    }
  }, [staffProfile, isCorporate]);

  const effectiveBranchId = isCorporate
    ? branchId === 'ALL'
      ? undefined
      : branchId
    : staffProfile?.branchId ?? undefined;
  const writeBranchId = effectiveBranchId || branches[0]?.id || '';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMaintenanceOverview(effectiveBranchId);
      setData(res);
      if (!assignTechId && res.technicians[0]) setAssignTechId(res.technicians[0].id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not load maintenance requests.' });
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, assignTechId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createMaintenanceRequest({
        branchId: writeBranchId,
        roomId: roomId || null,
        facilityArea: roomId ? undefined : facilityArea.trim() || 'General Facility',
        category,
        priority,
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate || undefined,
        beforePhotos: createBeforePhotos.length > 0 ? createBeforePhotos : undefined,
      });
      setTitle('');
      setDescription('');
      setRoomId('');
      setFacilityArea('');
      setCreateBeforePhotos([]);
      setFeedback({
        type: 'ok',
        text: 'Maintenance request created! If linked to a room, the room is now marked Under Maintenance.',
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not create request.' });
    }
  };

  const handleAssign = async (requestId: string) => {
    if (!assignTechId) return;
    setFeedback(null);
    try {
      await assignMaintenanceRequest(requestId, { assignedToId: assignTechId });
      setFeedback({ type: 'ok', text: 'Technician assigned and notified.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not assign technician.' });
    }
  };

  const handleAccept = async (requestId: string) => {
    setFeedback(null);
    try {
      await acceptMaintenanceRequest(requestId);
      setFeedback({ type: 'ok', text: 'Task accepted — status is now In Progress.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not accept task.' });
    }
  };

  const handleAddMaterial = async (requestId: string) => {
    setFeedback(null);
    try {
      await addMaintenanceMaterial(requestId, {
        inventoryItemId: matInvId || null,
        itemName: matName.trim() || undefined,
        quantity: Number(matQty) || 1,
        unit: matUnit.trim() || 'pcs',
        unitCost: Number(matCost) || 0,
        deductFromStore: Boolean(matInvId),
      });
      setMatName('');
      setMatQty('1');
      setMatCost('0');
      setFeedback({ type: 'ok', text: 'Spare part / material recorded and deducted from store.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record material.' });
    }
  };

  const handleComplete = async (requestId: string) => {
    if (!workPerformed.trim()) {
      setFeedback({ type: 'err', text: 'Please describe the repair work performed first.' });
      return;
    }
    setFeedback(null);
    try {
      await completeMaintenanceRequest(requestId, {
        workPerformed: workPerformed.trim(),
        laborCost: Number(laborCost) || 0,
        beforePhotos: completeBeforePhotos.length > 0 ? completeBeforePhotos : undefined,
        afterPhotos: completeAfterPhotos.length > 0 ? completeAfterPhotos : undefined,
      });
      setWorkPerformed('');
      setLaborCost('0');
      setCompleteBeforePhotos([]);
      setCompleteAfterPhotos([]);
      setActiveId(null);
      setFeedback({ type: 'ok', text: 'Repair marked Completed and sent to supervisor for verification.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not complete task.' });
    }
  };

  const handleVerify = async (requestId: string, approved: boolean) => {
    setFeedback(null);
    try {
      await verifyMaintenanceRequest(requestId, { approved, restoreRoomAvailable: true });
      setFeedback({
        type: 'ok',
        text: approved
          ? 'Repair verified! Linked room has been returned to Available.'
          : 'Repair returned to technician for rework.',
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification failed.' });
    }
  };

  const branchRooms = (data?.rooms ?? []).filter((r) => !writeBranchId || r.branchId === writeBranchId);
  const visibleRequests = (data?.requests ?? []).filter(
    (r) => statusFilter === 'ALL' || r.status === statusFilter
  );

  return (
    <DashboardShell
      title="Maintenance Management"
      subtitle="Room and facility repair requests, technician assignments, spare parts & completion verification"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'maintenance_supervisor',
        'maintenance_technician',
        'maintenance',
        'accounts',
      ]}
    >
      {isCorporate && branches.length > 0 && (
        <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Branch Scope
          </span>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-semibold bg-surface-canvas text-ink-primary"
          >
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.state})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Pending Requests', value: data?.summary.pendingCount ?? 0 },
          { label: 'In Progress', value: (data?.summary.assignedCount ?? 0) + (data?.summary.inProgressCount ?? 0) },
          { label: 'Awaiting Verification', value: data?.summary.completedCount ?? 0 },
          { label: 'Emergency Open', value: data?.summary.emergencyCount ?? 0 },
          { label: 'Total Repair Cost', value: formatNaira(data?.summary.totalRepairCost ?? 0) },
        ].map((k) => (
          <div key={k.label} className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
            <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
              {k.label}
            </div>
            <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5 tabular-nums">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Report New Maintenance Issue */}
      {canCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4"
        >
          <div className="flex items-center gap-3 border-b border-surface-border pb-3">
            <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Report Room or Facility Issue
              </h2>
              <p className="text-[11px] text-ink-muted">
                Selecting a room automatically blocks it from bookings until repair is verified
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Non-Room Facility (Lobby, Hall, etc.)</option>
              {branchRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Room {r.roomNumber} ({r.category.name} — {r.status})
                </option>
              ))}
            </select>
            {!roomId && (
              <input
                type="text"
                value={facilityArea}
                onChange={(e) => setFacilityArea(e.target.value)}
                placeholder="Facility Area (e.g. Conference Hall)"
                className={INPUT_CLASS}
              />
            )}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={INPUT_CLASS}
            >
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="LOW">Low Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="EMERGENCY">Emergency</option>
            </select>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue Summary (e.g. Air conditioner not cooling)"
              className={`sm:col-span-2 ${INPUT_CLASS}`}
            />
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed description of the problem"
              className={`sm:col-span-2 ${INPUT_CLASS}`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-canvas text-xs font-medium text-ink-primary cursor-pointer hover:border-[#1B5A48]">
              <Camera className="w-3.5 h-3.5 text-[#134738]" />
              <span>
                {createBeforePhotos.length > 0
                  ? `${createBeforePhotos.length} Before Photo(s) Attached`
                  : 'Attach Before Photo (Optional)'}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []).slice(0, 3);
                  try {
                    const encoded = await Promise.all(files.map(compressPhoto));
                    setCreateBeforePhotos(encoded);
                  } catch {
                    setFeedback({ type: 'err', text: 'Could not read selected photo.' });
                  }
                }}
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537]"
            >
              <Plus className="w-4 h-4 text-[#E5C98B]" /> Create Maintenance Request
            </button>
          </div>
        </form>
      )}

      {/* Filter & Requests List */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-base font-semibold text-ink-primary">
            Maintenance Requests
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'VERIFIED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                  statusFilter === st
                    ? 'bg-[#0D3127] text-white border-[#0D3127]'
                    : 'bg-surface-canvas text-ink-muted border-surface-border'
                }`}
              >
                {st === 'ALL' ? 'All' : st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading maintenance queue...
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="p-10 text-center text-xs text-ink-muted">
            No maintenance requests found.
          </div>
        ) : (
          <div className="divide-y divide-surface-border">
            {visibleRequests.map((req) => {
              const branchTechs = (data?.technicians ?? []).filter(
                (t) => !t.branchId || t.branchId === req.branchId
              );
              const branchStore = (data?.storeItems ?? []).filter(
                (s) => s.branchId === req.branchId
              );
              const isOpen = activeId === req.id;

              return (
                <div key={req.id} className="p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-ink-primary">
                          {req.requestNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E9F3EF] text-[#134738]">
                          {req.status.replace('_', ' ')}
                        </span>
                        {req.priority === 'EMERGENCY' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">
                            <AlertTriangle className="w-3 h-3" /> EMERGENCY
                          </span>
                        )}
                        <span className="text-xs font-semibold text-ink-primary">
                          {req.room ? `Room ${req.room.roomNumber}` : req.facilityArea || 'Facility'}
                        </span>
                        <span className="text-[11px] text-ink-muted">· {req.branch.name}</span>
                      </div>
                      <div className="text-sm font-semibold text-ink-primary">{req.title}</div>
                      <div className="text-xs text-ink-muted">{req.description}</div>
                      <div className="text-[11px] text-ink-muted flex flex-wrap gap-3">
                        <span>Reported by {req.reportedBy.fullName}</span>
                        {req.assignedTo && <span>Technician: {req.assignedTo.fullName}</span>}
                        <span>Cost: {formatNaira(req.totalCost)}</span>
                        {req.verifiedBy && (
                          <span className="text-[#134738] font-semibold">
                            ✓ Verified by {req.verifiedBy.fullName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {req.status === 'ASSIGNED' && canWork && (
                        <button
                          type="button"
                          onClick={() => handleAccept(req.id)}
                          className="px-3.5 py-2 rounded-xl bg-[#B8924A] text-white text-xs font-semibold"
                        >
                          Accept &amp; Start Repair
                        </button>
                      )}
                      {req.status === 'COMPLETED' && canVerify && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleVerify(req.id, true)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#E5C98B]" /> Verify &amp; Release Room
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerify(req.id, false)}
                            className="px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold"
                          >
                            Return for Rework
                          </button>
                        </>
                      )}
                      {req.status !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => setActiveId(isOpen ? null : req.id)}
                          className="px-3 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-primary hover:border-[#1B5A48]"
                        >
                          {isOpen ? 'Hide Actions' : 'Manage / Update'}
                        </button>
                      )}
                    </div>
                  </div>

                  {req.materialsUsed.length > 0 && (
                    <div className="text-[11px] bg-surface-canvas rounded-xl p-3 border border-surface-border">
                      <span className="font-semibold text-ink-primary">Materials Used: </span>
                      {req.materialsUsed
                        .map((m) => `${m.quantity} ${m.unit} ${m.itemName} (${formatNaira(m.totalCost)})`)
                        .join(', ')}
                    </div>
                  )}

                  {req.workPerformed && (
                    <div className="text-xs text-ink-primary bg-[#E9F3EF]/60 rounded-xl p-3 border border-[#CBE2D9]">
                      <strong>Work Performed:</strong> {req.workPerformed}
                    </div>
                  )}

                  {(req.beforePhotos.length > 0 || req.afterPhotos.length > 0) && (
                    <div className="flex flex-wrap gap-4 pt-1">
                      {req.beforePhotos.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                            Before Photos
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {req.beforePhotos.map((src, idx) => (
                              <img
                                key={`b-${idx}`}
                                src={src}
                                alt="Before repair"
                                className="w-16 h-16 rounded-lg object-cover border border-surface-border"
                              />
                            ))}
                          </div>
                        </div>
                      )}
                      {req.afterPhotos.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                            After Photos
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {req.afterPhotos.map((src, idx) => (
                              <img
                                key={`a-${idx}`}
                                src={src}
                                alt="After repair"
                                className="w-16 h-16 rounded-lg object-cover border border-surface-border"
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {isOpen && (
                    <div className="pt-3 border-t border-surface-border grid grid-cols-1 lg:grid-cols-3 gap-4">
                      {canAssign && ['PENDING', 'ASSIGNED'].includes(req.status) && (
                        <div className="p-4 rounded-xl bg-surface-canvas border border-surface-border space-y-2.5">
                          <div className="text-xs font-bold text-ink-primary flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-[#134738]" /> Assign Technician
                          </div>
                          <select
                            value={assignTechId}
                            onChange={(e) => setAssignTechId(e.target.value)}
                            className={`w-full ${INPUT_CLASS}`}
                          >
                            <option value="">Select technician...</option>
                            {branchTechs.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.fullName}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleAssign(req.id)}
                            className="w-full py-2 rounded-lg bg-[#0D3127] text-white text-xs font-semibold"
                          >
                            Assign Task
                          </button>
                        </div>
                      )}

                      {canWork && ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(req.status) && (
                        <>
                          <div className="p-4 rounded-xl bg-surface-canvas border border-surface-border space-y-2.5">
                            <div className="text-xs font-bold text-ink-primary flex items-center gap-1.5">
                              <Package className="w-3.5 h-3.5 text-[#B8924A]" /> Record Spare Parts / Materials
                            </div>
                            <select
                              value={matInvId}
                              onChange={(e) => {
                                const id = e.target.value;
                                setMatInvId(id);
                                const found = branchStore.find((s) => s.id === id);
                                if (found) {
                                  setMatName(found.name);
                                  setMatUnit(found.unit);
                                  setMatCost(String(found.unitCost));
                                }
                              }}
                              className={`w-full ${INPUT_CLASS}`}
                            >
                              <option value="">-- Custom / External Part --</option>
                              {branchStore.map((s) => (
                                <option key={s.id} value={s.id}>
                                  Store: {s.name} ({s.currentStock} {s.unit})
                                </option>
                              ))}
                            </select>
                            {!matInvId && (
                              <input
                                type="text"
                                value={matName}
                                onChange={(e) => setMatName(e.target.value)}
                                placeholder="Part name"
                                className={`w-full ${INPUT_CLASS}`}
                              />
                            )}
                            <div className="grid grid-cols-3 gap-1.5">
                              <input
                                type="number"
                                step="0.01"
                                min={0.01}
                                value={matQty}
                                onChange={(e) => setMatQty(e.target.value)}
                                placeholder="Qty"
                                className={INPUT_CLASS}
                              />
                              <input
                                type="text"
                                value={matUnit}
                                onChange={(e) => setMatUnit(e.target.value)}
                                placeholder="Unit"
                                className={INPUT_CLASS}
                              />
                              <input
                                type="number"
                                min={0}
                                value={matCost}
                                onChange={(e) => setMatCost(e.target.value)}
                                placeholder="₦/unit"
                                className={INPUT_CLASS}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddMaterial(req.id)}
                              className="w-full py-2 rounded-lg bg-[#B8924A] text-white text-xs font-semibold"
                            >
                              Add Material
                            </button>
                          </div>

                          <div className="p-4 rounded-xl bg-surface-canvas border border-surface-border space-y-2.5">
                            <div className="text-xs font-bold text-ink-primary flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#134738]" /> Submit Completed Repair
                            </div>
                            <textarea
                              rows={2}
                              value={workPerformed}
                              onChange={(e) => setWorkPerformed(e.target.value)}
                              placeholder="Describe repair work done..."
                              className={`w-full ${INPUT_CLASS}`}
                            />
                            <input
                              type="number"
                              min={0}
                              value={laborCost}
                              onChange={(e) => setLaborCost(e.target.value)}
                              placeholder="Labor Cost (₦)"
                              className={`w-full ${INPUT_CLASS}`}
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <label className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-surface-border bg-white text-[11px] font-medium text-ink-primary cursor-pointer hover:border-[#1B5A48]">
                                <Camera className="w-3 h-3 text-[#134738]" />
                                {completeBeforePhotos.length > 0
                                  ? `Before (${completeBeforePhotos.length})`
                                  : 'Before Photo'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  className="hidden"
                                  onChange={async (e) => {
                                    const files = Array.from(e.target.files || []).slice(0, 3);
                                    try {
                                      setCompleteBeforePhotos(await Promise.all(files.map(compressPhoto)));
                                    } catch {
                                      setFeedback({ type: 'err', text: 'Could not read photo.' });
                                    }
                                  }}
                                />
                              </label>
                              <label className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-surface-border bg-white text-[11px] font-medium text-ink-primary cursor-pointer hover:border-[#1B5A48]">
                                <Camera className="w-3 h-3 text-[#B8924A]" />
                                {completeAfterPhotos.length > 0
                                  ? `After (${completeAfterPhotos.length})`
                                  : 'After Photo'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  className="hidden"
                                  onChange={async (e) => {
                                    const files = Array.from(e.target.files || []).slice(0, 3);
                                    try {
                                      setCompleteAfterPhotos(await Promise.all(files.map(compressPhoto)));
                                    } catch {
                                      setFeedback({ type: 'err', text: 'Could not read photo.' });
                                    }
                                  }}
                                />
                              </label>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleComplete(req.id)}
                              className="w-full py-2 rounded-lg bg-[#0D3127] text-white text-xs font-semibold"
                            >
                              Mark Completed
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
