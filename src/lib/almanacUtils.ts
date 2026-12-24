import type {
  AlmanacData,
  BusinessSector,
  CityProfile,
  DossierFile,
  EntityKind,
  EraDefinition,
  InstitutionCategory,
  SiteCategory,
  UnfiledReference,
  Ward,
} from '../types/soundings';

export function normalizeKey(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function toSlug(input: string): string {
  return (
    input
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  );
}

export function getTotalPopulation(almanac: AlmanacData): number {
  return almanac.wards
    .filter((w) => !w.archived)
    .reduce((sum, w) => sum + (Number(w.population) || 0), 0);
}

export function resolveToken(
  tokenExpr: string,
  almanac: AlmanacData
): { resolved: string; found: boolean } {
  const parts = tokenExpr.trim().split('.');
  if (parts.length < 2) {
    return { resolved: `{{${tokenExpr}}}`, found: false };
  }

  const [scope, second, third] = parts;

  if (scope === 'city') {
    const totalPop = getTotalPopulation(almanac);
    switch (second) {
      case 'total_population':
        return { resolved: totalPop.toLocaleString(), found: true };
      case 'ward_count':
        return { resolved: String(almanac.wards.length), found: true };
      case 'institution_count':
        return { resolved: String(almanac.institutions.length), found: true };
      case 'business_count':
        return { resolved: String((almanac.businesses || []).length), found: true };
      case 'site_count':
        return { resolved: String((almanac.sites || []).length), found: true };
      case 'founded_year':
        return { resolved: String(almanac.city.foundedYear), found: true };
      case 'name':
        return { resolved: almanac.city.name, found: true };
      default:
        return { resolved: `{{${tokenExpr}}}`, found: false };
    }
  }

  if (scope === 'ward' && third) {
    const ward = almanac.wards.find((w) => w.id === second);
    if (!ward) return { resolved: `{{${tokenExpr}}}`, found: false };
    switch (third) {
      case 'population':
        return { resolved: ward.population.toLocaleString(), found: true };
      case 'median_rent':
        return { resolved: ward.medianRent.toLocaleString(), found: true };
      case 'founded_year':
        return { resolved: String(ward.foundedYear), found: true };
      case 'area_sq_mi':
        return { resolved: String(ward.areaSqMi), found: true };
      case 'zoning':
        return { resolved: ward.zoning, found: true };
      case 'name':
        return { resolved: ward.name, found: true };
      case 'historical_peak_population':
        return {
          resolved: ward.historicalPeakPopulation
            ? ward.historicalPeakPopulation.toLocaleString()
            : 'N/A',
          found: true,
        };
      default:
        return { resolved: `{{${tokenExpr}}}`, found: false };
    }
  }

  if (scope === 'institution' && third) {
    const inst = almanac.institutions.find((i) => i.id === second);
    if (!inst) return { resolved: `{{${tokenExpr}}}`, found: false };
    switch (third) {
      case 'staff_count':
        return { resolved: inst.staffCount.toLocaleString(), found: true };
      case 'annual_budget':
        return { resolved: inst.annualBudget.toLocaleString(), found: true };
      case 'founded_year':
        return { resolved: String(inst.foundedYear), found: true };
      case 'status':
        return { resolved: inst.status, found: true };
      case 'name':
        return { resolved: inst.name, found: true };
      case 'address':
        return { resolved: inst.address, found: true };
      default:
        return { resolved: `{{${tokenExpr}}}`, found: false };
    }
  }

  if (scope === 'business' && third) {
    const biz = (almanac.businesses || []).find((b) => b.id === second);
    if (!biz) return { resolved: `{{${tokenExpr}}}`, found: false };
    switch (third) {
      case 'status':
        return { resolved: biz.status, found: true };
      case 'employees':
        return { resolved: biz.employees != null ? biz.employees.toLocaleString() : '0', found: true };
      case 'opened_year':
        return { resolved: biz.openedYear != null ? String(biz.openedYear) : '—', found: true };
      case 'closed_year':
        return { resolved: biz.closedYear != null ? String(biz.closedYear) : '—', found: true };
      case 'owner':
        return { resolved: biz.owner || '—', found: true };
      case 'former_use':
        return { resolved: biz.formerUse || '—', found: true };
      case 'sector':
        return { resolved: biz.sector, found: true };
      case 'name':
        return { resolved: biz.name, found: true };
      default:
        return { resolved: `{{${tokenExpr}}}`, found: false };
    }
  }

  if (scope === 'site' && third) {
    const site = (almanac.sites || []).find((s) => s.id === second);
    if (!site) return { resolved: `{{${tokenExpr}}}`, found: false };
    switch (third) {
      case 'category':
        return { resolved: site.category, found: true };
      case 'year_built':
        return { resolved: site.yearBuilt != null ? String(site.yearBuilt) : '—', found: true };
      case 'significance':
        return { resolved: site.significance || '—', found: true };
      case 'name':
        return { resolved: site.name, found: true };
      default:
        return { resolved: `{{${tokenExpr}}}`, found: false };
    }
  }

  return { resolved: `{{${tokenExpr}}}`, found: false };
}

export interface EntityIndexEntry {
  id: string;
  name: string;
  type: EntityKind;
}

export function getAllEntities(almanac: AlmanacData): EntityIndexEntry[] {
  return [
    ...almanac.wards.map((w) => ({ id: w.id, name: w.name, type: 'ward' as const })),
    ...almanac.institutions.map((i) => ({ id: i.id, name: i.name, type: 'institution' as const })),
    ...(almanac.businesses || []).map((b) => ({
      id: b.id,
      name: b.name,
      type: 'business' as const,
    })),
    ...(almanac.sites || []).map((s) => ({
      id: s.id,
      name: s.name,
      type: 'site' as const,
    })),
    ...(almanac.stubs || []).map((s) => ({ id: s.id, name: s.name, type: 'stub' as const })),
  ];
}

export type MentionResolution =
  | { found: true; id: string; type: EntityKind; name: string }
  | { found: false; token: string; normalizedId: string };

export function resolveMention(rawToken: string, almanac: AlmanacData): MentionResolution {
  const normToken = normalizeKey(rawToken);
  const entities = getAllEntities(almanac);

  // 1. Exact ID or exact normalized name
  for (const e of entities) {
    if (normalizeKey(e.id) === normToken || normalizeKey(e.name) === normToken) {
      return { found: true, id: e.id, type: e.type, name: e.name };
    }
  }

  // 2. Unique prefix match for CamelCase shorthand like @HarborviewHigh
  if (normToken.length >= 6) {
    const prefixMatches = entities.filter(
      (e) => normalizeKey(e.id).startsWith(normToken) || normalizeKey(e.name).startsWith(normToken)
    );
    if (prefixMatches.length === 1) {
      const m = prefixMatches[0];
      return { found: true, id: m.id, type: m.type, name: m.name };
    }
  }

  return {
    found: false,
    token: rawToken,
    normalizedId: toSlug(rawToken),
  };
}

export function extractMentionsFromBody(body: string): string[] {
  const results: string[] = [];
  const regex = /(^|[\s([{"'—–-])@([A-Za-z0-9][A-Za-z0-9_-]{1,63})/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    results.push(match[2]);
  }
  return results;
}

export interface BacklinkItem {
  sourceId: string;
  sourceName: string;
  sourceType: EntityKind;
}

export function computeLinksAndUnfiled(
  almanac: AlmanacData,
  dossiers: Record<string, DossierFile>
): {
  backlinks: Record<string, BacklinkItem[]>;
  unfiled: UnfiledReference[];
} {
  const entities = getAllEntities(almanac);
  const entityMap = new Map(entities.map((e) => [e.id, e]));
  const backlinks: Record<string, BacklinkItem[]> = {};
  const unfiledMap = new Map<string, UnfiledReference>();

  for (const dossier of Object.values(dossiers)) {
    const sourceEntity = entityMap.get(dossier.id);
    const sourceName = sourceEntity?.name || dossier.id;
    const sourceType: EntityKind = sourceEntity?.type || dossier.frontmatter.type;
    const mentions = extractMentionsFromBody(dossier.body);
    const seenTargetsForSource = new Set<string>();

    for (const token of mentions) {
      const res = resolveMention(token, almanac);
      if (res.found) {
        if (res.id === dossier.id || seenTargetsForSource.has(res.id)) continue;
        seenTargetsForSource.add(res.id);
        if (!backlinks[res.id]) backlinks[res.id] = [];
        backlinks[res.id].push({
          sourceId: dossier.id,
          sourceName,
          sourceType,
        });
      } else {
        const existing = unfiledMap.get(res.normalizedId);
        if (existing) {
          if (!existing.mentionedInIds.includes(dossier.id)) {
            existing.mentionedInIds.push(dossier.id);
          }
        } else {
          unfiledMap.set(res.normalizedId, {
            token: res.token,
            normalizedId: res.normalizedId,
            mentionedInIds: [dossier.id],
          });
        }
      }
    }
  }

  return {
    backlinks,
    unfiled: Array.from(unfiledMap.values()).sort((a, b) => a.token.localeCompare(b.token)),
  };
}

export function computeMarginalia(
  entityId: string,
  entityType: EntityKind,
  almanac: AlmanacData
): string[] {
  const notes: string[] = [];

  if (entityType === 'ward') {
    const ward = almanac.wards.find((w) => w.id === entityId);
    if (!ward) return notes;

    if (
      ward.historicalPeakPopulation &&
      ward.historicalPeakPopulation > ward.population * 1.15
    ) {
      const dropPct = Math.round(
        ((ward.historicalPeakPopulation - ward.population) / ward.historicalPeakPopulation) * 100
      );
      notes.push(
        `Population sits ${dropPct}% below its ${ward.historicalPeakYear ?? 'historical'} peak (${ward.historicalPeakPopulation.toLocaleString()} → ${ward.population.toLocaleString()}).`
      );
    } else if (ward.snapshots?.['1965']?.population) {
      const p65 = ward.snapshots['1965'].population;
      if (p65 > 0 && Math.abs(ward.population - p65) / p65 >= 0.15) {
        const pct = Math.round(((ward.population - p65) / p65) * 100);
        const sign = pct > 0 ? '+' : '';
        notes.push(
          `Ward population shifted ${sign}${pct}% since the 1965 snapshot (${p65.toLocaleString()} → ${ward.population.toLocaleString()}).`
        );
      }
    }

    const wardInstitutions = almanac.institutions.filter((i) => i.wardId === ward.id);
    if (wardInstitutions.length === 0) {
      notes.push(`Zero institutions are currently logged in ${ward.name}.`);
    }

    if (almanac.wards.length > 1 && ward.medianRent > 0) {
      const avgRent =
        almanac.wards.reduce((sum, w) => sum + w.medianRent, 0) / almanac.wards.length;
      if (avgRent > 0 && Math.abs(ward.medianRent - avgRent) / avgRent >= 0.22) {
        const dir = ward.medianRent > avgRent ? 'above' : 'below';
        notes.push(
          `Median rent ($${ward.medianRent.toLocaleString()}) diverges noticeably ${dir} the citywide ward average ($${Math.round(avgRent).toLocaleString()}).`
        );
      }
    }
  } else if (entityType === 'institution') {
    const inst = almanac.institutions.find((i) => i.id === entityId);
    if (!inst) return notes;

    if (inst.staffCount === 0) {
      notes.push(`Staff headcount is currently logged as 0.`);
    }
    if (inst.annualBudget === 0) {
      notes.push(`Annual operating budget is currently logged as $0.`);
    }
    if (inst.status === 'Defunct') {
      notes.push(`Marked defunct — consider recording its closure on the city timeline.`);
    }
  } else if (entityType === 'business') {
    const biz = (almanac.businesses || []).find((b) => b.id === entityId);
    if (!biz) return notes;
    if (biz.status === 'closed' && biz.closedYear) {
      notes.push(`Closed in ${biz.closedYear}${biz.formerUse ? ` (${biz.formerUse})` : ''}.`);
    } else if (biz.status === 'vacant') {
      notes.push(`Currently marked vacant — candidate for adaptive reuse or new tenant.`);
    }
    if (!biz.employees) {
      notes.push(`Employee headcount is not logged yet.`);
    }
  } else if (entityType === 'stub') {
    notes.push(`Filed from an unlinked @mention; expand into a full record or leave as a desk stub.`);
  }

  return notes;
}

export interface RealismMetric {
  category: InstitutionCategory | 'dining' | 'major_employer';
  label: string;
  actual: number;
  expectedMin: number;
  expectedMax: number;
  ruleOfThumb: string;
  status: 'within' | 'below' | 'above';
}

export function computeRealismBaselines(almanac: AlmanacData): RealismMetric[] {
  const pop = getTotalPopulation(almanac);
  const activeInst = almanac.institutions.filter((i) => i.status !== 'Defunct');
  const operatingBiz = (almanac.businesses || []).filter((b) => b.status === 'operating');

  const countFor = (cat: RealismMetric['category']): number => {
    if (cat === 'grocery_store') {
      return (
        activeInst.filter((i) => i.category === 'grocery_store').length +
        operatingBiz.filter((b) => b.sector === 'grocery').length
      );
    }
    if (cat === 'dining') {
      return operatingBiz.filter((b) => b.sector === 'dining').length;
    }
    if (cat === 'major_employer') {
      return (
        activeInst.filter((i) => i.staffCount >= 50).length +
        operatingBiz.filter((b) => (b.employees || 0) >= 50).length
      );
    }
    return activeInst.filter((i) => i.category === cat).length;
  };

  const specs: {
    category: RealismMetric['category'];
    label: string;
    perMin: number;
    perMax: number;
    threshold: number;
    ruleOfThumb: string;
  }[] = [
    {
      category: 'school',
      label: 'Public Schools',
      perMin: 5500,
      perMax: 3500,
      threshold: 800,
      ruleOfThumb: '~1 per 3,500–5,500 residents',
    },
    {
      category: 'fire_station',
      label: 'Fire Stations',
      perMin: 15000,
      perMax: 10000,
      threshold: 1500,
      ruleOfThumb: '~1 per 10,000–15,000 residents',
    },
    {
      category: 'police_precinct',
      label: 'Police Precincts',
      perMin: 28000,
      perMax: 18000,
      threshold: 2500,
      ruleOfThumb: '~1 per 18,000–28,000 residents',
    },
    {
      category: 'grocery_store',
      label: 'Grocery Stores',
      perMin: 10000,
      perMax: 6000,
      threshold: 1200,
      ruleOfThumb: '~1 per 6,000–10,000 residents',
    },
    {
      category: 'dining',
      label: 'Dining & Taverns',
      perMin: 3500,
      perMax: 1800,
      threshold: 800,
      ruleOfThumb: '~1 per 1,800–3,500 residents',
    },
    {
      category: 'library',
      label: 'Public Libraries',
      perMin: 20000,
      perMax: 12000,
      threshold: 2000,
      ruleOfThumb: '~1 per 12,000–20,000 residents',
    },
    {
      category: 'hospital',
      label: 'Hospitals & Clinics',
      perMin: 45000,
      perMax: 25000,
      threshold: 25000,
      ruleOfThumb: '~1 per 25,000–45,000 residents',
    },
    {
      category: 'major_employer',
      label: 'Major Employers (50+ staff)',
      perMin: 20000,
      perMax: 10000,
      threshold: 5000,
      ruleOfThumb: '~1 per 10,000–20,000 residents',
    },
  ];

  return specs.map((s) => {
    const actual = countFor(s.category);
    const expectedMin = pop >= s.threshold ? Math.max(1, Math.floor(pop / s.perMin)) : 0;
    const expectedMax = pop >= 500 ? Math.max(expectedMin, Math.ceil(pop / s.perMax)) : 0;
    const status: RealismMetric['status'] =
      actual < expectedMin ? 'below' : actual > expectedMax ? 'above' : 'within';
    return {
      category: s.category,
      label: s.label,
      actual,
      expectedMin,
      expectedMax,
      ruleOfThumb: s.ruleOfThumb,
      status,
    };
  });
}

export const SECTOR_LABELS: Record<BusinessSector, string> = {
  retail: 'Retail',
  dining: 'Dining',
  industrial: 'Industrial',
  maritime: 'Maritime',
  services: 'Services',
  grocery: 'Grocery',
  healthcare: 'Healthcare',
  other: 'Other',
};

export const SITE_CATEGORY_LABELS: Record<SiteCategory, string> = {
  residence: 'Residence / House',
  landmark: 'Historic Landmark',
  ruin: 'Ruin / Former Site',
  natural: 'Natural Feature',
  civic_site: 'Civic / Memorial',
  other: 'Other Site',
};

export const CATEGORY_LABELS: Record<InstitutionCategory, string> = {
  school: 'Public School',
  fire_station: 'Fire Station',
  police_precinct: 'Police Precinct',
  grocery_store: 'Grocery Store',
  library: 'Library',
  hospital: 'Hospital / Clinic',
  civic: 'Civic Hall',
  other: 'Other',
};

export const DOSSIER_SCRAPS: { id: string; label: string; template: string }[] = [
  {
    id: 'hearing',
    label: 'Public Hearing Excerpt',
    template: `\n\n> **Public Hearing Excerpt — Municipal Planning Board**\n> *Speaker:* [Name, Ward]\n> "We've raised the drainage and curb-cut issue three winters running..."\n`,
  },
  {
    id: 'clipping',
    label: 'Local Paper Clipping',
    template: `\n\n> **Evening Ledger Clipping (Undated)**\n> *Headline:* [Short wire headline]\n> *Summary:* Brief two-sentence dispatch from the neighborhood beat.\n`,
  },
  {
    id: 'notice',
    label: 'Notice Board Item',
    template: `\n\n> **Notice Board Posting**\n> *Posted at:* [Location] · *Effective:* [Date]\n> Notice of meeting / seasonal schedule / civic announcement.\n`,
  },
  {
    id: 'freeform',
    label: 'Freeform Note',
    template: `\n\n### Field Note (${new Date().toISOString().slice(0, 10)})\n- \n`,
  },
];


export const DEFAULT_ERAS: EraDefinition[] = [
  { id: '1920', label: '1920', year: 1920 },
  { id: '1965', label: '1965', year: 1965 },
  { id: '2000', label: '2000', year: 2000 },
  { id: '2026', label: '2026 — Current', year: 2026, isCurrent: true },
];

export function getEras(almanac: AlmanacData): EraDefinition[] {
  return almanac.eras && almanac.eras.length > 0 ? almanac.eras : DEFAULT_ERAS;
}

export function getCurrentEraId(almanac: AlmanacData): string {
  const eras = getEras(almanac);
  return eras.find((e) => e.isCurrent)?.id || eras[eras.length - 1].id;
}

export function getWardPopulationForEra(
  ward: Ward,
  eraId: string,
  almanac: AlmanacData
): { population: number; isSnapshot: boolean; unrecorded?: boolean } {
  const eras = getEras(almanac);
  const currentId = getCurrentEraId(almanac);
  if (eraId === currentId) {
    return { population: ward.population, isSnapshot: false };
  }
  const snapPop = ward.snapshots?.[eraId]?.population;
  if (typeof snapPop === 'number') {
    return { population: snapPop, isSnapshot: true };
  }
  const eraObj = eras.find((e) => e.id === eraId);
  if (eraObj && eraObj.year < ward.foundedYear) {
    return { population: 0, isSnapshot: false, unrecorded: true };
  }
  return { population: ward.population, isSnapshot: false };
}

export function getTotalPopulationForEra(almanac: AlmanacData, eraId: string): number {
  return almanac.wards
    .filter((w) => !w.archived)
    .reduce((sum, w) => sum + getWardPopulationForEra(w, eraId, almanac).population, 0);
}

export function getWardEraDelta(
  ward: Ward,
  eraId: string,
  almanac: AlmanacData
): { label: string; pct: number } | null {
  const currentId = getCurrentEraId(almanac);
  if (eraId !== currentId) {
    const snapPop = ward.snapshots?.[eraId]?.population;
    if (typeof snapPop !== 'number' || snapPop <= 0) return null;
    const pct = Math.round(((ward.population - snapPop) / snapPop) * 100);
    if (pct === 0) return null;
    const sign = pct > 0 ? '+' : '';
    return { label: `${sign}${pct}% to current`, pct };
  }
  // In current era, compare against earliest/1965 snapshot if available
  const refEraId = ward.snapshots?.['1965']?.population
    ? '1965'
    : Object.keys(ward.snapshots || {})[0];
  if (!refEraId) return null;
  const refPop = ward.snapshots?.[refEraId]?.population;
  if (typeof refPop !== 'number' || refPop <= 0) return null;
  const pct = Math.round(((ward.population - refPop) / refPop) * 100);
  if (Math.abs(pct) < 5) return null;
  const sign = pct > 0 ? '+' : '';
  return { label: `${sign}${pct}% since ${refEraId}`, pct };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function buildStandaloneDossierMarkdown(
  entityId: string,
  entityType: EntityKind,
  body: string,
  almanac: AlmanacData,
  keepRawTokens: boolean
): string {
  const ward = entityType === 'ward' ? almanac.wards.find((w) => w.id === entityId) : undefined;
  const inst =
    entityType === 'institution'
      ? almanac.institutions.find((i) => i.id === entityId)
      : undefined;
  const biz =
    entityType === 'business'
      ? (almanac.businesses || []).find((b) => b.id === entityId)
      : undefined;
  const site =
    entityType === 'site'
      ? (almanac.sites || []).find((s) => s.id === entityId)
      : undefined;
  const stub =
    entityType === 'stub'
      ? (almanac.stubs || []).find((s) => s.id === entityId)
      : undefined;

  const title = ward?.name || inst?.name || biz?.name || site?.name || stub?.name || entityId;
  const updated = new Date().toISOString().slice(0, 10);

  const factsLines: string[] = [
    `---`,
    `title: "${title}"`,
    `id: ${entityId}`,
    `type: ${entityType}`,
    `city: "${almanac.city.name}${almanac.city.stateOrRegion ? `, ${almanac.city.stateOrRegion}` : ''}"`,
    `updated: ${updated}`,
  ];

  if (ward) {
    factsLines.push(`population: ${ward.population}`);
    factsLines.push(`median_rent: ${ward.medianRent}`);
    factsLines.push(`founded_year: ${ward.foundedYear}`);
    factsLines.push(`zoning: "${ward.zoning}"`);
    factsLines.push(`area_sq_mi: ${ward.areaSqMi}`);
  } else if (inst) {
    factsLines.push(`category: ${inst.category}`);
    factsLines.push(`ward_id: ${inst.wardId}`);
    factsLines.push(`status: ${inst.status}`);
    factsLines.push(`staff_count: ${inst.staffCount}`);
    factsLines.push(`annual_budget: ${inst.annualBudget}`);
    factsLines.push(`founded_year: ${inst.foundedYear}`);
  } else if (biz) {
    factsLines.push(`sector: ${biz.sector}`);
    factsLines.push(`ward_id: ${biz.wardId}`);
    factsLines.push(`status: ${biz.status}`);
    if (biz.openedYear != null) factsLines.push(`opened_year: ${biz.openedYear}`);
    if (biz.closedYear != null) factsLines.push(`closed_year: ${biz.closedYear}`);
    if (biz.employees != null) factsLines.push(`employees: ${biz.employees}`);
    if (biz.owner) factsLines.push(`owner: "${biz.owner}"`);
  } else if (site) {
    factsLines.push(`category: ${site.category}`);
    factsLines.push(`ward_id: ${site.wardId}`);
    if (site.yearBuilt != null) factsLines.push(`year_built: ${site.yearBuilt}`);
    if (site.significance) factsLines.push(`significance: "${site.significance}"`);
  }
  factsLines.push(`---`, ``);

  let processed = body;
  if (!keepRawTokens) {
    processed = processed.replace(/\{\{([^{}]+)\}\}/g, (_m, expr: string) => {
      return resolveToken(expr, almanac).resolved;
    });
  }

  // Flatten @mentions to readable plain text
  processed = processed.replace(
    /(^|[\s([{"'—–-])@([A-Za-z0-9][A-Za-z0-9_-]{1,63})/g,
    (_m, lead: string, token: string) => {
      const res = resolveMention(token, almanac);
      return `${lead}${res.found ? res.name : token.replace(/([a-z0-9])([A-Z])/g, '$1 $2')}`;
    }
  );

  const notesBlock =
    ward?.notes || inst?.notes || biz?.notes || site?.notes || stub?.notes || '';
  const notesPrefix = notesBlock.trim()
    ? `## General Notes\n\n${notesBlock.trim()}\n\n---\n\n`
    : '';

  return `${factsLines.join('\n')}${notesPrefix}${processed.trim()}\n`;
}

export function buildCitySummaryMarkdown(almanac: AlmanacData): string {
  const totalPop = getTotalPopulation(almanac);
  const lines: string[] = [
    `# ${almanac.city.name}${almanac.city.stateOrRegion ? `, ${almanac.city.stateOrRegion}` : ''} — Municipal Briefing`,
    ``,
    `- **Founded:** ${almanac.city.foundedYear}`,
    `- **Total Population:** ${totalPop.toLocaleString()}`,
    `- **Wards:** ${almanac.wards.length}`,
    `- **Institutions:** ${almanac.institutions.length}`,
    `- **Timeline Events:** ${almanac.timeline.length}`,
    ``,
    almanac.city.notes ? `${almanac.city.notes}\n` : '',
    `## Wards`,
    ...almanac.wards.map(
      (w) =>
        `- **${w.name}** (\`${w.id}\`): Pop. ${w.population.toLocaleString()} · Median Rent $${w.medianRent.toLocaleString()} · ${w.zoning}`
    ),
    ``,
    `## Institutions`,
    ...almanac.institutions.map(
      (i) =>
        `- **${i.name}** (\`${i.category}\`, ${i.status}): Ward \`${i.wardId}\` · Staff ${i.staffCount} · Est. ${i.foundedYear}`
    ),
    ``,
    `## Timeline`,
    ...[...almanac.timeline]
      .sort((a, b) => a.year - b.year)
      .map((e) => `- **${e.year}** — ${e.title}${e.summary ? `: ${e.summary}` : ''}`),
    ``,
  ];
  return lines.join('\n');
}


export const CITY_PROFILE_LABELS: Record<CityProfile, string> = {
  standard: 'Standard Municipality',
  coastal_port: 'Coastal / Working Port',
  college_town: 'College / University Town',
  suburban: 'Suburban Bedroom Community',
  seasonal_resort: 'Seasonal Resort',
};

export interface SettlementTier {
  id: 'village' | 'small_town' | 'small_city' | 'mid_city' | 'metro';
  label: string;
  rangeLabel: string;
}

export type AuditStatus = 'IN RANGE' | 'LOW' | 'HIGH' | 'N/A FOR TIER';

export type AuditQuickAdd =
  | 'school'
  | 'fire_station'
  | 'police_precinct'
  | 'library'
  | 'civic'
  | 'hospital'
  | 'grocery'
  | 'dining'
  | 'retail'
  | 'maritime'
  | 'major_employer'
  | 'map_road'
  | 'map_transit';

export interface AuditRow {
  id: string;
  label: string;
  expectedMin: number;
  expectedMax: number;
  actual: number;
  status: AuditStatus;
  quickAdd?: AuditQuickAdd;
}

export interface AuditSection {
  id: string;
  title: string;
  rows: AuditRow[];
}

export interface MunicipalAudit {
  tier: SettlementTier;
  profile: CityProfile;
  totalPopulation: number;
  sections: AuditSection[];
  nudges: string[];
}

export function classifySettlementTier(pop: number): SettlementTier {
  if (pop < 2500) return { id: 'village', label: 'Village', rangeLabel: '< 2,500' };
  if (pop < 12000) return { id: 'small_town', label: 'Small Town', rangeLabel: '2,500 – 12,000' };
  if (pop < 45000) return { id: 'small_city', label: 'Small City', rangeLabel: '12,000 – 45,000' };
  if (pop < 150000) {
    return { id: 'mid_city', label: 'Mid-Size City', rangeLabel: '45,000 – 150,000' };
  }
  return { id: 'metro', label: 'Bustling City / Metro', rangeLabel: '150,000+' };
}

export function computeMunicipalAudit(almanac: AlmanacData, eraId: string): MunicipalAudit {
  const pop = getTotalPopulationForEra(almanac, eraId);
  const tier = classifySettlementTier(pop);
  const profile: CityProfile = almanac.city.profile || 'standard';

  const eras = getEras(almanac);
  const activeEraObj = eras.find((e) => e.id === eraId);
  const eraYear = activeEraObj && !activeEraObj.isCurrent ? activeEraObj.year : null;

  const activeInst = almanac.institutions.filter((i) => {
    if (i.archived || i.status === 'Defunct') return false;
    if (eraYear !== null && i.foundedYear > eraYear) return false;
    return true;
  });

  const operatingBiz = (almanac.businesses || []).filter((b) => {
    if (b.archived) return false;
    if (eraYear !== null) {
      if (b.openedYear != null && eraYear < b.openedYear) return false;
      if (b.closedYear != null && eraYear >= b.closedYear) return false;
      return b.status !== 'vacant';
    }
    return b.status === 'operating';
  });

  const makeRow = (
    id: string,
    label: string,
    actual: number,
    expectedMin: number,
    expectedMax: number,
    naForTier = false,
    quickAdd?: AuditQuickAdd
  ): AuditRow => {
    if (naForTier) {
      return { id, label, expectedMin: 0, expectedMax: 0, actual, status: 'N/A FOR TIER', quickAdd };
    }
    const status: AuditStatus =
      actual < expectedMin ? 'LOW' : actual > expectedMax ? 'HIGH' : 'IN RANGE';
    return { id, label, expectedMin, expectedMax, actual, status, quickAdd };
  };

  const countInst = (cat: InstitutionCategory) =>
    activeInst.filter((i) => i.category === cat).length;

  // 1. Public Safety & Emergency
  const fireMin = pop >= 1200 ? Math.max(1, Math.floor(pop / 16000)) : 0;
  const fireMax = pop >= 500 ? Math.max(fireMin, Math.ceil(pop / 9500)) : 1;
  const policeMin = pop >= 2500 ? Math.max(1, Math.floor(pop / 28000)) : 0;
  const policeMax = pop >= 1500 ? Math.max(policeMin, Math.ceil(pop / 16000)) : 1;

  const safetyRows: AuditRow[] = [
    makeRow(
      'fire',
      'Fire & Harbor Rescue Stations',
      countInst('fire_station'),
      fireMin + (profile === 'coastal_port' && pop >= 8000 ? 0 : 0),
      fireMax + (profile === 'coastal_port' ? 1 : 0),
      false,
      'fire_station'
    ),
    makeRow(
      'police',
      'Police Precincts',
      countInst('police_precinct'),
      policeMin,
      policeMax,
      tier.id === 'village',
      'police_precinct'
    ),
  ];

  // 2. Education & Civic
  const schoolMin = pop >= 800 ? Math.max(1, Math.floor(pop / 6000)) : 0;
  const schoolMax = pop >= 500 ? Math.max(schoolMin, Math.ceil(pop / 3200)) : 1;
  const libMin = pop >= 2500 ? Math.max(1, Math.floor(pop / 22000)) : 0;
  const libMax =
    pop >= 1200
      ? Math.max(libMin, Math.ceil(pop / (profile === 'college_town' ? 10000 : 13000)))
      : 1;
  const parksCount = almanac.geography?.parks?.length || 0;
  const parkMin = pop >= 1500 ? Math.max(1, Math.floor(pop / 18000)) : 0;
  const parkMax = Math.max(parkMin + 1, Math.ceil(pop / 6000));

  const civicRows: AuditRow[] = [
    makeRow('schools', 'Public Schools', countInst('school'), schoolMin, schoolMax, false, 'school'),
    makeRow('libraries', 'Public Libraries', countInst('library'), libMin, libMax, false, 'library'),
    makeRow('parks', 'Parks & Town Commons', parksCount, parkMin, parkMax),
    makeRow(
      'civic',
      'Municipal / Civic Offices',
      countInst('civic'),
      tier.id === 'village' ? 0 : 1,
      Math.max(1, Math.ceil(pop / 25000)),
      false,
      'civic'
    ),
  ];

  // 3. Commercial & Essentials
  const groceryCount =
    countInst('grocery_store') + operatingBiz.filter((b) => b.sector === 'grocery').length;
  const diningCount = operatingBiz.filter((b) => b.sector === 'dining').length;
  const retailCount = operatingBiz.filter((b) =>
    ['retail', 'services', 'maritime', 'other'].includes(b.sector)
  ).length;
  const majorEmpCount =
    activeInst.filter((i) => i.staffCount >= 50).length +
    operatingBiz.filter((b) => (b.employees || 0) >= 50).length;

  const diningDivMin =
    profile === 'college_town' || profile === 'seasonal_resort' ? 3000 : 6000;
  const diningDivMax =
    profile === 'college_town' || profile === 'seasonal_resort' ? 1200 : 2200;

  const commercialRows: AuditRow[] = [
    makeRow(
      'grocery',
      'Grocery Stores & Co-ops',
      groceryCount,
      pop >= 1500 ? Math.max(1, Math.floor(pop / 12000)) : 0,
      Math.max(1, Math.ceil(pop / 6000)),
      false,
      'grocery'
    ),
    makeRow(
      'dining',
      'Dining, Diners & Taverns',
      diningCount,
      pop >= 1000 ? Math.max(1, Math.floor(pop / diningDivMin)) : 0,
      Math.max(1, Math.ceil(pop / diningDivMax)),
      false,
      'dining'
    ),
    makeRow(
      'retail',
      profile === 'coastal_port'
        ? 'Retail, Services & Marine Supply'
        : 'Retail & Local Services',
      retailCount,
      pop >= 1200 ? Math.max(1, Math.floor(pop / 12000)) : 0,
      Math.max(2, Math.ceil(pop / 4000)),
      false,
      profile === 'coastal_port' ? 'maritime' : 'retail'
    ),
    makeRow(
      'major_emp',
      'Major Employers (50+ staff)',
      majorEmpCount,
      pop >= 5000 ? Math.max(1, Math.floor(pop / 24000)) : 0,
      Math.max(1, Math.ceil(pop / 10000)),
      tier.id === 'village',
      'major_employer'
    ),
  ];

  // 4. Healthcare
  const hospCount =
    countInst('hospital') + operatingBiz.filter((b) => b.sector === 'healthcare').length;
  const hospNA = tier.id === 'village';
  const hospMin = tier.id === 'mid_city' || tier.id === 'metro' ? Math.max(1, Math.floor(pop / 65000)) : 0;
  const hospMax = Math.max(1, Math.ceil(pop / 25000));

  const healthRows: AuditRow[] = [
    makeRow(
      'healthcare',
      tier.id === 'small_town' || tier.id === 'small_city'
        ? 'Clinics / Urgent Care'
        : 'Hospitals & Medical Centers',
      hospCount,
      hospMin,
      hospMax,
      hospNA,
      'hospital'
    ),
  ];

  // 5. Infrastructure & Transit
  const roadCount = almanac.geography?.roads?.length || 0;
  const transitCount = almanac.transitLines?.length || 0;
  const roadMin = pop > 0 ? Math.max(2, Math.min(8, Math.ceil(almanac.wards.length * 1.2))) : 0;
  const roadMax = Math.max(roadMin + 4, almanac.wards.length * 4);
  const transitNA = tier.id === 'village';
  const transitMin =
    tier.id === 'small_city' || tier.id === 'mid_city' || tier.id === 'metro' ? 1 : 0;
  const transitMax =
    tier.id === 'small_town'
      ? 1
      : Math.max(2, Math.ceil(pop / (profile === 'college_town' ? 12000 : 18000)));

  const infraRows: AuditRow[] = [
    makeRow('roads', 'Mapped Arterials & Streets', roadCount, roadMin, roadMax, false, 'map_road'),
    makeRow(
      'transit',
      'Transit Routes',
      transitCount,
      transitMin,
      transitMax,
      transitNA,
      'map_transit'
    ),
  ];

  const sections: AuditSection[] = [
    { id: 'safety', title: 'Public Safety & Emergency', rows: safetyRows },
    { id: 'civic', title: 'Education & Civic', rows: civicRows },
    { id: 'commercial', title: 'Commercial & Essentials', rows: commercialRows },
    { id: 'health', title: 'Healthcare', rows: healthRows },
    { id: 'infra', title: 'Infrastructure & Transit', rows: infraRows },
  ];

  // Quiet Story-Nudge Notes (max 3)
  const nudges: string[] = [];
  if (pop > 0 && groceryCount === 0) {
    nudges.push('No operating grocery store logged — residents must travel out of town for provisions.');
  }
  const closedIndustrial = (almanac.businesses || []).filter(
    (b) => b.sector === 'industrial' && b.status === 'closed'
  );
  const openIndustrial = operatingBiz.filter((b) => b.sector === 'industrial');
  if (closedIndustrial.length > 0 && openIndustrial.length === 0) {
    nudges.push(
      `Industrial sector has ${closedIndustrial.length} closed site(s) with no active replacement logged.`
    );
  }
  const denseWardsNoFire = almanac.wards.filter(
    (w) =>
      getWardPopulationForEra(w, eraId, almanac).population >= 8000 &&
      !activeInst.some((i) => i.wardId === w.id && i.category === 'fire_station')
  );
  if (denseWardsNoFire.length > 0 && countInst('fire_station') > 0) {
    nudges.push(
      `${denseWardsNoFire.map((w) => w.name).join(', ')} (${denseWardsNoFire[0].population.toLocaleString()}+ pop.) relies on mutual-aid fire coverage from another neighborhood.`
    );
  }
  if (profile === 'coastal_port' && !operatingBiz.some((b) => b.sector === 'maritime')) {
    nudges.push('Coastal port profile has zero active maritime businesses logged.');
  }
  if (tier.id === 'village' && transitCount > 1) {
    nudges.push(`Transit network (${transitCount} routes) is unusually large for a Village-tier population.`);
  }

  return {
    tier,
    profile,
    totalPopulation: pop,
    sections,
    nudges: nudges.slice(0, 3),
  };
}


export interface OrphanedDossierIssue {
  id: string;
  type: EntityKind;
  updated: string;
}

export interface BrokenTokenIssue {
  dossierId: string;
  entityType: EntityKind;
  token: string;
}

export interface DanglingWardRefIssue {
  id: string;
  name: string;
  kind: 'institution' | 'business' | 'site';
  missingWardId: string;
}

export interface CityIntegrityReport {
  orphanedDossiers: OrphanedDossierIssue[];
  brokenTokens: BrokenTokenIssue[];
  danglingWardRefs: DanglingWardRefIssue[];
  ghostMentionCount: number;
  hasIssues: boolean;
}

export function runCityIntegrityCheck(
  almanac: AlmanacData,
  dossiers: Record<string, DossierFile>
): CityIntegrityReport {
  const validIds = new Set<string>([
    ...almanac.wards.map((w) => w.id),
    ...almanac.institutions.map((i) => i.id),
    ...(almanac.businesses || []).map((b) => b.id),
    ...(almanac.sites || []).map((s) => s.id),
    ...(almanac.stubs || []).map((s) => s.id),
    ...almanac.timeline.map((t) => t.id),
  ]);

  const wardIds = new Set(almanac.wards.map((w) => w.id));

  const orphanedDossiers: OrphanedDossierIssue[] = [];
  const brokenTokens: BrokenTokenIssue[] = [];

  for (const d of Object.values(dossiers)) {
    if (!validIds.has(d.id)) {
      orphanedDossiers.push({
        id: d.id,
        type: d.frontmatter.type,
        updated: d.frontmatter.updated,
      });
    }

    const tokenRegex = /\{\{([^{}]+)\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(d.body)) !== null) {
      const expr = m[1].trim();
      if (!resolveToken(expr, almanac).found) {
        brokenTokens.push({
          dossierId: d.id,
          entityType: d.frontmatter.type,
          token: expr,
        });
      }
    }
  }

  const danglingWardRefs: DanglingWardRefIssue[] = [];
  for (const inst of almanac.institutions) {
    if (!inst.archived && inst.wardId && !wardIds.has(inst.wardId)) {
      danglingWardRefs.push({
        id: inst.id,
        name: inst.name,
        kind: 'institution',
        missingWardId: inst.wardId,
      });
    }
  }
  for (const biz of almanac.businesses || []) {
    if (!biz.archived && biz.wardId && !wardIds.has(biz.wardId)) {
      danglingWardRefs.push({
        id: biz.id,
        name: biz.name,
        kind: 'business',
        missingWardId: biz.wardId,
      });
    }
  }
  for (const site of almanac.sites || []) {
    if (!site.archived && site.wardId && !wardIds.has(site.wardId)) {
      danglingWardRefs.push({
        id: site.id,
        name: site.name,
        kind: 'site',
        missingWardId: site.wardId,
      });
    }
  }

  const { unfiled } = computeLinksAndUnfiled(almanac, dossiers);
  const ghostMentionCount = unfiled.length;

  const hasIssues =
    orphanedDossiers.length > 0 ||
    brokenTokens.length > 0 ||
    danglingWardRefs.length > 0 ||
    ghostMentionCount > 0;

  return {
    orphanedDossiers,
    brokenTokens,
    danglingWardRefs,
    ghostMentionCount,
    hasIssues,
  };
}

export function rewriteMentionsInText(
  body: string,
  sourceId: string,
  sourceName: string,
  targetName: string
): { updated: string; changed: boolean } {
  const targetHandle = targetName.replace(/[^A-Za-z0-9]/g, '');
  const srcNormId = normalizeKey(sourceId);
  const srcNormName = normalizeKey(sourceName);

  let changed = false;
  const updated = body.replace(
    /(^|[\s([{"'—–-])@([A-Za-z0-9][A-Za-z0-9_-]{1,63})/g,
    (full, lead: string, token: string) => {
      const nt = normalizeKey(token);
      if (nt === srcNormId || nt === srcNormName) {
        changed = true;
        return `${lead}@${targetHandle}`;
      }
      return full;
    }
  );
  return { updated, changed };
}
