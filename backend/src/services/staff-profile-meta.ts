import { prisma } from '../config/prisma';
import { supabaseAdmin } from '../config/supabase';

export interface StaffProfileMeta {
  avatarUrl: string | null;
  jobTitle: string | null;
  bio: string | null;
}

const META_PREFIX = 'staff_profile_meta:';

export async function getStaffProfileMeta(staffId: string): Promise<StaffProfileMeta> {
  try {
    const row = await prisma.siteSetting.findUnique({
      where: { key: `${META_PREFIX}${staffId}` },
    });
    if (!row || !row.value || typeof row.value !== 'object') {
      return { avatarUrl: null, jobTitle: null, bio: null };
    }
    const raw = row.value as Partial<StaffProfileMeta>;
    return {
      avatarUrl: typeof raw.avatarUrl === 'string' && raw.avatarUrl.trim() ? raw.avatarUrl : null,
      jobTitle: typeof raw.jobTitle === 'string' && raw.jobTitle.trim() ? raw.jobTitle : null,
      bio: typeof raw.bio === 'string' && raw.bio.trim() ? raw.bio : null,
    };
  } catch {
    return { avatarUrl: null, jobTitle: null, bio: null };
  }
}

export async function saveStaffProfileMeta(
  staffId: string,
  patch: Partial<StaffProfileMeta>,
  _updatedBy?: string | null
): Promise<StaffProfileMeta> {
  const existing = await getStaffProfileMeta(staffId);
  const next: StaffProfileMeta = {
    avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : existing.avatarUrl,
    jobTitle: patch.jobTitle !== undefined ? patch.jobTitle : existing.jobTitle,
    bio: patch.bio !== undefined ? patch.bio : existing.bio,
  };

  await prisma.siteSetting.upsert({
    where: { key: `${META_PREFIX}${staffId}` },
    update: {
      value: next as unknown as object,
      updatedBy: null,
    },
    create: {
      key: `${META_PREFIX}${staffId}`,
      value: next as unknown as object,
      updatedBy: null,
    },
  });

  return next;
}

/**
 * If avatarUrl is a data URI, optionally uploads to Supabase Storage `branding/avatars/`
 * and returns the public URL; gracefully falls back to the compressed data URI.
 */
export async function resolveAvatarStorageUrl(
  staffId: string,
  avatarUrl: string | null
): Promise<string | null> {
  if (!avatarUrl) return null;
  const trimmed = avatarUrl.trim();
  if (!trimmed) return null;

  const matches = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!matches) {
    return trimmed;
  }

  const contentType = matches[1];
  const base64Data = matches[2];
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Profile photo must be 5MB or smaller.');
  }

  if (supabaseAdmin) {
    try {
      const ext = contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
      const objectPath = `avatars/${staffId}-${Date.now()}.${ext}`;
      await supabaseAdmin.storage.createBucket('branding', { public: true }).catch(() => {});
      const { error } = await supabaseAdmin.storage
        .from('branding')
        .upload(objectPath, buffer, { contentType, upsert: true });
      if (!error) {
        const { data } = supabaseAdmin.storage.from('branding').getPublicUrl(objectPath);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch {
      // Fallback cleanly to compressed inline data URI
    }
  }

  return trimmed;
}
