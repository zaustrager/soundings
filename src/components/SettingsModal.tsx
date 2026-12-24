import React, { useEffect, useMemo, useState } from 'react';
import {
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FolderOpen,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AlmanacData,
  AppSettings,
  DossierFile,
  EntityKind,
  SelectedEntity,
  SystemInfoPayload,
  ThemeId,
} from '../types/soundings';
import { runCityIntegrityCheck, type CityIntegrityReport } from '../lib/almanacUtils';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  almanac: AlmanacData;
  dossiers: Record<string, DossierFile>;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateCity: (patch: Partial<AlmanacData['city']>) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onOpenUnfiled: () => void;
  onDeleteOrphanDossier: (entityId: string) => void;
  onArchiveOrphanDossier: (entityId: string) => void;
  onReassignDanglingWard: (
    kind: 'institution' | 'business' | 'site',
    id: string,
    newWardId: string
  ) => void;
  onRestoreArchived: (kind: 'ward' | 'institution' | 'business' | 'site', id: string) => void;
  onDeleteArchivedPermanently: (
    kind: 'ward' | 'institution' | 'business' | 'site',
    id: string
  ) => void;
  onRestoreCityComplete: (slug: string) => void;
}

type SettingsTab = 'general' | 'appearance' | 'map' | 'storage';

const THEMES: { id: ThemeId; name: string; desc: string; bg: string; accent: string }[] = [
  {
    id: 'newsroom-wire',
    name: 'Newsroom Wire',
    desc: 'Light newsprint gray with desk blue',
    bg: '#EFEFEF',
    accent: '#0F4C81',
  },
  {
    id: 'municipal-blueprint',
    name: 'Municipal Blueprint',
    desc: 'Cool drafting slate with survey cyan-blue',
    bg: '#F4F7F9',
    accent: '#1B5E8A',
  },
  {
    id: 'county-survey',
    name: 'County Survey',
    desc: 'Warm parchment stone with forest green',
    bg: '#F3F4F0',
    accent: '#2F6B4F',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  almanac,
  dossiers,
  settings,
  onUpdateSettings,
  onUpdateCity,
  onSelectEntity,
  onOpenUnfiled,
  onDeleteOrphanDossier,
  onArchiveOrphanDossier,
  onReassignDanglingWard,
  onRestoreArchived,
  onDeleteArchivedPermanently,
  onRestoreCityComplete,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [cityFolder, setCityFolder] = useState('');
  const [sysInfo, setSysInfo] = useState<SystemInfoPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [integrityReport, setIntegrityReport] = useState<CityIntegrityReport | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    window.soundings.getCityFolder(almanac.city.slug).then(setCityFolder);
    window.soundings.getSystemInfo().then(setSysInfo);
    setCopied(false);
    setBackupMsg(null);
  }, [isOpen, almanac.city.slug]);

  const archivedItems = useMemo(() => {
    const items: {
      kind: 'ward' | 'institution' | 'business' | 'site';
      id: string;
      name: string;
    }[] = [];
    for (const w of almanac.wards) {
      if (w.archived) items.push({ kind: 'ward', id: w.id, name: w.name });
    }
    for (const i of almanac.institutions) {
      if (i.archived) items.push({ kind: 'institution', id: i.id, name: i.name });
    }
    for (const b of almanac.businesses || []) {
      if (b.archived) items.push({ kind: 'business', id: b.id, name: b.name });
    }
    for (const s of almanac.sites || []) {
      if (s.archived) items.push({ kind: 'site', id: s.id, name: s.name });
    }
    return items;
  }, [almanac.wards, almanac.institutions, almanac.businesses, almanac.sites]);

  if (!isOpen) return null;

  const handleCopySystemInfo = async () => {
    const sys = sysInfo || (await window.soundings.getSystemInfo());
    const text = [
      `Soundings v${sys.appVersion} (Build ${sys.buildNumber})`,
      `Electron ${sys.electronVersion} · Node ${sys.nodeVersion}`,
      `OS: ${sys.platform} (${sys.arch})`,
      `Active City: ${almanac.city.name} (${almanac.city.slug})`,
      `Counts: ${almanac.wards.length} neighborhoods, ${almanac.institutions.length} institutions, ${(almanac.businesses || []).length} businesses, ${almanac.timeline.length} timeline events`,
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleBackupCity = async () => {
    const dest = await window.soundings.backupCity(almanac.city.slug);
    if (dest) {
      setBackupMsg(`Backup saved to ${dest}`);
      setTimeout(() => setBackupMsg(null), 4000);
    }
  };

  const handleRestoreCity = async () => {
    const res = await window.soundings.restoreCity();
    if (res) {
      onRestoreCityComplete(res.slug);
      onClose();
    }
  };

  const handleRunCheck = () => {
    setIntegrityReport(runCityIntegrityCheck(almanac, dossiers));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h3>Settings</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={15} />
          </button>
        </div>

        <div className="settings-tabs">
          <button
            type="button"
            className={tab === 'general' ? 'active' : ''}
            onClick={() => setTab('general')}
          >
            City &amp; General
          </button>
          <button
            type="button"
            className={tab === 'appearance' ? 'active' : ''}
            onClick={() => setTab('appearance')}
          >
            Appearance
          </button>
          <button
            type="button"
            className={tab === 'map' ? 'active' : ''}
            onClick={() => setTab('map')}
          >
            Map &amp; Defaults
          </button>
          <button
            type="button"
            className={tab === 'storage' ? 'active' : ''}
            onClick={() => setTab('storage')}
          >
            Storage &amp; About
          </button>
        </div>

        <div className="settings-body">
          {tab === 'general' && (
            <div className="settings-stack">
              <div className="settings-grid-2">
                <label className="settings-field">
                  <span>City Name</span>
                  <input
                    type="text"
                    value={almanac.city.name}
                    onChange={(e) => onUpdateCity({ name: e.target.value })}
                  />
                </label>
                <label className="settings-field">
                  <span>State / Region</span>
                  <input
                    type="text"
                    value={almanac.city.stateOrRegion}
                    onChange={(e) => onUpdateCity({ stateOrRegion: e.target.value })}
                  />
                </label>
                <label className="settings-field">
                  <span>Founded Year</span>
                  <input
                    type="number"
                    className="mono"
                    value={almanac.city.foundedYear}
                    onChange={(e) =>
                      onUpdateCity({ foundedYear: Number(e.target.value) || 1800 })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span>Map Scale Unit</span>
                  <select
                    value={almanac.city.mapScaleUnit || 'mi'}
                    onChange={(e) =>
                      onUpdateCity({ mapScaleUnit: e.target.value as 'mi' | 'km' })
                    }
                  >
                    <option value="mi">Miles (mi)</option>
                    <option value="km">Kilometers (km)</option>
                  </select>
                </label>
              </div>

              <div className="settings-divider" />
              <div className="settings-section-label">Story-Nudge Mechanics</div>

              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={settings.nudges.showUnfiledCounter}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      nudges: { ...settings.nudges, showUnfiledCounter: e.target.checked },
                    })
                  }
                />
                <span>Show unfiled @mention counters</span>
              </label>

              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={settings.nudges.showTimelineGaps}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      nudges: { ...settings.nudges, showTimelineGaps: e.target.checked },
                    })
                  }
                />
                <span>Show timeline negative-space gaps</span>
              </label>

              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={settings.nudges.showMarginalia}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      nudges: { ...settings.nudges, showMarginalia: e.target.checked },
                    })
                  }
                />
                <span>Show dossier data-anomaly marginalia</span>
              </label>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="settings-stack">
              <div className="settings-section-label">Broadsheet Theme</div>
              <div className="theme-cards">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-card ${settings.theme === t.id ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ ...settings, theme: t.id })}
                  >
                    <div className="theme-swatch">
                      <span style={{ background: t.bg }} />
                      <span style={{ background: t.accent }} />
                    </div>
                    <div className="theme-info">
                      <div className="theme-name">{t.name}</div>
                      <div className="theme-desc">{t.desc}</div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="settings-divider" />
              <div className="settings-section-label">Dossier Editor Density</div>
              <div className="segmented-tabs">
                <button
                  type="button"
                  className={settings.editorDensity === 'compact' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ ...settings, editorDensity: 'compact' })}
                >
                  Compact
                </button>
                <button
                  type="button"
                  className={settings.editorDensity === 'comfortable' ? 'active' : ''}
                  onClick={() => onUpdateSettings({ ...settings, editorDensity: 'comfortable' })}
                >
                  Comfortable
                </button>
              </div>
            </div>
          )}

          {tab === 'map' && (
            <div className="settings-stack">
              <div className="settings-grid-2">
                <label className="settings-field">
                  <span>1 Grid Unit (miles)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0.05"
                    className="mono"
                    value={settings.map.gridUnitMiles}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        map: {
                          ...settings.map,
                          gridUnitMiles: Number(e.target.value) || 0.25,
                        },
                      })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span>Walk Speed (mph)</span>
                  <input
                    type="number"
                    min="1"
                    className="mono"
                    value={settings.map.walkMph}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        map: { ...settings.map, walkMph: Number(e.target.value) || 3 },
                      })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span>Transit Speed (mph)</span>
                  <input
                    type="number"
                    min="1"
                    className="mono"
                    value={settings.map.transitMph}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        map: { ...settings.map, transitMph: Number(e.target.value) || 14 },
                      })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span>Drive Speed (mph)</span>
                  <input
                    type="number"
                    min="1"
                    className="mono"
                    value={settings.map.driveMph}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        map: { ...settings.map, driveMph: Number(e.target.value) || 22 },
                      })
                    }
                  />
                </label>
              </div>

              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={settings.map.snapToGrid}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      map: { ...settings.map, snapToGrid: e.target.checked },
                    })
                  }
                />
                <span>Snap placed pins to grid</span>
              </label>
            </div>
          )}

          {tab === 'storage' && (
            <div className="settings-stack">
              <div className="settings-version-strip">
                <div className="settings-version-item">
                  <span className="settings-section-label">Version</span>
                  <span className="mono">v{sysInfo?.appVersion ?? '0.1.0'}</span>
                </div>
                <div className="settings-version-item">
                  <span className="settings-section-label">Build Number</span>
                  <span className="mono">Build {sysInfo?.buildNumber ?? 1}</span>
                </div>
              </div>

              <div className="settings-section-label">Active City Folder</div>
              <div className="storage-path mono">{cityFolder || 'Loading…'}</div>

              <div className="storage-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => window.soundings.openCityFolder(almanac.city.slug)}
                >
                  <FolderOpen size={14} /> Open Folder
                </button>
                <button type="button" className="btn-ghost" onClick={handleBackupCity}>
                  <Download size={14} /> Backup City
                </button>
                <button type="button" className="btn-ghost" onClick={handleRestoreCity}>
                  <Upload size={14} /> Restore / Import
                </button>
                <button type="button" className="btn-ghost" onClick={handleCopySystemInfo}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy System Info'}
                </button>
              </div>
              {backupMsg && <div className="backup-toast mono">{backupMsg}</div>}

              <div className="settings-divider" />

              {/* City Integrity Check */}
              <div className="integrity-header">
                <div className="settings-section-label">City Integrity Check</div>
                <button type="button" className="btn-ghost btn-xs" onClick={handleRunCheck}>
                  <ShieldCheck size={13} /> Run Check
                </button>
              </div>

              {integrityReport && (
                <div className="integrity-box">
                  {!integrityReport.hasIssues ? (
                    <div className="integrity-clean">No structural issues found.</div>
                  ) : (
                    <ul className="integrity-list">
                      {integrityReport.orphanedDossiers.map((o) => (
                        <li key={`orp-${o.id}`} className="integrity-item">
                          <div>
                            <span className="integrity-tag mono">ORPHAN</span>
                            <span className="mono">{o.id}.md</span>
                          </div>
                          <div className="integrity-actions">
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => {
                                onSelectEntity({ id: o.id, type: o.type as EntityKind });
                                onClose();
                              }}
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => {
                                onArchiveOrphanDossier(o.id);
                                setIntegrityReport(null);
                              }}
                            >
                              Move to Archive
                            </button>
                            <button
                              type="button"
                              className="link-btn text-warn"
                              onClick={() => {
                                onDeleteOrphanDossier(o.id);
                                setIntegrityReport(null);
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      ))}

                      {integrityReport.brokenTokens.map((bt, idx) => (
                        <li key={`tok-${bt.dossierId}-${idx}`} className="integrity-item">
                          <div>
                            <span className="integrity-tag warn mono">BAD TOKEN</span>
                            <span className="mono">{`{{${bt.token}}}`}</span> in{' '}
                            <span className="mono">{bt.dossierId}</span>
                          </div>
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => {
                              onSelectEntity({ id: bt.dossierId, type: bt.entityType });
                              onClose();
                            }}
                          >
                            Open
                          </button>
                        </li>
                      ))}

                      {integrityReport.danglingWardRefs.map((dw) => (
                        <li key={`dw-${dw.kind}-${dw.id}`} className="integrity-item">
                          <div>
                            <span className="integrity-tag warn mono">MISSING NEIGHBORHOOD</span>
                            <span>{dw.name}</span>{' '}
                            <span className="mono">({dw.missingWardId})</span>
                          </div>
                          <select
                            className="integrity-select"
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) {
                                onReassignDanglingWard(dw.kind, dw.id, e.target.value);
                                setIntegrityReport(null);
                              }
                            }}
                          >
                            <option value="">Reassign…</option>
                            {almanac.wards
                              .filter((w) => !w.archived)
                              .map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))}
                          </select>
                        </li>
                      ))}

                      {integrityReport.ghostMentionCount > 0 && (
                        <li className="integrity-item">
                          <div>
                            <span className="integrity-tag mono">UNFILED</span>
                            <span>
                              {integrityReport.ghostMentionCount} ghost @mention(s)
                            </span>
                          </div>
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => {
                              onClose();
                              onOpenUnfiled();
                            }}
                          >
                            Review →
                          </button>
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              )}

              <div className="settings-divider" />

              {/* Collapsible Archived (N) */}
              <div className="archived-section">
                <button
                  type="button"
                  className="unplaced-toggle"
                  onClick={() => setArchivedOpen((v) => !v)}
                >
                  {archivedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <span className="mono">Archived ({archivedItems.length})</span>
                </button>

                {archivedOpen && (
                  <div className="archived-list">
                    {archivedItems.length === 0 ? (
                      <div className="integrity-clean">No archived records.</div>
                    ) : (
                      archivedItems.map((item) => (
                        <div key={`${item.kind}-${item.id}`} className="archived-row">
                          <div>
                            <span>{item.name}</span>{' '}
                            <span className="mono cell-sub">({item.kind})</span>
                          </div>
                          <div className="integrity-actions">
                            <button
                              type="button"
                              className="btn-ghost btn-xs"
                              onClick={() => onRestoreArchived(item.kind, item.id)}
                            >
                              <ArchiveRestore size={12} /> Restore
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-xs text-warn"
                              onClick={() => onDeleteArchivedPermanently(item.kind, item.id)}
                            >
                              <Trash2 size={12} /> Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
