'use client';

import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { STAFF_ROLES } from '@citystar/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { changeOwnPassword, updateOwnProfile } from '@/lib/api';
import { getStaffIdentity } from '@/lib/staff-identity';

const FIELD_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] dark:border-[#1E354B] bg-[#FAF9F6] dark:bg-[#0B1B29] text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] focus:ring-2 focus:ring-[#1B5A48]/20 transition';

async function compressAvatarToSquareDataUri(file: File, size = 480): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read photo file.'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(raw);
    img.onload = () => {
      try {
        const minSide = Math.min(img.width || size, img.height || size);
        const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
        const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      } catch {
        resolve(raw);
      }
    };
    img.src = raw;
  });
}

export default function StaffProfilePage() {
  const { staffProfile, applyMeState } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Password Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!staffProfile) return;
    setFullName(staffProfile.fullName || '');
    setPhone(staffProfile.phone || '');
    setJobTitle(staffProfile.jobTitle || '');
    setBio(staffProfile.bio || '');
    setAvatarUrl(staffProfile.avatarUrl || null);
  }, [staffProfile]);

  const initials = (fullName || staffProfile?.fullName || 'ST')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    setProfileFeedback(null);
    try {
      const compressed = await compressAvatarToSquareDataUri(file, 480);
      setAvatarUrl(compressed);
      const updated = await updateOwnProfile({ avatarUrl: compressed });
      applyMeState(updated);
      setProfileFeedback({
        type: 'ok',
        text: 'Profile photo uploaded and updated across your dashboard!',
      });
    } catch (err) {
      setProfileFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to upload profile photo.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true);
    setProfileFeedback(null);
    try {
      setAvatarUrl(null);
      const updated = await updateOwnProfile({ avatarUrl: null });
      applyMeState(updated);
      setProfileFeedback({ type: 'ok', text: 'Profile photo removed.' });
    } catch (err) {
      setProfileFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to remove profile photo.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const updated = await updateOwnProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        jobTitle: jobTitle.trim() || null,
        bio: bio.trim() || null,
        avatarUrl,
      });
      applyMeState(updated);
      setProfileFeedback({
        type: 'ok',
        text: 'Your profile details have been updated.',
      });
    } catch (err) {
      setProfileFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update profile details.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      await changeOwnPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({
        type: 'ok',
        text: 'Your account password has been updated securely.',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const joinedDate = staffProfile?.createdAt
    ? new Date(staffProfile.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '—';

  return (
    <DashboardShell
      title="My Profile"
      subtitle="Personal Identity, Profile Photo, Contact Details & Account Security"
      allowedRoles={[...STAFF_ROLES]}
      hideWelcomeBanner
    >
      {/* 1. Profile Hero Card */}
      <section className="bg-surface-card rounded-3xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="h-28 sm:h-32 bg-gradient-to-r from-[#08211A] via-[#0D3127] to-[#144537] relative">
          <div
            aria-hidden="true"
            className="absolute right-8 top-4 w-48 h-48 rounded-full bg-[#C5A059]/15 blur-3xl pointer-events-none"
          />
        </div>

        <div className="px-6 sm:px-8 pb-7">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 -mt-14 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              {/* Avatar Medallion */}
              <div className="relative w-28 h-28 flex-shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={fullName || 'Staff profile photo'}
                    className="w-28 h-28 rounded-2xl object-cover border-4 border-surface-card ring-2 ring-[#C5A059]/60 shadow-lg bg-white"
                  />
                ) : (
                  <div className="w-28 h-28 rounded-2xl bg-gradient-to-br from-[#0D3127] to-[#185140] border-4 border-surface-card ring-2 ring-[#C5A059]/60 text-[#E5C98B] font-serif text-3xl font-semibold flex items-center justify-center shadow-lg">
                    {initials}
                  </div>
                )}

                <label
                  title="Upload new profile photo"
                  className="cursor-pointer absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] border-2 border-surface-card shadow-md flex items-center justify-center hover:bg-[#144537] transition"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handlePhotoUpload(file);
                    }}
                  />
                </label>
              </div>

              <div className="space-y-1.5 pt-2 sm:pt-0 sm:pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-2xl font-semibold text-ink-primary">
                    {fullName || staffProfile?.fullName}
                  </h2>
                  {staffProfile && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E9F3EF] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] border border-[#CBE2D9] dark:border-[#1E4D3E] text-[10px] font-bold uppercase tracking-wider">
                      {getStaffIdentity(staffProfile).titleLabel}
                    </span>
                  )}
                </div>

                {jobTitle && (
                  <p className="text-xs font-medium text-[#B8924A]">{jobTitle}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted pt-0.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#1B5A48]" /> {staffProfile?.email}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#B8924A]" />{' '}
                    {staffProfile?.branch ? staffProfile.branch.name : 'Corporate HQ (Abuja)'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#1B5A48]" /> Joined {joinedDate}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition shadow-sm">
                {uploadingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-[#E5C98B]" />
                )}
                <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    handlePhotoUpload(file);
                  }}
                />
              </label>

              {avatarUrl && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {profileFeedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-medium border flex items-center gap-2.5 ${
            profileFeedback.type === 'ok'
              ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738] dark:bg-[#113036] dark:border-[#1E4D3E] dark:text-[#A4D4C3]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{profileFeedback.text}</span>
        </div>
      )}

      {/* 2. Edit Personal Details + Security Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Edit Details Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-5"
        >
          <div className="flex items-center gap-3 border-b border-surface-border pb-4">
            <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Personal &amp; Staff Details
              </h3>
              <p className="text-[11px] text-ink-muted">
                Update your display name, contact phone, title, and bio
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className={`${FIELD_CLASS} font-medium`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1">
                <Phone className="w-3 h-3 text-[#1B5A48]" /> Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
                className={FIELD_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1">
                <Briefcase className="w-3 h-3 text-[#B8924A]" /> Job Title / Position
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. General Manager, Lead Receptionist"
                className={FIELD_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Work Email (Read-Only)
              </label>
              <input
                type="email"
                disabled
                value={staffProfile?.email || ''}
                className={`${FIELD_CLASS} opacity-65 cursor-not-allowed`}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Short Bio / Shift Notes
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Add a brief staff bio, languages spoken, or shift handover note..."
                className={FIELD_CLASS}
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-surface-border">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
              <ShieldCheck className="w-4 h-4 text-[#1B5A48]" />
              <span>
                Role &amp; branch assignments are managed by Corporate HQ.
              </span>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition shadow-sm"
            >
              {savingProfile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4 text-[#E5C98B]" />
              )}
              <span>{savingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
            </button>
          </div>
        </form>

        {/* Change Password Card */}
        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-5 bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-5 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 border-b border-surface-border pb-4">
              <div className="w-9 h-9 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] text-[#B8924A] flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-semibold text-ink-primary">
                  Account Security
                </h3>
                <p className="text-[11px] text-ink-muted">
                  Update your staff dashboard login password
                </p>
              </div>
            </div>

            {passwordFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border ${
                  passwordFeedback.type === 'ok'
                    ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738] dark:bg-[#113036] dark:border-[#1E4D3E] dark:text-[#A4D4C3]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {passwordFeedback.text}
              </div>
            )}

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className={FIELD_CLASS}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition shadow-sm"
          >
            {savingPassword ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4 text-[#E5C98B]" />
            )}
            <span>{savingPassword ? 'Updating Password...' : 'Update Password'}</span>
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
