'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Branch,
  DEFAULT_SITE_SETTINGS,
  SiteSettingsConfig,
  normalizeSiteSettings,
} from '@travelview/shared';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  GalleryHorizontalEnd,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  MapPin,
  Palette,
  Phone,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import {
  fetchPublicBranches,
  fetchSiteSettings,
  updateBranch,
  updateSiteSettings,
  uploadBrandAsset,
} from '@/lib/api';

const FIELD_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition';

const FIELD_XS_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition';

function readFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUri(file: File, maxDim = 1200, quality = 0.82): Promise<string> {
  const raw = await readFileAsDataUri(file);
  if (file.type === 'image/svg+xml') return raw;

  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(raw);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(raw);
      }
    };
    img.src = raw;
  });
}

function fileNameToLabel(fileName: string, fallback: string): string {
  const cleaned = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export default function WebsiteBrandCmsPage() {
  const { setSettingsState } = useSiteSettings();
  const [form, setForm] = useState<SiteSettingsConfig>(DEFAULT_SITE_SETTINGS);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [branchForm, setBranchForm] = useState({
    name: '',
    state: '',
    address: '',
    phone: '',
    email: '',
    description: '',
    heroImage: '' as string,
    galleryImages: [] as string[],
  });
  const [newGalleryUrl, setNewGalleryUrl] = useState('');
  const [newShowroomUrl, setNewShowroomUrl] = useState('');
  const [newShowroomAlt, setNewShowroomAlt] = useState('');
  const [newStaySlideUrl, setNewStaySlideUrl] = useState('');
  const [newStaySlideCaption, setNewStaySlideCaption] = useState('');
  const [newEventUrl, setNewEventUrl] = useState('');
  const [newEventTitle, setNewEventTitle] = useState('');

  const [loading, setLoading] = useState(true);
  const [savingCms, setSavingCms] = useState(false);
  const [savingBranch, setSavingBranch] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    Promise.all([fetchSiteSettings(), fetchPublicBranches()])
      .then(([cms, branchList]) => {
        setForm(normalizeSiteSettings(cms));
        setBranches(branchList);
        if (branchList[0]) {
          selectBranch(branchList[0]);
        }
      })
      .catch((err) => {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to load website settings.',
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const selectBranch = (branch: Branch) => {
    setSelectedBranchId(branch.id);
    setBranchForm({
      name: branch.name,
      state: branch.state,
      address: branch.address,
      phone: branch.phone,
      email: branch.email,
      description: branch.description || '',
      heroImage:
        branch.heroImage && branch.heroImage.trim() !== '/hero-main.jpg'
          ? branch.heroImage.trim()
          : '',
      galleryImages: Array.isArray(branch.galleryImages) ? branch.galleryImages : [],
    });
  };

  const handleBranchImageUpload = async (
    file: File | undefined,
    mode: 'branchHero' | 'branchGallery'
  ) => {
    if (!file || !selectedBranchId) return;
    setUploading(mode);
    setFeedback(null);
    try {
      const dataUri = await compressImageToDataUri(file);
      let imageUrl = dataUri;
      try {
        const uploaded = await uploadBrandAsset({
          fileName: file.name,
          dataUri,
          folder: 'branches',
        });
        imageUrl = uploaded.url;
      } catch {
        // Fallback to compressed inline data URI if asset upload endpoint is unavailable
      }

      const nextHero = mode === 'branchHero' ? imageUrl : branchForm.heroImage;
      const nextGallery =
        mode === 'branchGallery'
          ? [...branchForm.galleryImages, imageUrl]
          : branchForm.galleryImages.includes(imageUrl)
          ? branchForm.galleryImages
          : [imageUrl, ...branchForm.galleryImages];

      setBranchForm((prev) => ({
        ...prev,
        heroImage: nextHero,
        galleryImages: nextGallery,
      }));

      const updated = await updateBranch(selectedBranchId, {
        heroImage: nextHero || null,
        galleryImages: nextGallery,
      });
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
      setFeedback({
        type: 'ok',
        text:
          mode === 'branchHero'
            ? `Branch cover photo uploaded and published live for "${updated.name}"!`
            : `Photo added to "${updated.name}" gallery!`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Branch image upload failed.',
      });
    } finally {
      setUploading(null);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    target: 'logo' | 'hero'
  ) => {
    if (!file) return;
    setUploading(target);
    setFeedback(null);
    try {
      const dataUri =
        target === 'logo' ? await readFileAsDataUri(file) : await compressImageToDataUri(file, 1400, 0.84);
      let assetUrl = dataUri;
      try {
        const uploaded = await uploadBrandAsset({
          fileName: file.name,
          dataUri,
          folder: target === 'logo' ? 'logos' : 'hero',
        });
        assetUrl = uploaded.url;
      } catch {
        // Fallback to inline compressed data URI if storage upload fails
      }

      const patch = target === 'logo' ? { logoUrl: assetUrl } : { heroImageUrl: assetUrl };
      const nextForm = { ...form, ...patch };
      setForm(nextForm);
      const saved = normalizeSiteSettings(await updateSiteSettings(patch));
      setForm(saved);
      setSettingsState(saved);
      setFeedback({
        type: 'ok',
        text:
          target === 'logo'
            ? 'Website logo uploaded and published live!'
            : 'Hero background image uploaded and published live!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Image upload failed.',
      });
    } finally {
      setUploading(null);
    }
  };

  const publishCmsSectionPatch = async <
    K extends 'editorialShowcase' | 'stayFeature' | 'showroomGallery' | 'businessEvents'
  >(
    sectionKey: K,
    nextValue: SiteSettingsConfig[K],
    successMessage: string
  ) => {
    setForm((prev) => ({ ...prev, [sectionKey]: nextValue }));
    const rawSaved = await updateSiteSettings({ [sectionKey]: nextValue });
    if (!rawSaved || typeof rawSaved !== 'object' || !(sectionKey in rawSaved)) {
      throw new Error(
        `Backend API did not save "${sectionKey}" yet. Please redeploy the backend service (Coolify) to the latest commit so CMS image changes persist.`
      );
    }
    const saved = normalizeSiteSettings(rawSaved);
    setForm(saved);
    setSettingsState(saved);
    setFeedback({ type: 'ok', text: successMessage });
  };

  const handleCmsSectionUpload = async (
    fileArray: File[],
    section: 'editorial' | 'stay' | 'showroom' | 'events',
    replaceIndex?: number
  ) => {
    if (fileArray.length === 0) return;
    const uploadKey = `${section}-${replaceIndex !== undefined ? replaceIndex : 'add'}`;
    const folderMap = {
      editorial: 'editorial',
      stay: 'showroom',
      showroom: 'showroom',
      events: 'events',
    } as const;

    setUploading(uploadKey);
    setFeedback(null);
    try {
      const uploadedItems: Array<{ url: string; label: string }> = [];

      for (const file of fileArray) {
        const compressedUri = await compressImageToDataUri(file, 1200, 0.82);
        let finalUrl = compressedUri;
        try {
          const uploaded = await uploadBrandAsset({
            fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg',
            dataUri: compressedUri,
            folder: folderMap[section],
          });
          finalUrl = uploaded.url;
        } catch {
          // Use compressed JPEG data URI directly when storage upload fails
        }
        uploadedItems.push({
          url: finalUrl,
          label: fileNameToLabel(file.name, 'Travel View Hotel'),
        });
      }

      if (section === 'editorial') {
        const nextTiles = [...form.editorialShowcase];
        if (replaceIndex !== undefined && nextTiles[replaceIndex]) {
          nextTiles[replaceIndex] = { ...nextTiles[replaceIndex], image: uploadedItems[0].url };
        } else {
          for (const item of uploadedItems) {
            nextTiles.push({
              title: item.label,
              subtitle: 'Explore at Travel View',
              href: '/branches/damaturu',
              image: item.url,
            });
          }
        }
        await publishCmsSectionPatch(
          'editorialShowcase',
          nextTiles,
          replaceIndex !== undefined
            ? 'Showcase card image replaced and published live!'
            : `Added ${uploadedItems.length} showcase card${uploadedItems.length > 1 ? 's' : ''} live!`
        );
      } else if (section === 'stay') {
        const nextSlides = [...form.stayFeature.slides];
        if (replaceIndex !== undefined && nextSlides[replaceIndex]) {
          nextSlides[replaceIndex] = { ...nextSlides[replaceIndex], src: uploadedItems[0].url };
        } else {
          for (const item of uploadedItems) {
            nextSlides.push({
              src: item.url,
              caption: item.label,
            });
          }
        }
        await publishCmsSectionPatch(
          'stayFeature',
          { ...form.stayFeature, slides: nextSlides },
          replaceIndex !== undefined
            ? '"A Stay Above Ordinary" slide image replaced and published live!'
            : `Added ${uploadedItems.length} photo${uploadedItems.length > 1 ? 's' : ''} to "A Stay Above Ordinary" slider!`
        );
      } else if (section === 'showroom') {
        const nextGallery = [...form.showroomGallery];
        if (replaceIndex !== undefined && nextGallery[replaceIndex]) {
          nextGallery[replaceIndex] = { ...nextGallery[replaceIndex], src: uploadedItems[0].url };
        } else {
          for (const item of uploadedItems) {
            nextGallery.push({
              src: item.url,
              alt: item.label,
            });
          }
        }
        await publishCmsSectionPatch(
          'showroomGallery',
          nextGallery,
          replaceIndex !== undefined
            ? 'Showroom gallery photo replaced and published live!'
            : `Added ${uploadedItems.length} photo${uploadedItems.length > 1 ? 's' : ''} to the Showroom gallery!`
        );
      } else if (section === 'events') {
        const nextItems = [...form.businessEvents.items];
        if (replaceIndex !== undefined && nextItems[replaceIndex]) {
          nextItems[replaceIndex] = { ...nextItems[replaceIndex], img: uploadedItems[0].url };
        } else {
          for (const item of uploadedItems) {
            nextItems.push({
              title: item.label,
              img: item.url,
            });
          }
        }
        await publishCmsSectionPatch(
          'businessEvents',
          { ...form.businessEvents, items: nextItems },
          replaceIndex !== undefined
            ? 'Business & Events photo replaced and published live!'
            : `Added ${uploadedItems.length} Business & Events card${uploadedItems.length > 1 ? 's' : ''} live!`
        );
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Image upload failed.',
      });
    } finally {
      setUploading(null);
    }
  };

  const handleDeleteCmsItem = async (
    section: 'editorial' | 'stay' | 'showroom' | 'events',
    index: number
  ) => {
    setFeedback(null);
    try {
      if (section === 'editorial') {
        const nextTiles = form.editorialShowcase.filter((_, i) => i !== index);
        await publishCmsSectionPatch('editorialShowcase', nextTiles, 'Showcase card deleted and published live!');
      } else if (section === 'stay') {
        const nextSlides = form.stayFeature.slides.filter((_, i) => i !== index);
        await publishCmsSectionPatch(
          'stayFeature',
          { ...form.stayFeature, slides: nextSlides },
          'Slide deleted from "A Stay Above Ordinary"!'
        );
      } else if (section === 'showroom') {
        const nextGallery = form.showroomGallery.filter((_, i) => i !== index);
        await publishCmsSectionPatch('showroomGallery', nextGallery, 'Showroom gallery photo deleted!');
      } else if (section === 'events') {
        const nextItems = form.businessEvents.items.filter((_, i) => i !== index);
        await publishCmsSectionPatch(
          'businessEvents',
          { ...form.businessEvents, items: nextItems },
          'Business & Events card deleted!'
        );
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete item.',
      });
    }
  };

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCms(true);
    setFeedback(null);
    try {
      const rawSaved = await updateSiteSettings(form);
      if (
        !rawSaved ||
        typeof rawSaved !== 'object' ||
        !('editorialShowcase' in rawSaved) ||
        !('stayFeature' in rawSaved) ||
        !('showroomGallery' in rawSaved) ||
        !('businessEvents' in rawSaved)
      ) {
        throw new Error(
          'Backend API is running an older version without Showroom / Stay / Business & Events fields. Please redeploy the backend service (Coolify) to the latest commit.'
        );
      }
      const saved = normalizeSiteSettings(rawSaved);
      setForm(saved);
      setSettingsState(saved);
      setFeedback({
        type: 'ok',
        text: 'All your website changes are now live!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save website settings.',
      });
    } finally {
      setSavingCms(false);
    }
  };

  const handleSaveBranchDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId) return;
    setSavingBranch(true);
    setFeedback(null);
    try {
      const updated = await updateBranch(selectedBranchId, {
        name: branchForm.name,
        state: branchForm.state,
        address: branchForm.address,
        phone: branchForm.phone,
        email: branchForm.email,
        description: branchForm.description,
        heroImage: branchForm.heroImage || null,
        galleryImages: branchForm.galleryImages,
      });
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
      setFeedback({
        type: 'ok',
        text: `Updated images, contact details & location for "${updated.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update branch details.',
      });
    } finally {
      setSavingBranch(false);
    }
  };

  const updateHighlight = (index: number, field: 'title' | 'description', value: string) => {
    setForm((prev) => {
      const next = [...prev.highlights];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, highlights: next };
    });
  };

  const updateEditorialTile = (
    index: number,
    field: 'title' | 'subtitle' | 'href' | 'image',
    value: string
  ) => {
    setForm((prev) => {
      const next = [...prev.editorialShowcase];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, editorialShowcase: next };
    });
  };

  const updateStaySlide = (index: number, field: 'src' | 'caption', value: string) => {
    setForm((prev) => {
      const next = [...prev.stayFeature.slides];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, stayFeature: { ...prev.stayFeature, slides: next } };
    });
  };

  const updateShowroomItem = (index: number, field: 'src' | 'alt', value: string) => {
    setForm((prev) => {
      const next = [...prev.showroomGallery];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, showroomGallery: next };
    });
  };

  const updateBusinessEventItem = (index: number, field: 'title' | 'img', value: string) => {
    setForm((prev) => {
      const next = [...prev.businessEvents.items];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, businessEvents: { ...prev.businessEvents, items: next } };
    });
  };

  return (
    <DashboardShell
      title="Website & Brand CMS"
      subtitle="Change your hotel logo, website text, photos, phone numbers, and addresses"
      allowedRoles={['super_admin']}
    >
      <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-4 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Changes saved here appear right away on the public website, including the Showroom, Stay Above Ordinary, Business &amp; Events, top menu, and footer.
        </p>
        <Link
          href="/"
          target="_blank"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition shadow-sm"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#E5C98B]" /> View Live Website
        </Link>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-brand-action-subtle border-brand-action/35 text-ink-primary'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <CheckCircle2 className={`w-4 h-4 flex-shrink-0 ${feedback.type === 'ok' ? 'text-brand-action' : 'text-red-600'}`} />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-brand-action" /> Loading live website settings...
        </div>
      ) : (
        <div className="space-y-6">
          <form onSubmit={handleSaveCms} className="space-y-6">
            {/* 1. Brand Identity & Logo */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-2 border-b border-surface-border pb-3">
                <Palette className="w-5 h-5 text-brand-action" />
                <h2 className="font-bold text-base text-ink-primary">1. Brand Name &amp; Logo</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* Logo Preview & Upload */}
                <div className="md:col-span-4 space-y-3">
                  <label className="block text-[11px] font-bold uppercase text-ink-muted">
                    Website Logo
                  </label>
                  <div className="p-4 rounded-2xl border border-dashed border-surface-border bg-surface-canvas flex flex-col items-center gap-3">
                    {form.logoUrl ? (
                      <img
                        src={form.logoUrl}
                        alt={form.websiteName}
                        className="w-20 h-20 rounded-xl object-contain bg-white border border-surface-border p-1.5 shadow-sm"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-brand-navy text-ink-inverse font-serif font-bold text-2xl flex items-center justify-center">
                        {form.monogram || 'TV'}
                      </div>
                    )}

                    <div className="flex flex-wrap justify-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                        {uploading === 'logo' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploading === 'logo' ? 'Uploading...' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          onChange={(e) => handleImageUpload(e.target.files?.[0], 'logo')}
                        />
                      </label>

                      {form.logoUrl && (
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, logoUrl: null }))}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Brand Text Fields */}
                <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-ink-muted">
                      Website / Hotel Name
                    </label>
                    <input
                      type="text"
                      required
                      value={form.websiteName}
                      onChange={(e) => setForm({ ...form, websiteName: e.target.value })}
                      className={`${FIELD_CLASS} font-semibold`}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-ink-muted">
                      Header Tagline / Subtitle
                    </label>
                    <input
                      type="text"
                      required
                      value={form.tagline}
                      onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                      className={FIELD_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-ink-muted">
                      Short Letters (if no logo, 1–4 letters)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={form.monogram}
                      onChange={(e) => setForm({ ...form, monogram: e.target.value.toUpperCase() })}
                      className={`${FIELD_CLASS} font-bold uppercase`}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-ink-muted">
                      Logo Photo Link (Optional)
                    </label>
                    <input
                      type="text"
                      value={form.logoUrl || ''}
                      onChange={(e) => setForm({ ...form, logoUrl: e.target.value || null })}
                      placeholder="https://... or upload on the left"
                      className={FIELD_XS_CLASS}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Homepage Hero & Section Texts */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-surface-border pb-3">
                <Type className="w-5 h-5 text-brand-action" />
                <h2 className="font-bold text-base text-ink-primary">2. Homepage Text &amp; Top Banner</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Small Top Text
                  </label>
                  <input
                    type="text"
                    required
                    value={form.heroBadge}
                    onChange={(e) => setForm({ ...form, heroBadge: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Search Button Text
                  </label>
                  <input
                    type="text"
                    required
                    value={form.heroCtaText}
                    onChange={(e) => setForm({ ...form, heroCtaText: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Main Welcome Heading
                  </label>
                  <input
                    type="text"
                    required
                    value={form.heroHeadline}
                    onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
                    className={`${FIELD_CLASS} font-semibold`}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Short Welcome Message
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={form.heroSubheadline}
                    onChange={(e) => setForm({ ...form, heroSubheadline: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Branches Section Label
                  </label>
                  <input
                    type="text"
                    required
                    value={form.branchesEyebrow}
                    onChange={(e) => setForm({ ...form, branchesEyebrow: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Branches Section Heading
                  </label>
                  <input
                    type="text"
                    required
                    value={form.branchesHeading}
                    onChange={(e) => setForm({ ...form, branchesHeading: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-brand-action" /> Top Banner Photo
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={form.heroImageUrl}
                      onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })}
                      placeholder="Upload a banner photo or paste a URL"
                      className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                    />
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading === 'hero' ? 'Uploading...' : 'Upload Banner Photo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e.target.files?.[0], 'hero')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* 4 Feature Highlights */}
              <div className="pt-3 border-t border-surface-border space-y-3">
                <div className="text-[11px] font-bold uppercase text-ink-muted">
                  Homepage Feature Highlights (4 Cards)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {form.highlights.map((card, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl border border-surface-border bg-surface-canvas space-y-2">
                      <input
                        type="text"
                        required
                        value={card.title}
                        onChange={(e) => updateHighlight(idx, 'title', e.target.value)}
                        placeholder={`Highlight #${idx + 1} Title`}
                        className="w-full px-3 py-2 rounded-lg border border-surface-border bg-surface-card text-xs font-bold text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                      />
                      <input
                        type="text"
                        required
                        value={card.description}
                        onChange={(e) => updateHighlight(idx, 'description', e.target.value)}
                        placeholder={`Highlight #${idx + 1} Description`}
                        className="w-full px-3 py-2 rounded-lg border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 3. Showroom Featured Grid (2x2 Editorial Showcase) */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="w-5 h-5 text-brand-action" />
                  <div>
                    <h2 className="font-bold text-base text-ink-primary">
                      3. Showroom Featured Grid ({form.editorialShowcase.length} cards)
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      The large photo cards shown right below the homepage banner.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                    {uploading === 'editorial-add' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {uploading === 'editorial-add' ? 'Uploading...' : '+ Upload Showcase Image'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const files = e.target.files ? Array.from(e.target.files) : [];
                        e.target.value = '';
                        handleCmsSectionUpload(files, 'editorial');
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        editorialShowcase: [
                          ...prev.editorialShowcase,
                          {
                            title: 'New Showcase',
                            subtitle: 'Explore at Travel View',
                            href: '/branches/damaturu',
                            image: '',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-surface-border bg-surface-canvas text-xs font-bold text-ink-primary hover:border-brand-action transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Card
                  </button>
                </div>
              </div>

              {form.editorialShowcase.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-surface-border text-center text-xs text-ink-muted">
                  No showcase cards yet. Upload an image or click &ldquo;Add Card&rdquo; above.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {form.editorialShowcase.map((tile, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-surface-border bg-surface-canvas overflow-hidden flex flex-col"
                    >
                      <div className="relative h-36 bg-brand-navy">
                        {tile.image && tile.image.trim() !== '/hero-main.jpg' ? (
                          <img
                            src={tile.image}
                            alt={tile.title || `Showcase ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/60 text-xs">
                            No photo uploaded
                          </div>
                        )}
                        <div className="absolute top-2 right-2 flex items-center gap-1.5">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/70 text-white text-[11px] font-bold hover:bg-black/85 transition">
                            {uploading === `editorial-${idx}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{uploading === `editorial-${idx}` ? 'Uploading...' : 'Replace'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const files = e.target.files ? Array.from(e.target.files) : [];
                                e.target.value = '';
                                handleCmsSectionUpload(files, 'editorial', idx);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleDeleteCmsItem('editorial', idx)}
                            className="p-1.5 rounded-lg bg-red-600/90 text-white hover:bg-red-700 transition"
                            title="Delete showcase card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3.5 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-ink-muted">
                              Title
                            </label>
                            <input
                              type="text"
                              required
                              value={tile.title}
                              onChange={(e) => updateEditorialTile(idx, 'title', e.target.value)}
                              className={FIELD_XS_CLASS}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-ink-muted">
                              Subtitle / Price
                            </label>
                            <input
                              type="text"
                              value={tile.subtitle}
                              onChange={(e) => updateEditorialTile(idx, 'subtitle', e.target.value)}
                              className={FIELD_XS_CLASS}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-ink-muted">
                              Page Link
                            </label>
                            <input
                              type="text"
                              required
                              value={tile.href}
                              onChange={(e) => updateEditorialTile(idx, 'href', e.target.value)}
                              placeholder="/branches/damaturu or #business-events"
                              className={FIELD_XS_CLASS}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-ink-muted">
                              Photo Link
                            </label>
                            <input
                              type="text"
                              required
                              value={tile.image}
                              onChange={(e) => updateEditorialTile(idx, 'image', e.target.value)}
                              className={FIELD_XS_CLASS}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingCms}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-50 transition shadow-sm"
                >
                  {savingCms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{savingCms ? 'Publishing...' : 'Save Showroom Grid'}</span>
                </button>
              </div>
            </section>

            {/* 4. "A Stay Above Ordinary" — Texts & Slider Images */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-2 border-b border-surface-border pb-3">
                <Sparkles className="w-5 h-5 text-brand-action" />
                <div>
                  <h2 className="font-bold text-base text-ink-primary">
                    4. &ldquo;A Stay Above Ordinary&rdquo; — Texts &amp; Image Slider
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Edit the heading, story text, button, and sliding photos for this section.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Section Heading
                  </label>
                  <input
                    type="text"
                    required
                    value={form.stayFeature.heading}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        stayFeature: { ...prev.stayFeature, heading: e.target.value },
                      }))
                    }
                    className={`${FIELD_CLASS} font-semibold`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Section Subtitle
                  </label>
                  <input
                    type="text"
                    value={form.stayFeature.subtitle}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        stayFeature: { ...prev.stayFeature, subtitle: e.target.value },
                      }))
                    }
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Story Description Text
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={form.stayFeature.description}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        stayFeature: { ...prev.stayFeature, description: e.target.value },
                      }))
                    }
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={form.stayFeature.ctaText}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        stayFeature: { ...prev.stayFeature, ctaText: e.target.value },
                      }))
                    }
                    placeholder="Know More"
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Where the Button Goes
                  </label>
                  <input
                    type="text"
                    required
                    value={form.stayFeature.ctaHref}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        stayFeature: { ...prev.stayFeature, ctaHref: e.target.value },
                      }))
                    }
                    placeholder="/branches/damaturu"
                    className={FIELD_CLASS}
                  />
                </div>
              </div>

              {/* Stay Feature Carousel Slides */}
              <div className="pt-4 border-t border-surface-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Section Photos ({form.stayFeature.slides.length} photos)
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                    {uploading === 'stay-add' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploading === 'stay-add' ? 'Uploading...' : '+ Upload Slide Photo'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const files = e.target.files ? Array.from(e.target.files) : [];
                        e.target.value = '';
                        handleCmsSectionUpload(files, 'stay');
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newStaySlideUrl}
                    onChange={(e) => setNewStaySlideUrl(e.target.value)}
                    placeholder="Paste image URL..."
                    className={`sm:col-span-5 ${FIELD_XS_CLASS}`}
                  />
                  <input
                    type="text"
                    value={newStaySlideCaption}
                    onChange={(e) => setNewStaySlideCaption(e.target.value)}
                    placeholder="Slide caption (optional)..."
                    className={`sm:col-span-5 ${FIELD_XS_CLASS}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const url = newStaySlideUrl.trim();
                      if (!url) return;
                      setForm((prev) => ({
                        ...prev,
                        stayFeature: {
                          ...prev.stayFeature,
                          slides: [
                            ...prev.stayFeature.slides,
                            { src: url, caption: newStaySlideCaption.trim() },
                          ],
                        },
                      }));
                      setNewStaySlideUrl('');
                      setNewStaySlideCaption('');
                    }}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Slide
                  </button>
                </div>

                {form.stayFeature.slides.length === 0 ? (
                  <div className="p-5 rounded-xl border border-dashed border-surface-border text-center text-xs text-ink-muted">
                    No slider photos yet. Upload a photo or add an image URL above.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {form.stayFeature.slides.map((slide, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-surface-border bg-surface-canvas overflow-hidden flex flex-col"
                      >
                        <div className="relative h-36 bg-slate-200">
                          <img
                            src={slide.src}
                            alt={slide.caption || `Slide ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-2 right-2 flex items-center gap-1.5">
                            <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/70 text-white text-[11px] font-bold hover:bg-black/85 transition">
                              {uploading === `stay-${idx}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Upload className="w-3 h-3" />
                              )}
                              <span>{uploading === `stay-${idx}` ? 'Uploading...' : 'Replace'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const files = e.target.files ? Array.from(e.target.files) : [];
                                  e.target.value = '';
                                  handleCmsSectionUpload(files, 'stay', idx);
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleDeleteCmsItem('stay', idx)}
                              className="p-1.5 rounded-lg bg-red-600/90 text-white hover:bg-red-700 transition"
                              title="Delete slide"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-3 space-y-2">
                          <input
                            type="text"
                            value={slide.caption}
                            onChange={(e) => updateStaySlide(idx, 'caption', e.target.value)}
                            placeholder="Slide caption..."
                            className={FIELD_XS_CLASS}
                          />
                          <input
                            type="text"
                            required
                            value={slide.src}
                            onChange={(e) => updateStaySlide(idx, 'src', e.target.value)}
                            placeholder="Image URL..."
                            className={FIELD_XS_CLASS}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingCms}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-50 transition shadow-sm"
                >
                  {savingCms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{savingCms ? 'Publishing...' : 'Save Stay Above Ordinary'}</span>
                </button>
              </div>
            </section>

            {/* 5. Showroom Horizontal Photo Gallery */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
                <div className="flex items-center gap-2">
                  <GalleryHorizontalEnd className="w-5 h-5 text-brand-action" />
                  <div>
                    <h2 className="font-bold text-base text-ink-primary">
                      5. Showroom Photo Gallery ({form.showroomGallery.length} photos)
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Add, change, or delete photos shown in the scrolling gallery on the homepage.
                    </p>
                  </div>
                </div>

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                  {uploading === 'showroom-add' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {uploading === 'showroom-add' ? 'Uploading...' : '+ Upload Showroom Photo'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const files = e.target.files ? Array.from(e.target.files) : [];
                      e.target.value = '';
                      handleCmsSectionUpload(files, 'showroom');
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newShowroomUrl}
                  onChange={(e) => setNewShowroomUrl(e.target.value)}
                  placeholder="Or paste showroom image URL..."
                  className={`sm:col-span-5 ${FIELD_XS_CLASS}`}
                />
                <input
                  type="text"
                  value={newShowroomAlt}
                  onChange={(e) => setNewShowroomAlt(e.target.value)}
                  placeholder="Photo caption / label (optional)..."
                  className={`sm:col-span-5 ${FIELD_XS_CLASS}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    const url = newShowroomUrl.trim();
                    if (!url) return;
                    setForm((prev) => ({
                      ...prev,
                      showroomGallery: [
                        ...prev.showroomGallery,
                        { src: url, alt: newShowroomAlt.trim() },
                      ],
                    }));
                    setNewShowroomUrl('');
                    setNewShowroomAlt('');
                  }}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Photo
                </button>
              </div>

              {form.showroomGallery.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-surface-border text-center text-xs text-ink-muted">
                  No showroom photos yet. Upload photos or paste an image URL above.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {form.showroomGallery.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-surface-border bg-surface-canvas overflow-hidden flex flex-col"
                    >
                      <div className="relative h-36 bg-slate-200">
                        <img
                          src={item.src}
                          alt={item.alt || `Showroom photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 right-2 flex items-center gap-1.5">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/70 text-white text-[11px] font-bold hover:bg-black/85 transition">
                            {uploading === `showroom-${idx}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{uploading === `showroom-${idx}` ? 'Uploading...' : 'Replace'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const files = e.target.files ? Array.from(e.target.files) : [];
                                e.target.value = '';
                                handleCmsSectionUpload(files, 'showroom', idx);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleDeleteCmsItem('showroom', idx)}
                            className="p-1.5 rounded-lg bg-red-600/90 text-white hover:bg-red-700 transition"
                            title="Delete showroom photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 space-y-2">
                        <input
                          type="text"
                          value={item.alt}
                          onChange={(e) => updateShowroomItem(idx, 'alt', e.target.value)}
                          placeholder="Short photo description..."
                          className={FIELD_XS_CLASS}
                        />
                        <input
                          type="text"
                          required
                          value={item.src}
                          onChange={(e) => updateShowroomItem(idx, 'src', e.target.value)}
                          placeholder="Image URL..."
                          className={FIELD_XS_CLASS}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingCms}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-50 transition shadow-sm"
                >
                  {savingCms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{savingCms ? 'Publishing...' : 'Save Showroom Gallery'}</span>
                </button>
              </div>
            </section>

            {/* 6. Business & Events — Texts & Event Cards */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-brand-action" />
                  <div>
                    <h2 className="font-bold text-base text-ink-primary">
                      6. Business &amp; Events — Texts &amp; Event Cards ({form.businessEvents.items.length})
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Edit the Business &amp; Events heading, subtitle, and add, edit, or delete event photos &amp; texts.
                    </p>
                  </div>
                </div>

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                  {uploading === 'events-add' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploading === 'events-add' ? 'Uploading...' : '+ Upload Event Photo'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const files = e.target.files ? Array.from(e.target.files) : [];
                      e.target.value = '';
                      handleCmsSectionUpload(files, 'events');
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Section Heading
                  </label>
                  <input
                    type="text"
                    required
                    value={form.businessEvents.heading}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        businessEvents: { ...prev.businessEvents, heading: e.target.value },
                      }))
                    }
                    className={`${FIELD_CLASS} font-semibold`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Section Subtitle
                  </label>
                  <input
                    type="text"
                    value={form.businessEvents.subtitle}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        businessEvents: { ...prev.businessEvents, subtitle: e.target.value },
                      }))
                    }
                    className={FIELD_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newEventUrl}
                  onChange={(e) => setNewEventUrl(e.target.value)}
                  placeholder="Or paste event image URL..."
                  className={`sm:col-span-5 ${FIELD_XS_CLASS}`}
                />
                <input
                  type="text"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="Event card caption / description..."
                  className={`sm:col-span-5 ${FIELD_XS_CLASS}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    const url = newEventUrl.trim();
                    if (!url) return;
                    setForm((prev) => ({
                      ...prev,
                      businessEvents: {
                        ...prev.businessEvents,
                        items: [
                          ...prev.businessEvents.items,
                          {
                            title: newEventTitle.trim() || 'Executive business & event space',
                            img: url,
                          },
                        ],
                      },
                    }));
                    setNewEventUrl('');
                    setNewEventTitle('');
                  }}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Card
                </button>
              </div>

              {form.businessEvents.items.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-surface-border text-center text-xs text-ink-muted">
                  No Business &amp; Events cards yet. Upload a photo or add a card above.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {form.businessEvents.items.map((ev, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-surface-border bg-surface-canvas overflow-hidden flex flex-col"
                    >
                      <div className="relative h-36 bg-slate-200">
                        <img
                          src={ev.img}
                          alt={ev.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 right-2 flex items-center gap-1.5">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/70 text-white text-[11px] font-bold hover:bg-black/85 transition">
                            {uploading === `events-${idx}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{uploading === `events-${idx}` ? 'Uploading...' : 'Replace'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const files = e.target.files ? Array.from(e.target.files) : [];
                                e.target.value = '';
                                handleCmsSectionUpload(files, 'events', idx);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleDeleteCmsItem('events', idx)}
                            className="p-1.5 rounded-lg bg-red-600/90 text-white hover:bg-red-700 transition"
                            title="Delete event card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 space-y-2">
                        <textarea
                          rows={2}
                          required
                          value={ev.title}
                          onChange={(e) => updateBusinessEventItem(idx, 'title', e.target.value)}
                          placeholder="Event description text..."
                          className={FIELD_XS_CLASS}
                        />
                        <input
                          type="text"
                          required
                          value={ev.img}
                          onChange={(e) => updateBusinessEventItem(idx, 'img', e.target.value)}
                          placeholder="Image URL..."
                          className={FIELD_XS_CLASS}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={savingCms}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-50 transition shadow-sm"
                >
                  {savingCms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{savingCms ? 'Publishing...' : 'Save Business & Events'}</span>
                </button>
              </div>
            </section>

            {/* 7. Corporate Contact Details, Location & Footer */}
            <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-surface-border pb-3">
                <Phone className="w-5 h-5 text-brand-action" />
                <h2 className="font-bold text-base text-ink-primary">
                  7. Phone Numbers, Office Address &amp; Footer
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Main Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.whatsappNumber}
                    onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-action" /> Head Office Address
                  </label>
                  <input
                    type="text"
                    required
                    value={form.hqLocation}
                    onChange={(e) => setForm({ ...form, hqLocation: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Footer About Description
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={form.footerAbout}
                    onChange={(e) => setForm({ ...form, footerAbout: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Footer Copyright Text
                  </label>
                  <input
                    type="text"
                    required
                    value={form.copyrightText}
                    onChange={(e) => setForm({ ...form, copyrightText: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingCms}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-50 transition shadow-sm"
                >
                  {savingCms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{savingCms ? 'Saving...' : 'Save All Website Changes'}</span>
                </button>
              </div>
            </section>
          </form>

          {/* 8. Per-Branch Contact Details & Location Editor */}
          <form
            onSubmit={handleSaveBranchDetails}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-brand-action" />
                <h2 className="font-bold text-base text-ink-primary">
                  8. Edit Each Branch&apos;s Photos, Phone &amp; Address
                </h2>
              </div>

              <select
                value={selectedBranchId}
                onChange={(e) => {
                  const found = branches.find((b) => b.id === e.target.value);
                  if (found) selectBranch(found);
                }}
                className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-bold bg-surface-card text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.state})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-ink-muted">Branch Name</label>
                <input
                  type="text"
                  required
                  value={branchForm.name}
                  onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-ink-muted">State / City</label>
                <input
                  type="text"
                  required
                  value={branchForm.state}
                  onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-ink-muted">Branch Phone</label>
                <input
                  type="tel"
                  required
                  value={branchForm.phone}
                  onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-ink-muted">Branch Email</label>
                <input
                  type="email"
                  required
                  value={branchForm.email}
                  onChange={(e) => setBranchForm({ ...branchForm, email: e.target.value })}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold uppercase text-ink-muted">
                  Full Branch Location / Street Address
                </label>
                <input
                  type="text"
                  required
                  value={branchForm.address}
                  onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold uppercase text-ink-muted">
                  Branch Public Description
                </label>
                <textarea
                  rows={2}
                  value={branchForm.description}
                  onChange={(e) => setBranchForm({ ...branchForm, description: e.target.value })}
                  className={FIELD_CLASS}
                />
              </div>

              {/* Branch Cover / Hero Image */}
              <div className="sm:col-span-2 pt-3 border-t border-surface-border space-y-3">
                <label className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-brand-action" /> Branch Main Photo
                </label>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-4">
                    <div
                      className="h-32 w-full rounded-xl bg-cover bg-center border border-surface-border bg-brand-navy flex items-center justify-center"
                      style={
                        branchForm.heroImage && branchForm.heroImage.trim() !== '/hero-main.jpg'
                          ? { backgroundImage: `url('${branchForm.heroImage}')` }
                          : undefined
                      }
                    >
                      {!branchForm.heroImage || branchForm.heroImage.trim() === '/hero-main.jpg' ? (
                        <span className="text-[11px] text-white/60">No photo uploaded</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="md:col-span-8 space-y-2.5">
                    <input
                      type="text"
                      value={branchForm.heroImage}
                      onChange={(e) => setBranchForm({ ...branchForm, heroImage: e.target.value })}
                      placeholder="Upload a branch photo or paste https://..."
                      className={FIELD_XS_CLASS}
                    />
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                      {uploading === 'branchHero' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploading === 'branchHero' ? 'Uploading...' : 'Upload Branch Cover Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleBranchImageUpload(e.target.files?.[0], 'branchHero')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Branch Photo Gallery */}
              <div className="sm:col-span-2 pt-3 border-t border-surface-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold uppercase text-ink-muted">
                    Branch Photo Gallery ({branchForm.galleryImages.length} photos)
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition">
                    {uploading === 'branchGallery' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploading === 'branchGallery' ? 'Uploading...' : '+ Upload Gallery Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleBranchImageUpload(e.target.files?.[0], 'branchGallery')}
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newGalleryUrl}
                    onChange={(e) => setNewGalleryUrl(e.target.value)}
                    placeholder="Or paste an image URL to add to gallery..."
                    className="flex-1 px-3 py-2 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newGalleryUrl.trim();
                      if (!clean) return;
                      setBranchForm((prev) => ({
                        ...prev,
                        galleryImages: [...prev.galleryImages, clean],
                      }));
                      setNewGalleryUrl('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold transition"
                  >
                    Add Link
                  </button>
                </div>

                {branchForm.galleryImages.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {branchForm.galleryImages.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl.slice(0, 32)}-${idx}`}
                        className="rounded-xl overflow-hidden border border-surface-border bg-surface-canvas flex flex-col"
                      >
                        <div
                          className="h-24 bg-cover bg-center"
                          style={{ backgroundImage: `url('${imgUrl}')` }}
                        />
                        <div className="p-1.5 flex items-center justify-between gap-1 bg-surface-card">
                          <button
                            type="button"
                            onClick={() =>
                              setBranchForm((prev) => ({ ...prev, heroImage: imgUrl }))
                            }
                            className="text-[10px] font-bold text-brand-action hover:underline"
                          >
                            Make Main
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBranchForm((prev) => ({
                                ...prev,
                                galleryImages: prev.galleryImages.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-red-600 hover:bg-red-50 rounded"
                            title="Remove Photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingBranch || !selectedBranchId}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-action hover:bg-brand-action-hover text-ink-inverse text-xs font-bold disabled:opacity-50 transition shadow-sm"
            >
              {savingBranch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{savingBranch ? 'Saving Branch...' : 'Save Branch Images, Contact & Location'}</span>
            </button>
          </form>
        </div>
      )}
      {feedback && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md p-4 rounded-2xl text-xs font-semibold border shadow-2xl flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950 border-emerald-700 text-white'
              : 'bg-red-950 border-red-700 text-white'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
              feedback.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
            }`}
          />
          <span className="flex-1 leading-relaxed">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="text-white/70 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </DashboardShell>
  );
}
