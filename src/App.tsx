import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  Clock,
  Download,
  FileWarning,
  FolderPlus,
  LayoutDashboard,
  Map as MapIcon,
  MapPin,
  Search,
  Settings,
  Store,
} from 'lucide-react';
import type {
  AlmanacData,
  AppSettings,
  Business,
  CityBundle,
  CitySummary,
  EntityKind,
  GeographyData,
  Institution,
  MapPoint,
  NavSection,
  SelectedEntity,
  Site,
  StubEntity,
  TimelineEvent,
  TransitLine,
  Ward,
} from './types/soundings';
import {
  buildCitySummaryMarkdown,
  buildStandaloneDossierMarkdown,
  computeLinksAndUnfiled,
  getCurrentEraId,
  rewriteMentionsInText,
  toSlug,
  type AuditQuickAdd,
} from './lib/almanacUtils';
import { OverviewView } from './components/OverviewView';
import { WardsView } from './components/WardsView';
import { InstitutionsView } from './components/InstitutionsView';
import { BusinessesView } from './components/BusinessesView';
import { TimelineView } from './components/TimelineView';
import { MapView } from './components/MapView';
import { RealismCheckView } from './components/RealismCheckView';
import { DossierPane } from './components/DossierPane';
import { QuickSearchModal } from './components/QuickSearchModal';
import { NewCityModal } from './components/NewCityModal';
import { UnfiledModal } from './components/UnfiledModal';
import { SettingsModal } from './components/SettingsModal';

const FALLBACK_SETTINGS: AppSettings = {
  theme: 'newsroom-wire',
  editorDensity: 'comfortable',
  nudges: {
    showUnfiledCounter: true,
    showTimelineGaps: true,
    showMarginalia: true,
  },
  map: {
    gridUnitMiles: 0.25,
    walkMph: 3,
    driveMph: 22,
    transitMph: 14,
    snapToGrid: true,
  },
};

export default function App() {
  const [cities, setCities] = useState<CitySummary[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>('harborview-ma');
  const [bundle, setBundle] = useState<CityBundle | null>(null);
  const [nav, setNav] = useState<NavSection>('overview');
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(null);
  const [activeEraId, setActiveEraId] = useState<string>('2026');
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);

  const [searchOpen, setSearchOpen] = useState(false);
  const [newCityOpen, setNewCityOpen] = useState(false);
  const [unfiledOpen, setUnfiledOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportBanner, setExportBanner] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<{ x: number; y: number; nonce: number } | null>(null);

  // Resizable right-hand dossier split pane width
  const [paneWidth, setPaneWidth] = useState(490);
  const resizingRef = useRef(false);

  const loadCity = useCallback(async (slug: string, persistChoice = true) => {
    const loaded = await window.soundings.loadCity(slug);
    setBundle(loaded);
    setActiveSlug(slug);
    setSelectedEntity(null);
    setActiveEraId(getCurrentEraId(loaded.almanac));
    if (persistChoice) {
      setSettings((prev) => {
        if (prev.lastCitySlug === slug) return prev;
        const next = { ...prev, lastCitySlug: slug };
        window.soundings.saveSettings(next);
        return next;
      });
    }
  }, []);

  const refreshCitiesAndLoad = useCallback(
    async (preferredSlug?: string) => {
      const [list, loadedSettings] = await Promise.all([
        window.soundings.listCities(),
        window.soundings.loadSettings(),
      ]);
      setCities(list);
      setSettings(loadedSettings);
      const target =
        (preferredSlug && list.some((c) => c.slug === preferredSlug) && preferredSlug) ||
        (loadedSettings.lastCitySlug &&
          list.some((c) => c.slug === loadedSettings.lastCitySlug) &&
          loadedSettings.lastCitySlug) ||
        list.find((c) => c.slug === 'harborview-ma')?.slug ||
        list[0]?.slug;
      if (target) {
        await loadCity(target, false);
      }
    },
    [loadCity]
  );

  useEffect(() => {
    refreshCitiesAndLoad();
  }, [refreshCitiesAndLoad]);

  // Apply theme to :root
  useEffect(() => {
    if (settings.theme === 'newsroom-wire') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = settings.theme;
    }
  }, [settings.theme]);

  // Global Cmd/Ctrl+K, Cmd/Ctrl+,, and Esc shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
      } else if (
        e.key === 'Escape' &&
        !searchOpen &&
        !newCityOpen &&
        !unfiledOpen &&
        !settingsOpen &&
        selectedEntity
      ) {
        setSelectedEntity(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, newCityOpen, unfiledOpen, settingsOpen, selectedEntity]);

  // Split pane drag resize
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      const next = window.innerWidth - e.clientX;
      setPaneWidth(Math.max(360, Math.min(780, next)));
    };
    const onMouseUp = () => {
      resizingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const handleUpdateSettings = useCallback(async (next: AppSettings) => {
    setSettings(next);
    await window.soundings.saveSettings(next);
  }, []);

  const persistAlmanac = useCallback(
    async (nextAlmanac: AlmanacData) => {
      setBundle((prev) => (prev ? { ...prev, almanac: nextAlmanac } : prev));
      await window.soundings.saveAlmanac(activeSlug, nextAlmanac);
      const list = await window.soundings.listCities();
      setCities(list);
    },
    [activeSlug]
  );

  const handleUpdateCity = useCallback(
    (patch: Partial<AlmanacData['city']>) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        city: { ...bundle.almanac.city, ...patch },
      });
    },
    [bundle, persistAlmanac]
  );

  const handleUpdateWard = useCallback(
    (wardId: string, patch: Partial<Ward>) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        wards: bundle.almanac.wards.map((w) => (w.id === wardId ? { ...w, ...patch } : w)),
      });
    },
    [bundle, persistAlmanac]
  );

  const handleAddWard = useCallback(
    async (ward: Ward) => {
      if (!bundle) return;
      const nextAlmanac = {
        ...bundle.almanac,
        wards: [...bundle.almanac.wards, ward],
      };
      await persistAlmanac(nextAlmanac);
      const saved = await window.soundings.saveDossier(
        activeSlug,
        ward.id,
        'ward',
        `# ${ward.name} Ward Dossier\n\nPopulation is {{ward.${ward.id}.population}} with a median rent of \${{ward.${ward.id}.median_rent}}.\n`
      );
      setBundle((prev) =>
        prev ? { ...prev, dossiers: { ...prev.dossiers, [ward.id]: saved } } : prev
      );
      setSelectedEntity({ id: ward.id, type: 'ward' });
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const handleUpdateInstitution = useCallback(
    (instId: string, patch: Partial<Institution>) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        institutions: bundle.almanac.institutions.map((i) =>
          i.id === instId ? { ...i, ...patch } : i
        ),
      });
    },
    [bundle, persistAlmanac]
  );

  const handleAddInstitution = useCallback(
    async (inst: Institution) => {
      if (!bundle) return;
      const nextAlmanac = {
        ...bundle.almanac,
        institutions: [...bundle.almanac.institutions, inst],
      };
      await persistAlmanac(nextAlmanac);
      const saved = await window.soundings.saveDossier(
        activeSlug,
        inst.id,
        'institution',
        `# ${inst.name}\n\nLogged under ${inst.category} with {{institution.${inst.id}.staff_count}} staff.\n`
      );
      setBundle((prev) =>
        prev ? { ...prev, dossiers: { ...prev.dossiers, [inst.id]: saved } } : prev
      );
      setSelectedEntity({ id: inst.id, type: 'institution' });
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const handleUpdateBusiness = useCallback(
    (bizId: string, patch: Partial<Business>) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        businesses: (bundle.almanac.businesses || []).map((b) =>
          b.id === bizId ? { ...b, ...patch } : b
        ),
      });
    },
    [bundle, persistAlmanac]
  );

  const handleUpdateSite = useCallback(
    (siteId: string, patch: Partial<Site>) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        sites: (bundle.almanac.sites || []).map((s) =>
          s.id === siteId ? { ...s, ...patch } : s
        ),
      });
    },
    [bundle, persistAlmanac]
  );

  const handleAddSite = useCallback(
    async (site: Site) => {
      if (!bundle) return;
      const nextAlmanac = {
        ...bundle.almanac,
        sites: [...(bundle.almanac.sites || []), site],
      };
      await persistAlmanac(nextAlmanac);
      const saved = await window.soundings.saveDossier(
        activeSlug,
        site.id,
        'site',
        `# ${site.name}\n\nLogged as ${site.category}${site.significance ? ` — ${site.significance}` : ''}.\n`
      );
      setBundle((prev) =>
        prev ? { ...prev, dossiers: { ...prev.dossiers, [site.id]: saved } } : prev
      );
      setSelectedEntity({ id: site.id, type: 'site' });
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const handleUpdateStub = useCallback(
    (stubId: string, patch: Partial<StubEntity>) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        stubs: (bundle.almanac.stubs || []).map((s) =>
          s.id === stubId ? { ...s, ...patch } : s
        ),
      });
    },
    [bundle, persistAlmanac]
  );

  const handleAddBusiness = useCallback(
    async (biz: Business) => {
      if (!bundle) return;
      const nextAlmanac = {
        ...bundle.almanac,
        businesses: [...(bundle.almanac.businesses || []), biz],
      };
      await persistAlmanac(nextAlmanac);
      const saved = await window.soundings.saveDossier(
        activeSlug,
        biz.id,
        'business',
        `# ${biz.name}\n\nLogged under ${biz.sector} (${biz.status}) with {{business.${biz.id}.employees}} employees.\n`
      );
      setBundle((prev) =>
        prev ? { ...prev, dossiers: { ...prev.dossiers, [biz.id]: saved } } : prev
      );
      setSelectedEntity({ id: biz.id, type: 'business' });
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const handleQuickAddRealism = useCallback(
    (kind: AuditQuickAdd) => {
      if (!bundle) return;
      if (kind === 'map_road' || kind === 'map_transit') {
        setNav('map');
        return;
      }
      if (
        kind === 'grocery' ||
        kind === 'dining' ||
        kind === 'retail' ||
        kind === 'maritime' ||
        kind === 'major_employer'
      ) {
        const sector = kind === 'major_employer' ? 'industrial' : kind;
        const baseName =
          kind === 'dining'
            ? 'New Local Diner'
            : kind === 'grocery'
            ? 'New Neighborhood Grocer'
            : kind === 'maritime'
            ? 'New Marine Outfitter'
            : kind === 'major_employer'
            ? 'New Major Employer'
            : 'New Local Shop';
        let id = toSlug(baseName);
        let n = 2;
        while ((bundle.almanac.businesses || []).some((b) => b.id === id)) {
          id = `${toSlug(baseName)}-${n++}`;
        }
        handleAddBusiness({
          id,
          name: baseName,
          wardId: bundle.almanac.wards[0]?.id || '',
          sector,
          status: 'operating',
          openedYear: new Date().getFullYear(),
          employees: kind === 'major_employer' ? 60 : 12,
        });
        setNav('businesses');
        return;
      }

      const label = kind.replace(/_/g, ' ');
      const baseName = `New ${label.replace(/\b\w/g, (c) => c.toUpperCase())}`;
      let id = toSlug(baseName);
      let n = 2;
      while (bundle.almanac.institutions.some((i) => i.id === id)) {
        id = `${toSlug(baseName)}-${n++}`;
      }
      handleAddInstitution({
        id,
        name: baseName,
        category: kind,
        wardId: bundle.almanac.wards[0]?.id || '',
        foundedYear: new Date().getFullYear(),
        staffCount: 12,
        annualBudget: 0,
        status: 'Active',
        address: '',
      });
      setNav('institutions');
    },
    [bundle, handleAddInstitution, handleAddBusiness]
  );

  const handleAddEvent = useCallback(
    (evt: TimelineEvent) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        timeline: [...bundle.almanac.timeline, evt],
      });
    },
    [bundle, persistAlmanac]
  );

  const handleUpdateTransitLines = useCallback(
    (lines: TransitLine[]) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        transitLines: lines,
      });
    },
    [bundle, persistAlmanac]
  );

  const handleUpdateGeography = useCallback(
    (geography: GeographyData) => {
      if (!bundle) return;
      persistAlmanac({
        ...bundle.almanac,
        geography,
      });
    },
    [bundle, persistAlmanac]
  );

  const handleSaveDossierBody = useCallback(
    async (entityId: string, entityType: EntityKind, body: string) => {
      const saved = await window.soundings.saveDossier(activeSlug, entityId, entityType, body);
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              dossiers: {
                ...prev.dossiers,
                [entityId]: saved,
              },
            }
          : prev
      );
    },
    [activeSlug]
  );

  const handleCreateStubFromGhost = useCallback(
    async (token: string, normalizedId: string) => {
      if (!bundle) return;
      const existing = (bundle.almanac.stubs || []).find((s) => s.id === normalizedId);
      if (!existing) {
        const displayName = token.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
        const nextAlmanac: AlmanacData = {
          ...bundle.almanac,
          stubs: [
            ...(bundle.almanac.stubs || []),
            {
              id: normalizedId,
              name: displayName,
              createdAt: new Date().toISOString().slice(0, 10),
              sourceMentions: [token],
            },
          ],
        };
        await persistAlmanac(nextAlmanac);
        const saved = await window.soundings.saveDossier(
          activeSlug,
          normalizedId,
          'stub',
          `# ${displayName}\n\nStub dossier filed from \`@${token}\`. Add field notes, dates, or ward connections here.\n`
        );
        setBundle((prev) =>
          prev ? { ...prev, dossiers: { ...prev.dossiers, [normalizedId]: saved } } : prev
        );
      }
      setSelectedEntity({ id: normalizedId, type: 'stub' });
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const handleCreateEmptyCity = useCallback(
    async (name: string, region: string) => {
      const created = await window.soundings.createEmptyCity(name, region);
      const list = await window.soundings.listCities();
      setCities(list);
      setBundle(created);
      setActiveSlug(created.almanac.city.slug);
      setSelectedEntity(null);
      setActiveEraId(getCurrentEraId(created.almanac));
      setNav('overview');
      setSettings((prev) => {
        const next = { ...prev, lastCitySlug: created.almanac.city.slug };
        window.soundings.saveSettings(next);
        return next;
      });
    },
    []
  );

  const handleExportCityBundle = useCallback(async () => {
    if (!bundle) return;
    const summaryMd = buildCitySummaryMarkdown(bundle.almanac);
    const resolvedDossiers: Record<string, string> = {};
    for (const [id, d] of Object.entries(bundle.dossiers)) {
      resolvedDossiers[id] = buildStandaloneDossierMarkdown(
        id,
        d.frontmatter.type,
        d.body,
        bundle.almanac,
        false
      );
    }
    const exportDir = await window.soundings.exportCityBundle(
      activeSlug,
      bundle.almanac,
      summaryMd,
      resolvedDossiers
    );
    if (exportDir) {
      setExportBanner(`Exported city briefing to ${exportDir}`);
      setTimeout(() => setExportBanner(null), 4000);
    }
  }, [bundle, activeSlug]);

  const handleArchiveEntity = useCallback(
    async (entity: SelectedEntity) => {
      if (!bundle) return;
      if (entity.type === 'ward') {
        await handleUpdateWard(entity.id, { archived: true });
      } else if (entity.type === 'institution') {
        await handleUpdateInstitution(entity.id, { archived: true });
      } else if (entity.type === 'business') {
        await handleUpdateBusiness(entity.id, { archived: true });
      } else if (entity.type === 'site') {
        await handleUpdateSite(entity.id, { archived: true });
      }
      setSelectedEntity(null);
    },
    [bundle, handleUpdateWard, handleUpdateInstitution, handleUpdateBusiness, handleUpdateSite]
  );

  const handleRestoreArchived = useCallback(
    async (kind: 'ward' | 'institution' | 'business' | 'site', id: string) => {
      if (kind === 'ward') await handleUpdateWard(id, { archived: false });
      if (kind === 'institution') await handleUpdateInstitution(id, { archived: false });
      if (kind === 'business') await handleUpdateBusiness(id, { archived: false });
      if (kind === 'site') await handleUpdateSite(id, { archived: false });
    },
    [handleUpdateWard, handleUpdateInstitution, handleUpdateBusiness, handleUpdateSite]
  );

  const handleDeleteArchivedPermanently = useCallback(
    async (kind: 'ward' | 'institution' | 'business' | 'site', id: string) => {
      if (!bundle) return;
      const next: AlmanacData = {
        ...bundle.almanac,
        wards: kind === 'ward' ? bundle.almanac.wards.filter((w) => w.id !== id) : bundle.almanac.wards,
        institutions:
          kind === 'institution'
            ? bundle.almanac.institutions.filter((i) => i.id !== id)
            : bundle.almanac.institutions,
        businesses:
          kind === 'business'
            ? (bundle.almanac.businesses || []).filter((b) => b.id !== id)
            : bundle.almanac.businesses,
        sites:
          kind === 'site'
            ? (bundle.almanac.sites || []).filter((s) => s.id !== id)
            : bundle.almanac.sites,
      };
      await persistAlmanac(next);
      await window.soundings.deleteDossier(activeSlug, id);
      setBundle((prev) => {
        if (!prev) return prev;
        const copy = { ...prev.dossiers };
        delete copy[id];
        return { ...prev, dossiers: copy };
      });
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const handleDeleteOrphanDossier = useCallback(
    async (entityId: string) => {
      await window.soundings.deleteDossier(activeSlug, entityId);
      setBundle((prev) => {
        if (!prev) return prev;
        const copy = { ...prev.dossiers };
        delete copy[entityId];
        return { ...prev, dossiers: copy };
      });
      if (selectedEntity?.id === entityId) setSelectedEntity(null);
    },
    [activeSlug, selectedEntity]
  );

  const handleArchiveOrphanDossier = useCallback(
    async (entityId: string) => {
      await window.soundings.archiveDossierFile(activeSlug, entityId);
      setBundle((prev) => {
        if (!prev) return prev;
        const copy = { ...prev.dossiers };
        delete copy[entityId];
        return { ...prev, dossiers: copy };
      });
      if (selectedEntity?.id === entityId) setSelectedEntity(null);
    },
    [activeSlug, selectedEntity]
  );

  const handleReassignDanglingWard = useCallback(
    async (kind: 'institution' | 'business' | 'site', id: string, newWardId: string) => {
      if (kind === 'institution') await handleUpdateInstitution(id, { wardId: newWardId });
      else if (kind === 'business') await handleUpdateBusiness(id, { wardId: newWardId });
      else await handleUpdateSite(id, { wardId: newWardId });
    },
    [handleUpdateInstitution, handleUpdateBusiness, handleUpdateSite]
  );

  const handleMergeEntity = useCallback(
    async (source: SelectedEntity, target: SelectedEntity) => {
      if (!bundle) return;
      const srcName =
        bundle.almanac.wards.find((w) => w.id === source.id)?.name ||
        bundle.almanac.institutions.find((i) => i.id === source.id)?.name ||
        (bundle.almanac.businesses || []).find((b) => b.id === source.id)?.name ||
        (bundle.almanac.sites || []).find((s) => s.id === source.id)?.name ||
        (bundle.almanac.stubs || []).find((s) => s.id === source.id)?.name ||
        source.id;

      const tgtName =
        bundle.almanac.wards.find((w) => w.id === target.id)?.name ||
        bundle.almanac.institutions.find((i) => i.id === target.id)?.name ||
        (bundle.almanac.businesses || []).find((b) => b.id === target.id)?.name ||
        (bundle.almanac.sites || []).find((s) => s.id === target.id)?.name ||
        target.id;

      // 1. Rewrite @mentions across all dossiers
      const nextDossiers = { ...bundle.dossiers };
      for (const [dId, dFile] of Object.entries(nextDossiers)) {
        if (dId === source.id) continue;
        const { updated, changed } = rewriteMentionsInText(dFile.body, source.id, srcName, tgtName);
        if (changed) {
          nextDossiers[dId] = await window.soundings.saveDossier(
            activeSlug,
            dId,
            dFile.frontmatter.type,
            updated
          );
        }
      }

      // 2. Append source prose to target dossier if non-empty
      const srcBody = (bundle.dossiers[source.id]?.body || '').trim();
      if (srcBody) {
        const tgtBody = (nextDossiers[target.id]?.body || '').trim();
        const combined = tgtBody ? `${tgtBody}\n\n---\n\n${srcBody}\n` : `${srcBody}\n`;
        nextDossiers[target.id] = await window.soundings.saveDossier(
          activeSlug,
          target.id,
          target.type,
          combined
        );
      }

      // 3. Remove source from almanac & delete old .md
      const nextAlmanac: AlmanacData = {
        ...bundle.almanac,
        wards:
          source.type === 'ward'
            ? bundle.almanac.wards.filter((w) => w.id !== source.id)
            : bundle.almanac.wards,
        institutions:
          source.type === 'institution'
            ? bundle.almanac.institutions.filter((i) => i.id !== source.id)
            : bundle.almanac.institutions,
        businesses:
          source.type === 'business'
            ? (bundle.almanac.businesses || []).filter((b) => b.id !== source.id)
            : bundle.almanac.businesses,
        sites:
          source.type === 'site'
            ? (bundle.almanac.sites || []).filter((s) => s.id !== source.id)
            : bundle.almanac.sites,
        stubs:
          source.type === 'stub'
            ? (bundle.almanac.stubs || []).filter((s) => s.id !== source.id)
            : bundle.almanac.stubs,
      };
      await window.soundings.deleteDossier(activeSlug, source.id);
      delete nextDossiers[source.id];

      await persistAlmanac(nextAlmanac);
      setBundle({ almanac: nextAlmanac, dossiers: nextDossiers });
      setSelectedEntity(target);
    },
    [bundle, activeSlug, persistAlmanac]
  );

  const visibleWards = useMemo(
    () => (bundle ? bundle.almanac.wards.filter((w) => !w.archived) : []),
    [bundle]
  );
  const visibleInstitutions = useMemo(
    () => (bundle ? bundle.almanac.institutions.filter((i) => !i.archived) : []),
    [bundle]
  );
  const visibleBusinesses = useMemo(
    () => (bundle ? (bundle.almanac.businesses || []).filter((b) => !b.archived) : []),
    [bundle]
  );
  const visibleSites = useMemo(
    () => (bundle ? (bundle.almanac.sites || []).filter((s) => !s.archived) : []),
    [bundle]
  );

  const { backlinks, unfiled } = useMemo(() => {
    if (!bundle) return { backlinks: {}, unfiled: [] };
    return computeLinksAndUnfiled(bundle.almanac, bundle.dossiers);
  }, [bundle]);

  if (!bundle) {
    return (
      <div className="loading-screen">
        <span className="mono">Loading Soundings Desk…</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="top-bar-left">
          <div className="brand-lockup">
            <span className="brand-name">Soundings</span>
            <span className="brand-sub">Municipal Wire &amp; Dossier Desk</span>
          </div>

          <div className="city-switcher">
            <select
              aria-label="Active city"
              value={activeSlug}
              onChange={(e) => loadCity(e.target.value)}
            >
              {cities.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                  {c.stateOrRegion ? `, ${c.stateOrRegion}` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => setNewCityOpen(true)}
            >
              <FolderPlus size={13} /> New Empty City
            </button>
          </div>
        </div>

        <button
          type="button"
          className="search-trigger"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={14} />
          <span>Search almanac &amp; dossiers…</span>
          <kbd className="mono">Ctrl+K</kbd>
        </button>
      </header>

      {exportBanner && <div className="global-export-toast mono">{exportBanner}</div>}

      {/* Main Body: Left Rail + Workspace + Resizable Dossier Split Pane */}
      <div className="desk-body">
        <aside className="left-rail">
          <nav className="rail-nav">
            <button
              type="button"
              className={`rail-item ${nav === 'overview' ? 'active' : ''}`}
              onClick={() => setNav('overview')}
            >
              <LayoutDashboard size={15} />
              <span>Overview</span>
            </button>
            <button
              type="button"
              className={`rail-item ${nav === 'wards' ? 'active' : ''}`}
              onClick={() => setNav('wards')}
            >
              <MapPin size={15} />
              <span>Neighborhoods</span>
              <span className="rail-count mono">{visibleWards.length}</span>
            </button>
            <button
              type="button"
              className={`rail-item ${nav === 'institutions' ? 'active' : ''}`}
              onClick={() => setNav('institutions')}
            >
              <Building2 size={15} />
              <span>Institutions</span>
              <span className="rail-count mono">{visibleInstitutions.length}</span>
            </button>
            <button
              type="button"
              className={`rail-item ${nav === 'businesses' ? 'active' : ''}`}
              onClick={() => setNav('businesses')}
            >
              <Store size={15} />
              <span>Businesses</span>
              <span className="rail-count mono">{visibleBusinesses.length}</span>
            </button>
            <button
              type="button"
              className={`rail-item ${nav === 'timeline' ? 'active' : ''}`}
              onClick={() => setNav('timeline')}
            >
              <Clock size={15} />
              <span>Timeline</span>
              <span className="rail-count mono">{bundle.almanac.timeline.length}</span>
            </button>
            <button
              type="button"
              className={`rail-item ${nav === 'map' ? 'active' : ''}`}
              onClick={() => setNav('map')}
            >
              <MapIcon size={15} />
              <span>Map</span>
            </button>
            <button
              type="button"
              className={`rail-item ${nav === 'realism' ? 'active' : ''}`}
              onClick={() => setNav('realism')}
            >
              <Activity size={15} />
              <span>Realism Check</span>
            </button>
          </nav>

          <div className="rail-footer">
            {settings.nudges.showUnfiledCounter && (
              <button
                type="button"
                className={`unfiled-counter ${unfiled.length > 0 ? 'has-unfiled' : ''}`}
                onClick={() => setUnfiledOpen(true)}
              >
                <FileWarning size={14} />
                <span>Unfiled References</span>
                <span className="unfiled-badge mono">{unfiled.length}</span>
              </button>
            )}
            <div className="rail-footer-actions">
              <button
                type="button"
                className="rail-footer-btn"
                onClick={handleExportCityBundle}
                title="Export City Briefing Bundle"
              >
                <Download size={14} />
                <span>Export Almanac</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSettingsOpen(true)}
                title="Settings (Ctrl+,)"
                aria-label="Settings"
              >
                <Settings size={15} />
              </button>
            </div>
          </div>
        </aside>

        <main className={`workspace-pane ${nav === 'map' ? 'workspace-map-mode' : ''}`}>
          {nav === 'overview' && (
            <OverviewView
              almanac={{
                ...bundle.almanac,
                wards: visibleWards,
                institutions: visibleInstitutions,
                businesses: visibleBusinesses,
              }}
              unfiled={unfiled}
              selectedEntity={selectedEntity}
              activeEraId={activeEraId}
              showUnfiledCounter={settings.nudges.showUnfiledCounter}
              onSelectEra={setActiveEraId}
              onSelectEntity={setSelectedEntity}
              onNavigate={setNav}
              onUpdateCity={handleUpdateCity}
            />
          )}
          {nav === 'wards' && (
            <WardsView
              almanac={bundle.almanac}
              wards={visibleWards}
              activeEraId={activeEraId}
              selectedEntity={selectedEntity}
              onSelectEra={setActiveEraId}
              onSelectEntity={setSelectedEntity}
              onAddWard={handleAddWard}
              onOpenRealism={() => setNav('realism')}
            />
          )}
          {nav === 'institutions' && (
            <InstitutionsView
              institutions={visibleInstitutions}
              wards={visibleWards}
              cityName={bundle.almanac.city.name}
              cityRegion={bundle.almanac.city.stateOrRegion}
              selectedEntity={selectedEntity}
              onSelectEntity={setSelectedEntity}
              onAddInstitution={handleAddInstitution}
              onOpenRealism={() => setNav('realism')}
            />
          )}
          {nav === 'businesses' && (
            <BusinessesView
              almanac={bundle.almanac}
              businesses={visibleBusinesses}
              wards={visibleWards}
              activeEraId={activeEraId}
              selectedEntity={selectedEntity}
              onSelectEra={setActiveEraId}
              onSelectEntity={setSelectedEntity}
              onAddBusiness={handleAddBusiness}
              onOpenRealism={() => setNav('realism')}
            />
          )}
          {nav === 'timeline' && (
            <TimelineView
              almanac={bundle.almanac}
              events={bundle.almanac.timeline}
              wards={visibleWards}
              activeEraId={activeEraId}
              showTimelineGaps={settings.nudges.showTimelineGaps}
              onSelectEra={setActiveEraId}
              onAddEvent={handleAddEvent}
              onSelectEntity={setSelectedEntity}
            />
          )}
          {nav === 'map' && (
            <MapView
              slug={activeSlug}
              almanac={{
                ...bundle.almanac,
                wards: visibleWards,
                institutions: visibleInstitutions,
                businesses: visibleBusinesses,
                sites: visibleSites,
              }}
              settings={settings}
              selectedEntity={selectedEntity}
              focusCoords={mapFocus}
              onSelectEntity={setSelectedEntity}
              onUpdateWardCoords={(id, mapX, mapY) => handleUpdateWard(id, { mapX, mapY })}
              onUpdateWardPolygon={(id: string, polygon: MapPoint[], mapX: number, mapY: number) =>
                handleUpdateWard(id, { polygon, mapX, mapY })
              }
              onAddWard={handleAddWard}
              onAddBusiness={handleAddBusiness}
              onAddSite={handleAddSite}
              onUpdateInstitutionCoords={(id, mapX, mapY) =>
                handleUpdateInstitution(id, { mapX, mapY })
              }
              onUpdateBusinessCoords={(id, mapX, mapY) =>
                handleUpdateBusiness(id, { mapX, mapY })
              }
              onUpdateSiteCoords={(id, mapX, mapY) =>
                handleUpdateSite(id, { mapX, mapY })
              }
              onUpdateCityMapMeta={handleUpdateCity}
              onUpdateTransitLines={handleUpdateTransitLines}
              onUpdateGeography={handleUpdateGeography}
            />
          )}
          {nav === 'realism' && (
            <RealismCheckView
              almanac={bundle.almanac}
              activeEraId={activeEraId}
              onSelectEra={setActiveEraId}
              onUpdateProfile={(profile) => handleUpdateCity({ profile })}
              onQuickAdd={handleQuickAddRealism}
            />
          )}
        </main>

        {selectedEntity && (
          <>
            <div
              className="split-resizer"
              onMouseDown={() => {
                resizingRef.current = true;
                document.body.style.cursor = 'col-resize';
              }}
              title="Drag to resize dossier pane"
            />
            <section className="dossier-split" style={{ width: paneWidth }}>
              <DossierPane
                selected={selectedEntity}
                almanac={bundle.almanac}
                dossier={bundle.dossiers[selectedEntity.id]}
                backlinks={backlinks[selectedEntity.id] || []}
                activeEraId={activeEraId}
                showMarginalia={settings.nudges.showMarginalia}
                editorDensity={settings.editorDensity}
                onClose={() => setSelectedEntity(null)}
                onUpdateWard={handleUpdateWard}
                onUpdateInstitution={handleUpdateInstitution}
                onUpdateBusiness={handleUpdateBusiness}
                onUpdateSite={handleUpdateSite}
                onUpdateStub={handleUpdateStub}
                onSaveDossierBody={handleSaveDossierBody}
                onSelectEntity={setSelectedEntity}
                onCreateStubFromGhost={handleCreateStubFromGhost}
                onArchiveEntity={handleArchiveEntity}
                onMergeEntity={handleMergeEntity}
                onViewOnMap={(x, y) => {
                  setNav('map');
                  setMapFocus({ x, y, nonce: Date.now() });
                }}
              />
            </section>
          </>
        )}
      </div>

      <QuickSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        almanac={bundle.almanac}
        dossiers={bundle.dossiers}
        unfiled={unfiled}
        onSelectEntity={setSelectedEntity}
        onCreateStubAndOpen={handleCreateStubFromGhost}
        onJumpToTimeline={() => setNav('timeline')}
      />

      <NewCityModal
        isOpen={newCityOpen}
        onClose={() => setNewCityOpen(false)}
        onCreate={handleCreateEmptyCity}
      />

      <UnfiledModal
        isOpen={unfiledOpen}
        onClose={() => setUnfiledOpen(false)}
        unfiled={unfiled}
        onCreateStub={handleCreateStubFromGhost}
      />

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        almanac={bundle.almanac}
        dossiers={bundle.dossiers}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onUpdateCity={handleUpdateCity}
        onSelectEntity={setSelectedEntity}
        onOpenUnfiled={() => setUnfiledOpen(true)}
        onDeleteOrphanDossier={handleDeleteOrphanDossier}
        onArchiveOrphanDossier={handleArchiveOrphanDossier}
        onReassignDanglingWard={handleReassignDanglingWard}
        onRestoreArchived={handleRestoreArchived}
        onDeleteArchivedPermanently={handleDeleteArchivedPermanently}
        onRestoreCityComplete={(slug) => refreshCitiesAndLoad(slug)}
      />
    </div>
  );
}
