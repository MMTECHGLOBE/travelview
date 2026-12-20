'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { ROLE_LABELS, STAFF_ROLES } from '@citystar/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { changeOwnPassword, updateOwnProfile } from '@/lib/api';

const FIELD_CLASS =
  'w-full h-9 px-3 rounded-md border border-surface-border bg-surface-card text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out';

const LABEL_CLASS = 'block text-xs font-medium text-ink-primary';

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
      setProfileFeedback({ type: 'ok', text: 'Profile photo updated.' });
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
      setProfileFeedback({ type: 'ok', text: 'Profile details saved.' });
    } catch (err) {
      setProfileFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save profile details.',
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
      setPasswordFeedback({ type: 'ok', text: 'Password updated.' });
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
        month: 'short',
        day: 'numeric',
      })
    : '—';

  return (
    <DashboardShell
      title="My Profile"
      subtitle="Account details, profile photo, and password"
      allowedRoles={[...STAFF_ROLES]}
    >
      {/* Profile Identity Header */}
      <section className="bg-surface-card rounded-lg border border-surface-border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="relative w-16 h-16 flex-shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fullName || 'Staff photo'}
                className="w-16 h-16 rounded-lg object-cover border border-surface-border bg-white"
              />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-brand-action text-ink-inverse font-semibold text-lg flex items-center justify-center">
                {initials}
              </div>
            )}
          </div>

          <div className="space-y-0.5 min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-ink-primary truncate">
              {fullName || staffProfile?.fullName}
            </h2>
            <div className="text-xs text-ink-muted">
              {staffProfile ? ROLE_LABELS[staffProfile.role] : ''}
              {jobTitle ? ` · ${jobTitle}` : ''}
            </div>
            <div className="text-xs text-ink-muted">
              {staffProfile?.branch ? staffProfile.branch.name : 'Head Office'} &middot;{' '}
              {staffProfile?.email} &middot; Joined {joinedDate}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <label className="cursor-pointer inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover transition-colors duration-150 ease-out">
            {uploadingPhoto ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            <span>{uploadingPhoto ? 'Uploading...' : 'Upload photo'}</span>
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
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-surface-border text-xs font-medium text-ink-muted hover:text-red-600 hover:border-red-200 transition-colors duration-150 ease-out"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          )}
        </div>
      </section>

      {profileFeedback && (
        <div
          className={`p-3.5 rounded-md text-xs font-medium border ${
            profileFeedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {profileFeedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Staff Details Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-surface-card rounded-lg border border-surface-border p-6 space-y-5"
        >
          <div className="border-b border-surface-border pb-3">
            <h3 className="text-sm font-semibold tracking-tight text-ink-primary">
              Staff details
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Update your display name, contact number, and role notes
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Full name</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name"
                className={FIELD_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Phone number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
                className={FIELD_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Job title</label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. General Manager, Receptionist"
                className={FIELD_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Work email</label>
              <input
                type="email"
                disabled
                value={staffProfile?.email || ''}
                className={`${FIELD_CLASS} opacity-60 cursor-not-allowed`}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className={LABEL_CLASS}>Bio / shift notes</label>
              <textarea
                rows={3}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Optional note or shift details"
                className="w-full px-3 py-2 rounded-md border border-surface-border bg-surface-card text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-surface-border flex items-center justify-between gap-3">
            <span className="text-xs text-ink-muted">
              Role and branch assignments are managed by head office.
            </span>
            <button
              type="submit"
              disabled={savingProfile}
              className="h-9 px-4 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover disabled:opacity-50 transition-colors duration-150 ease-out"
            >
              {savingProfile ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>

        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-5 bg-surface-card rounded-lg border border-surface-border p-6 space-y-5 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="border-b border-surface-border pb-3">
              <h3 className="text-sm font-semibold tracking-tight text-ink-primary">Password</h3>
              <p className="text-xs text-ink-muted mt-0.5">Change your account password</p>
            </div>

            {passwordFeedback && (
              <div
                className={`p-3 rounded-md text-xs font-medium border ${
                  passwordFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                }`}
              >
                {passwordFeedback.text}
              </div>
            )}

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Current password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>New password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Confirm new password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={FIELD_CLASS}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="w-full h-9 px-4 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover disabled:opacity-50 transition-colors duration-150 ease-out"
          >
            {savingPassword ? 'Updating...' : 'Update password'}
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
