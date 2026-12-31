'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Branch, ROLE_LABELS, StaffProfile, StaffRole, isLegacyHeroImage, isStockPlaceholderImage } from '@travelview/shared';
import { BedDouble, Building2, Check, Copy, ImagePlus, Loader2, Plus, Trash2, Upload, UserCheck, UserPlus, UserX, Wrench } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import {
  createOpsCategory,
  createOpsRoom,
  deleteOpsCategory,
  deleteOpsRoom,
  fetchOpsCategories,
  fetchPublicBranches,
  fetchStaffList,
  inviteStaff,
  OpsCategoryWithRooms,
  toggleRoomMaintenance,
  updateBranch,
  updateOpsCategory,
  updateStaffStatus,
} from '@/lib/api';
import { formatNaira } from '@/lib/utils';

const BRANCH_INVITABLE_ROLES: StaffRole[] = [
  'front_desk',
  'housekeeping',
  'accounts',
  'kitchen',
  'kitchen_manager',
  'waiter',
  'procurement',
  'store_manager',
  'food_and_beverage',
  'maintenance_supervisor',
  'maintenance_technician',
  'maintenance',
  'utilities_manager',
];

const INPUT_CLASS =
  'px-3 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition';

async function compressImageToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function BranchManagerContent() {
  const searchParams = useSearchParams();
  const { staffProfile } = useAuth();
  const { refreshSettings } = useSiteSettings();
  const isSuperAdmin = staffProfile?.role === 'super_admin';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [categories, setCategories] = useState<OpsCategoryWithRooms[]>([]);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Category Form
  const [catName, setCatName] = useState('');
  const [catRate, setCatRate] = useState('');
  const [catMaxGuests, setCatMaxGuests] = useState('2');

  // Room Form
  const [roomCategoryId, setRoomCategoryId] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [roomFloor, setRoomFloor] = useState('Floor 1');

  // Invite Form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('front_desk');
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    if (!staffProfile) return;
    fetchPublicBranches().then((list) => {
      setBranches(list);
      if (isSuperAdmin) {
        const queryBranch = searchParams.get('branchId');
        setSelectedBranchId(queryBranch || list[0]?.id || '');
      } else if (staffProfile.branchId) {
        setSelectedBranchId(staffProfile.branchId);
      }
    });
  }, [staffProfile, isSuperAdmin, searchParams]);

  // Branch hero photo state
  const activeBranch = branches.find((b) => b.id === selectedBranchId) || null;
  const [branchHeroDraft, setBranchHeroDraft] = useState('');
  const [savingBranchHero, setSavingBranchHero] = useState(false);

  useEffect(() => {
    if (activeBranch) {
      const hero = activeBranch.heroImage?.trim() || '';
      setBranchHeroDraft(isLegacyHeroImage(hero) ? '' : hero);
    }
  }, [activeBranch]);

  const handleUploadBranchHero = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const encoded = await compressImageToDataUri(file);
      setBranchHeroDraft(encoded);
      setFeedback({ type: 'ok', text: 'Branch photo ready. Click Save Branch Photo to publish.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveBranchHero = async () => {
    if (!selectedBranchId || !branchHeroDraft.trim()) return;
    setSavingBranchHero(true);
    setFeedback(null);
    try {
      const updated = await updateBranch(selectedBranchId, { heroImage: branchHeroDraft.trim() });
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setFeedback({ type: 'ok', text: `Updated cover photo for ${updated.name} on the homepage!` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save branch photo.' });
    } finally {
      setSavingBranchHero(false);
    }
  };

  // Photo manager state
  const [photoCatId, setPhotoCatId] = useState<string | null>(null);
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [savingPhotos, setSavingPhotos] = useState(false);

  // Inline category editor state (replaces window.prompt)
  const [editCatId, setEditCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatRate, setEditCatRate] = useState('');
  const [editCatGuests, setEditCatGuests] = useState('2');
  const [savingCat, setSavingCat] = useState(false);

  // Maintenance modal state (replaces window.prompt)
  const [maintRoom, setMaintRoom] = useState<OpsCategoryWithRooms['rooms'][number] | null>(null);
  const [maintReason, setMaintReason] = useState('AC / Plumbing service');
  const [savingMaint, setSavingMaint] = useState(false);

  // Super Admin delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'room'; id: string; label: string; categoryName: string }
    | { kind: 'category'; id: string; label: string; roomCount: number; isActive: boolean }
    | null
  >(null);
  const [deletingTarget, setDeletingTarget] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadBranchWorkspace = useCallback(async () => {
    if (!selectedBranchId) return;
    try {
      const [catData, staffData] = await Promise.all([
        fetchOpsCategories(selectedBranchId),
        fetchStaffList(selectedBranchId),
      ]);
      setCategories(catData);
      setStaff(staffData);
      if (!roomCategoryId && catData.length > 0) setRoomCategoryId(catData[0].id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load branch data.' });
    }
  }, [selectedBranchId, roomCategoryId]);

  useEffect(() => {
    loadBranchWorkspace();
  }, [loadBranchWorkspace]);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId) return;
    setFeedback(null);
    try {
      const slug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      await createOpsCategory({
        branchId: selectedBranchId,
        name: catName,
        slug,
        basePricePerNight: Number(catRate),
        maxGuests: Number(catMaxGuests),
        amenities: ['Air Conditioning', 'High-Speed Wi-Fi', '24/7 Power'],
        images: [],
        isActive: true,
      });
      setCatName('');
      setCatRate('');
      setFeedback({ type: 'ok', text: `Room type "${catName}" has been added.` });
      await loadBranchWorkspace();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add room type.' });
    }
  };

  const openPhotoManager = (cat: OpsCategoryWithRooms) => {
    if (photoCatId === cat.id) {
      setPhotoCatId(null);
      return;
    }
    setPhotoCatId(cat.id);
    setDraftImages(cat.images ?? []);
    setNewImageUrl('');
  };

  const handleUploadCategoryFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const encoded = await Promise.all(files.map((f) => compressImageToDataUri(f)));
      // Automatically replace seeded stock/Unsplash placeholders once real photos are uploaded
      setDraftImages((prev) => [
        ...prev.filter((u) => !isStockPlaceholderImage(u)),
        ...encoded,
      ]);
      setFeedback({ type: 'ok', text: `Added ${encoded.length} photo(s). Click Save Photos to update the website.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
    }
  };

  const handleAddImageUrl = () => {
    const url = newImageUrl.trim();
    if (!url) return;
    setDraftImages((prev) => [
      ...(isStockPlaceholderImage(url) ? prev : prev.filter((u) => !isStockPlaceholderImage(u))),
      url,
    ]);
    setNewImageUrl('');
  };

  const handleSavePhotos = async (cat: OpsCategoryWithRooms) => {
    setSavingPhotos(true);
    setFeedback(null);
    try {
      const realOnly = draftImages.filter((u) => !isStockPlaceholderImage(u));
      const imagesToSave = realOnly.length > 0 ? realOnly : draftImages;
      await updateOpsCategory(cat.id, {
        branchId: selectedBranchId,
        images: imagesToSave,
      });
      setFeedback({ type: 'ok', text: `Saved ${imagesToSave.length} photo(s) for ${cat.name} across all pages.` });
      setPhotoCatId(null);
      await Promise.all([loadBranchWorkspace(), refreshSettings()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save photos.' });
    } finally {
      setSavingPhotos(false);
    }
  };

  const openCategoryEditor = (cat: OpsCategoryWithRooms) => {
    if (editCatId === cat.id) {
      setEditCatId(null);
      return;
    }
    setEditCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatRate(String(cat.basePricePerNight));
    setEditCatGuests(String(cat.maxGuests));
  };

  const handleSaveCategoryDetails = async (cat: OpsCategoryWithRooms) => {
    const rate = Number(editCatRate);
    const maxGuests = Number(editCatGuests);
    if (!editCatName.trim() || Number.isNaN(rate) || rate <= 0) {
      setFeedback({ type: 'err', text: 'Enter a valid room name and nightly rate.' });
      return;
    }
    setSavingCat(true);
    setFeedback(null);
    try {
      await updateOpsCategory(cat.id, {
        branchId: selectedBranchId,
        name: editCatName.trim(),
        basePricePerNight: rate,
        maxGuests: Number.isNaN(maxGuests) || maxGuests < 1 ? cat.maxGuests : maxGuests,
      });
      setFeedback({ type: 'ok', text: `Updated ${editCatName.trim()} (${formatNaira(rate)}/night).` });
      setEditCatId(null);
      await Promise.all([loadBranchWorkspace(), refreshSettings()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSavingCat(false);
    }
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId || !roomCategoryId) return;
    setFeedback(null);
    try {
      await createOpsRoom({
        branchId: selectedBranchId,
        categoryId: roomCategoryId,
        roomNumber,
        floor: roomFloor,
        status: 'AVAILABLE',
      });
      setRoomNumber('');
      setFeedback({ type: 'ok', text: `Room ${roomNumber} has been added.` });
      await loadBranchWorkspace();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add room.' });
    }
  };

  const handleToggleMaintenance = async (
    room: OpsCategoryWithRooms['rooms'][number]
  ) => {
    const turningOn = room.status !== 'MAINTENANCE';
    if (turningOn) {
      setMaintRoom(room);
      setMaintReason('AC / Plumbing service');
      return;
    }
    try {
      await toggleRoomMaintenance(room.id, {
        branchId: selectedBranchId,
        maintenance: false,
      });
      setFeedback({
        type: 'ok',
        text: `Room ${room.roomNumber} is now open and ready for guests.`,
      });
      await loadBranchWorkspace();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Toggle failed.' });
    }
  };

  const handleConfirmMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintRoom) return;
    setSavingMaint(true);
    try {
      await toggleRoomMaintenance(maintRoom.id, {
        branchId: selectedBranchId,
        maintenance: true,
        maintenanceReason: maintReason.trim() || 'Maintenance',
      });
      setFeedback({
        type: 'ok',
        text: `Room ${maintRoom.roomNumber} is now under repair and hidden from online bookings.`,
      });
      setMaintRoom(null);
      await loadBranchWorkspace();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Toggle failed.' });
    } finally {
      setSavingMaint(false);
    }
  };

  const handleToggleCategoryActive = async (cat: { id: string; name: string; isActive: boolean }) => {
    if (!isSuperAdmin) return;
    setDeletingTarget(true);
    setDeleteError(null);
    setFeedback(null);
    const nextActive = !cat.isActive;
    try {
      await updateOpsCategory(cat.id, {
        branchId: selectedBranchId,
        isActive: nextActive,
      });
      setDeleteTarget(null);
      setFeedback({
        type: 'ok',
        text: nextActive
          ? `"${cat.name}" is now visible on the website and app.`
          : `"${cat.name}" has been hidden from the website and app (past bookings preserved).`,
      });
      await Promise.all([loadBranchWorkspace(), refreshSettings()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update room type visibility.';
      setDeleteError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setDeletingTarget(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isSuperAdmin) return;
    setDeletingTarget(true);
    setDeleteError(null);
    setFeedback(null);
    try {
      if (deleteTarget.kind === 'room') {
        await deleteOpsRoom(deleteTarget.id);
        setFeedback({ type: 'ok', text: `Deleted ${deleteTarget.label}.` });
      } else {
        await deleteOpsCategory(deleteTarget.id);
        setFeedback({ type: 'ok', text: `Deleted room type "${deleteTarget.label}" from the website and app.` });
        if (roomCategoryId === deleteTarget.id) setRoomCategoryId('');
      }
      setDeleteTarget(null);
      await Promise.all([loadBranchWorkspace(), refreshSettings()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      setDeleteError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setDeletingTarget(false);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLastInviteUrl(null);
    setCopiedInvite(false);
    try {
      const res = await inviteStaff({
        email: inviteEmail,
        fullName: inviteName,
        role: inviteRole,
        branchId: selectedBranchId,
      });
      setInviteEmail('');
      setInviteName('');
      if (res.inviteUrl) {
        setLastInviteUrl(res.inviteUrl);
      }
      setFeedback({
        type: 'ok',
        text: res.invitationSent
          ? `Activation email sent to ${res.staffProfile.email}. You can also copy the link below.`
          : `Account created for ${res.staffProfile.email}, but email delivery did not send (check RESEND_API_KEY / verified sender in Coolify). Copy and share the activation link below.`,
      });
      await loadBranchWorkspace();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Invite failed.' });
    }
  };

  const allRooms = categories.flatMap((c) => c.rooms);

  return (
    <DashboardShell
      title="Branch Operations"
      subtitle="Manage rooms, prices, photos, and branch staff"
      allowedRoles={['branch_manager', 'super_admin']}
    >
      {isSuperAdmin && branches.length > 0 && (
        <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Choose a Branch
          </span>
          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-semibold bg-surface-canvas text-ink-primary focus:outline-none focus:border-[#1B5A48]"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({b.state})</option>
            ))}
          </select>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium border flex flex-wrap items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-brand-action-subtle border-brand-action/35 text-ink-primary'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.type === 'ok' && lastInviteUrl && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(lastInviteUrl);
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2500);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] font-semibold hover:bg-brand-navy-hover transition"
            >
              {copiedInvite ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedInvite ? 'Copied Link!' : 'Copy Activation Link'}</span>
            </button>
          )}
        </div>
      )}

      {/* Branch Property Cover Photo (Homepage & Branch Hero) */}
      {activeBranch && (
        <section className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="w-full sm:w-44 h-28 rounded-xl overflow-hidden border border-surface-border bg-brand-navy flex items-center justify-center flex-shrink-0">
            {branchHeroDraft && !isLegacyHeroImage(branchHeroDraft) ? (
              <img
                src={branchHeroDraft}
                alt={activeBranch.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[11px] text-white/60 text-center px-2">No photo uploaded</span>
            )}
          </div>
          <div className="flex-1 w-full space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-sm text-ink-primary flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-brand-action" />
                  {activeBranch.name} — Main Hotel Photo
                </h2>
                <p className="text-[11px] text-ink-muted">
                  This photo appears on the homepage and at the top of the {activeBranch.name} page.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-action text-ink-inverse text-xs font-bold cursor-pointer hover:bg-brand-action-hover transition">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadBranchHero}
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={branchHeroDraft}
                onChange={(e) => setBranchHeroDraft(e.target.value)}
                placeholder="Paste a photo link (https://...) or upload above"
                className={`flex-1 ${INPUT_CLASS}`}
              />
              <button
                type="button"
                disabled={savingBranchHero}
                onClick={handleSaveBranchHero}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-navy text-ink-inverse text-xs font-bold hover:bg-brand-navy-hover disabled:opacity-50 transition whitespace-nowrap"
              >
                {savingBranchHero ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Save Branch Photo</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Inventory KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Rooms', val: allRooms.length },
          { label: 'Clean & Ready', val: allRooms.filter((r) => r.status === 'AVAILABLE').length },
          { label: 'Guest Inside', val: allRooms.filter((r) => r.status === 'OCCUPIED').length },
          { label: 'Needs Cleaning', val: allRooms.filter((r) => r.status === 'DIRTY').length },
          { label: 'Under Repair', val: allRooms.filter((r) => r.status === 'MAINTENANCE').length },
        ].map((k) => (
          <div key={k.label} className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
            <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">{k.label}</div>
            <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">{k.val}</div>
          </div>
        ))}
      </div>

      {/* Add Category & Add Physical Room */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleCreateCategory}
          className="bg-surface-card rounded-2xl border border-surface-border p-5 space-y-3 shadow-sm"
        >
          <h2 className="font-bold text-sm text-ink-primary flex items-center gap-2">
            <Plus className="w-4 h-4 text-brand-action" /> Add Room Type
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Room Type Name"
              className={INPUT_CLASS}
            />
            <input
              type="number"
              required
              min={1000}
              value={catRate}
              onChange={(e) => setCatRate(e.target.value)}
              placeholder="Price per Night (₦)"
              className={INPUT_CLASS}
            />
            <input
              type="number"
              required
              min={1}
              max={10}
              value={catMaxGuests}
              onChange={(e) => setCatMaxGuests(e.target.value)}
              placeholder="Max Guests"
              className={INPUT_CLASS}
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
          >
            Add Room Type
          </button>
        </form>

        <form
          onSubmit={handleAddRoom}
          className="bg-surface-card rounded-2xl border border-surface-border p-5 space-y-3 shadow-sm"
        >
          <h2 className="font-bold text-sm text-ink-primary flex items-center gap-2">
            <BedDouble className="w-4 h-4 text-brand-action" /> Add a Room
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={roomCategoryId}
              onChange={(e) => setRoomCategoryId(e.target.value)}
              className={INPUT_CLASS}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="Room # (e.g. 218)"
              className={INPUT_CLASS}
            />
            <input
              type="text"
              required
              value={roomFloor}
              onChange={(e) => setRoomFloor(e.target.value)}
              placeholder="Floor"
              className={INPUT_CLASS}
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
          >
            Add Room
          </button>
        </form>
      </div>

      {/* Room Categories & Physical Room Maintenance Grid */}
      <section className="space-y-4">
        {!isSuperAdmin && (
          <div className="text-[11px] text-ink-muted px-1">
            You can add rooms, edit prices, and upload photos. Only Super Admin can delete rooms or room types.
          </div>
        )}
        {categories.map((cat) => (
          <div key={cat.id} className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-ink-primary">{cat.name}</h3>
                  {!cat.isActive && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase tracking-wider">
                      Hidden
                    </span>
                  )}
                </div>
                <div className="text-xs text-ink-muted">
                  {formatNaira(cat.basePricePerNight)} / night • Max {cat.maxGuests} guests • {cat.rooms.length} rooms
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openPhotoManager(cat)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-border text-xs font-semibold text-ink-primary hover:border-brand-action hover:text-brand-action transition"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-brand-action" />
                  <span>Photos ({cat.images?.length ?? 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCategoryEditor(cat)}
                  className="px-3 py-1.5 rounded-lg border border-surface-border text-xs font-semibold text-brand-action hover:border-brand-action hover:bg-brand-action-subtle transition"
                >
                  Edit Price &amp; Name
                </button>
                {isSuperAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={deletingTarget}
                      onClick={() => handleToggleCategoryActive(cat)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                        cat.isActive
                          ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                          : 'border-brand-action/40 text-brand-action hover:bg-brand-action-subtle'
                      }`}
                    >
                      {cat.isActive ? 'Hide' : 'Restore'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget({
                          kind: 'category',
                          id: cat.id,
                          label: cat.name,
                          roomCount: cat.rooms.length,
                          isActive: cat.isActive,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {editCatId === cat.id && (
              <div className="p-4 rounded-xl bg-surface-canvas border border-surface-border space-y-3">
                <div className="text-xs font-bold text-ink-primary">Edit {cat.name}</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={editCatName}
                    onChange={(e) => setEditCatName(e.target.value)}
                    placeholder="Room Type Name"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="number"
                    min={1000}
                    value={editCatRate}
                    onChange={(e) => setEditCatRate(e.target.value)}
                    placeholder="Nightly Rate (₦)"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={editCatGuests}
                    onChange={(e) => setEditCatGuests(e.target.value)}
                    placeholder="Max Guests"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditCatId(null)}
                    className="px-3 py-1.5 rounded-lg border border-surface-border text-xs font-semibold text-ink-muted hover:text-ink-primary"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingCat}
                    onClick={() => handleSaveCategoryDetails(cat)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-50"
                  >
                    {savingCat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Save Changes</span>
                  </button>
                </div>
              </div>
            )}

            {photoCatId === cat.id && (
              <div className="p-4 rounded-xl bg-surface-canvas border border-surface-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-ink-primary">
                    {cat.name} — Room Photos
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-action text-ink-inverse text-xs font-bold cursor-pointer hover:bg-brand-action-hover transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Photo(s)</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleUploadCategoryFiles}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Or paste a photo link (https://...)"
                    className={`flex-1 ${INPUT_CLASS}`}
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    className="px-3 py-2 rounded-xl border border-surface-border bg-surface-card text-xs font-semibold text-ink-primary hover:border-brand-action transition"
                  >
                    Add Link
                  </button>
                </div>

                {draftImages.length === 0 ? (
                  <div className="text-xs text-ink-muted py-3 text-center">
                    No photos yet. Upload room photos or paste a photo link above.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                    {draftImages.map((imgUrl, idx) => (
                      <div
                        key={`${idx}-${imgUrl.slice(0, 24)}`}
                        className="relative rounded-xl overflow-hidden border border-surface-border bg-surface-card group"
                      >
                        <img
                          src={imgUrl}
                          alt={`${cat.name} ${idx + 1}`}
                          className="w-full h-24 object-cover"
                        />
                        {idx === 0 && !isStockPlaceholderImage(imgUrl) && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-brand-navy text-ink-inverse text-[9px] font-bold">
                            MAIN
                          </span>
                        )}
                        {isStockPlaceholderImage(imgUrl) && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9px] font-bold">
                            SAMPLE
                          </span>
                        )}
                        <div className="p-1.5 flex items-center justify-between gap-1 bg-surface-card">
                          {idx !== 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftImages((prev) => [
                                  prev[idx],
                                  ...prev.filter((_, i) => i !== idx),
                                ])
                              }
                              className="text-[10px] font-semibold text-brand-action hover:underline"
                            >
                              Make Main
                            </button>
                          ) : (
                            <span className="text-[10px] text-ink-muted">Main Photo</span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDraftImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove photo"
                            className="p-1 rounded text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPhotoCatId(null)}
                    className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-muted hover:text-ink-primary"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingPhotos}
                    onClick={() => handleSavePhotos(cat)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-50 transition"
                  >
                    {savingPhotos ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Save Photos</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {cat.rooms.map((room) => (
                <div
                  key={room.id}
                  className={`p-2.5 rounded-xl border text-xs flex flex-col justify-between gap-2 ${
                    room.status === 'AVAILABLE'
                      ? 'bg-brand-action-subtle border-brand-action/30'
                      : room.status === 'OCCUPIED'
                      ? 'bg-surface-canvas border-surface-border'
                      : room.status === 'DIRTY'
                      ? 'bg-brand-gold-subtle border-brand-gold/40'
                      : 'bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-900/60'
                  }`}
                >
                  <div>
                    <div className="font-bold text-ink-primary">Room {room.roomNumber}</div>
                    <div
                      className={`text-[10px] font-bold uppercase ${
                        room.status === 'AVAILABLE'
                          ? 'text-brand-action'
                          : room.status === 'OCCUPIED'
                          ? 'text-ink-muted'
                          : room.status === 'DIRTY'
                          ? 'text-brand-gold'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {room.status === 'AVAILABLE'
                        ? 'Clean & Ready'
                        : room.status === 'OCCUPIED'
                        ? 'Guest Inside'
                        : room.status === 'DIRTY'
                        ? 'Needs Cleaning'
                        : 'Under Repair'}
                    </div>
                  </div>
                  {room.status !== 'OCCUPIED' && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleMaintenance(room)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-surface-card border border-surface-border text-[10px] font-semibold text-ink-primary hover:border-brand-action hover:text-brand-action transition"
                      >
                        <Wrench className="w-3 h-3" />
                        {room.status === 'MAINTENANCE' ? 'Make Ready' : 'Repair'}
                      </button>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          aria-label={`Delete Room ${room.roomNumber}`}
                          title={`Delete Room ${room.roomNumber}`}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget({
                              kind: 'room',
                              id: room.id,
                              label: `Room ${room.roomNumber}`,
                              categoryName: cat.name,
                            });
                          }}
                          className="p-1 rounded-lg bg-surface-card border border-red-200 text-red-600 hover:bg-red-50 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Branch Staff Manager */}
      <section className="bg-surface-card rounded-2xl border border-surface-border p-5 space-y-4 shadow-sm">
        <h2 className="font-bold text-sm text-ink-primary flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-brand-action" /> Branch Staff
        </h2>

        <form onSubmit={handleInviteStaff} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            required
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Full Name"
            className={INPUT_CLASS}
          />
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="Staff Email"
            className={INPUT_CLASS}
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as StaffRole)}
            className={INPUT_CLASS}
          >
            {BRANCH_INVITABLE_ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
          >
            Invite Staff
          </button>
        </form>

        <div className="divide-y divide-surface-border text-xs">
          {staff.map((m) => (
            <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-ink-primary">{m.fullName} ({ROLE_LABELS[m.role]})</div>
                <div className="text-[11px] text-ink-muted">{m.email}</div>
              </div>
              {m.id !== staffProfile?.id && m.role !== 'branch_manager' && (
                <button
                  type="button"
                  onClick={() => updateStaffStatus(m.id, !m.isActive).then(loadBranchWorkspace)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    m.isActive
                      ? 'bg-red-50 text-red-700 hover:bg-red-100'
                      : 'bg-brand-action-subtle text-brand-action hover:bg-brand-action hover:text-ink-inverse'
                  }`}
                >
                  {m.isActive ? <><UserX className="w-3 h-3" /> Disable</> : <><UserCheck className="w-3 h-3" /> Enable</>}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {deleteTarget && isSuperAdmin && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface-card border border-surface-border rounded-2xl p-6 shadow-2xl space-y-4">
            <div>
              <h3 className="font-serif text-lg font-bold text-ink-primary">
                Delete {deleteTarget.kind === 'room' ? deleteTarget.label : `Room Type "${deleteTarget.label}"`}?
              </h3>
              <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
                {deleteTarget.kind === 'room'
                  ? `This will permanently remove ${deleteTarget.label} from ${deleteTarget.categoryName}. Rooms with active bookings or guests inside cannot be deleted.`
                  : `This will permanently delete "${deleteTarget.label}" and its ${deleteTarget.roomCount} room(s) from the dashboard, website, and app. If past bookings reference it, hide it from the website instead.`}
              </p>
            </div>
            {deleteError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {deleteError}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingTarget}
                onClick={() => {
                  setDeleteError(null);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-muted hover:text-ink-primary"
              >
                Cancel
              </button>
              {deleteTarget.kind === 'category' && deleteTarget.isActive && (
                <button
                  type="button"
                  disabled={deletingTarget}
                  onClick={() =>
                    handleToggleCategoryActive({
                      id: deleteTarget.id,
                      name: deleteTarget.label,
                      isActive: deleteTarget.isActive,
                    })
                  }
                  className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold hover:bg-amber-100 disabled:opacity-50"
                >
                  Hide from Website
                </button>
              )}
              <button
                type="button"
                disabled={deletingTarget}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {deletingTarget ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {maintRoom && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmMaintenance}
            className="w-full max-w-md bg-surface-card border border-surface-border rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="font-serif text-lg font-bold text-ink-primary">
                Mark Room {maintRoom.roomNumber} Under Repair
              </h3>
              <p className="text-xs text-ink-muted mt-1">
                This room will be hidden from online bookings until you reopen it.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['AC Service', 'Plumbing', 'Electrical', 'Painting & Deep Clean'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMaintReason(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    maintReason === preset
                      ? 'bg-brand-action text-ink-inverse border-brand-action'
                      : 'bg-surface-canvas border-surface-border text-ink-muted hover:border-brand-action'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <input
              type="text"
              required
              value={maintReason}
              onChange={(e) => setMaintReason(e.target.value)}
              placeholder="Reason for repair..."
              className={`w-full ${INPUT_CLASS}`}
            />

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMaintRoom(null)}
                className="px-4 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-muted hover:text-ink-primary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMaint}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {savingMaint ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                <span>Confirm Under Repair</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}

export default function BranchManagerDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-brand-action">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <BranchManagerContent />
    </Suspense>
  );
}
