import {
  GuidanceCard,
  DistrictPriorPack,
  DistrictManifest,
  type DistrictManifestEntry,
} from '@72saat/contracts';

/**
 * Data loaders — Phase 1 ships data in /public/data/ (copied from monorepo
 * /data/ at build time via vite-plugin-static-copy). All loaders Zod-validate
 * at the edge and return typed objects or null on failure.
 *
 * Resiliency rule: if a file is missing (the M3 data agent may still be
 * writing it), return null — callers render a "Kart henüz hazırlanmadı"
 * empty state, never crash the app.
 */

const MISSING_CARD_IDS = new Set<string>();

export async function loadGuidanceCard(id: string): Promise<GuidanceCard | null> {
  try {
    const res = await fetch(`/data/guidance/cards/${id}.json`);
    if (!res.ok) {
      MISSING_CARD_IDS.add(id);
      return null;
    }
    const raw: unknown = await res.json();
    const parsed = GuidanceCard.safeParse(raw);
    if (!parsed.success) {
      console.warn(`[loadGuidanceCard] ${id} failed Zod validation`, parsed.error);
      return null;
    }
    return parsed.data;
  } catch (err) {
    console.warn(`[loadGuidanceCard] ${id} fetch error`, err);
    return null;
  }
}

export async function loadDistrictManifest(): Promise<DistrictManifest | null> {
  try {
    const res = await fetch('/data/priors/district_manifest.json');
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    const parsed = DistrictManifest.safeParse(raw);
    if (!parsed.success) {
      console.warn('[loadDistrictManifest] validation failed', parsed.error);
      return null;
    }
    return parsed.data;
  } catch (err) {
    console.warn('[loadDistrictManifest] fetch error', err);
    return null;
  }
}

export async function loadDistrictPrior(slug: string): Promise<DistrictPriorPack | null> {
  try {
    const res = await fetch(`/data/priors/districts/${slug}.json`);
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    const parsed = DistrictPriorPack.safeParse(raw);
    if (!parsed.success) {
      console.warn(`[loadDistrictPrior] ${slug} validation failed`, parsed.error);
      return null;
    }
    return parsed.data;
  } catch (err) {
    console.warn(`[loadDistrictPrior] ${slug} fetch error`, err);
    return null;
  }
}

/**
 * Fetch a policy YAML as raw text. Phase 1 only displays it in settings; we
 * don't parse YAML in the browser bundle yet (keep deps small).
 */
export async function loadPolicyText(name: string): Promise<string | null> {
  try {
    const res = await fetch(`/data/policies/${name}.yaml`);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export function isMissingCard(id: string): boolean {
  return MISSING_CARD_IDS.has(id);
}

export type DistrictOption = DistrictManifestEntry;
