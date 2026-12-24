import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  GitMerge,
  MapPin,
  MoreHorizontal,
  Plus,
  StickyNote,
  X,
} from 'lucide-react';
import type {
  AlmanacData,
  Business,
  BusinessSector,
  BusinessStatus,
  DossierFile,
  EditorDensity,
  EntityKind,
  Institution,
  InstitutionCategory,
  SelectedEntity,
  Site,
  SiteCategory,
  StubEntity,
  Ward,
} from '../types/soundings';
import {
  CATEGORY_LABELS,
  DOSSIER_SCRAPS,
  SECTOR_LABELS,
  SITE_CATEGORY_LABELS,
  buildStandaloneDossierMarkdown,
  computeMarginalia,
  countWords,
  getCurrentEraId,
  resolveMention,
  resolveToken,
  type BacklinkItem,
} from '../lib/almanacUtils';

interface DossierPaneProps {
  selected: SelectedEntity;
  almanac: AlmanacData;
  dossier: DossierFile | undefined;
  backlinks: BacklinkItem[];
  activeEraId: string;
  showMarginalia: boolean;
  editorDensity: EditorDensity;
  onClose: () => void;
  onUpdateWard: (wardId: string, patch: Partial<Ward>) => void;
  onUpdateInstitution: (instId: string, patch: Partial<Institution>) => void;
  onUpdateBusiness: (bizId: string, patch: Partial<Business>) => void;
  onUpdateSite: (siteId: string, patch: Partial<Site>) => void;
  onUpdateStub: (stubId: string, patch: Partial<StubEntity>) => void;
  onSaveDossierBody: (entityId: string, entityType: EntityKind, body: string) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onCreateStubFromGhost: (token: string, normalizedId: string) => void;
  onArchiveEntity: (entity: SelectedEntity) => void;
  onMergeEntity: (source: SelectedEntity, target: SelectedEntity) => void;
  onViewOnMap: (x: number, y: number) => void;
}

export const DossierPane: React.FC<DossierPaneProps> = ({
  selected,
  almanac,
  dossier,
  backlinks,
  activeEraId,
  showMarginalia,
  editorDensity,
  onClose,
  onUpdateWard,
  onUpdateInstitution,
  onUpdateBusiness,
  onUpdateSite,
  onUpdateStub,
  onSaveDossierBody,
  onSelectEntity,
  onCreateStubFromGhost,
  onArchiveEntity,
  onMergeEntity,
  onViewOnMap,
}) => {
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [draftBody, setDraftBody] = useState(dossier?.body ?? '');
  const [scrapOpen, setScrapOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTargetKey, setMergeTargetKey] = useState('');
  const [keepRawTokens, setKeepRawTokens] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [briefCopied, setBriefCopied] = useState(false);
  const [marginaliaOpen, setMarginaliaOpen] = useState(true);
  const [dirty, setDirty] = useState(false);

  // Inline empty-field revealers
  const [showOwnerInput, setShowOwnerInput] = useState(false);
  const [showFormerUseInput, setShowFormerUseInput] = useState(false);
  const [showAddressInput, setShowAddressInput] = useState(false);
  const [showSigInput, setShowSigInput] = useState(false);

  // General Notes scratchpad
  const [notesDraft, setNotesDraft] = useState('');
  const [notesSavedPulse, setNotesSavedPulse] = useState(false);
  const notesDirtyRef = useRef(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const ward = useMemo(
    () => (selected.type === 'ward' ? almanac.wards.find((w) => w.id === selected.id) : undefined),
    [almanac.wards, selected]
  );

  const institution = useMemo(
    () =>
      selected.type === 'institution'
        ? almanac.institutions.find((i) => i.id === selected.id)
        : undefined,
    [almanac.institutions, selected]
  );

  const business = useMemo(
    () =>
      selected.type === 'business'
        ? (almanac.businesses || []).find((b) => b.id === selected.id)
        : undefined,
    [almanac.businesses, selected]
  );

  const site = useMemo(
    () =>
      selected.type === 'site'
        ? (almanac.sites || []).find((s) => s.id === selected.id)
        : undefined,
    [almanac.sites, selected]
  );

  const stub = useMemo(
    () =>
      selected.type === 'stub'
        ? (almanac.stubs || []).find((s) => s.id === selected.id)
        : undefined,
    [almanac.stubs, selected]
  );

  const currentNotes =
    ward?.notes ?? institution?.notes ?? business?.notes ?? site?.notes ?? stub?.notes ?? '';

  useEffect(() => {
    setDraftBody(dossier?.body ?? '');
    setDirty(false);
    setScrapOpen(false);
    setExportOpen(false);
    setOverflowOpen(false);
    setMergeOpen(false);
    setExportNotice(null);
    setBriefCopied(false);
    setShowOwnerInput(Boolean(business?.owner));
    setShowFormerUseInput(Boolean(business?.formerUse));
    setShowAddressInput(Boolean(institution?.address));
    setShowSigInput(Boolean(site?.significance));
    setNotesDraft(currentNotes);
    notesDirtyRef.current = false;
  }, [selected.id, selected.type, dossier?.body]);

  // Debounced auto-save for Markdown dossier
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => {
      onSaveDossierBody(selected.id, selected.type, draftBody);
      setDirty(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [dirty, draftBody, selected.id, selected.type, onSaveDossierBody]);

  // Debounced auto-save for General Notes scratchpad
  useEffect(() => {
    if (!notesDirtyRef.current) return;
    const timer = setTimeout(() => {
      if (selected.type === 'ward' && ward) {
        onUpdateWard(ward.id, { notes: notesDraft });
      } else if (selected.type === 'institution' && institution) {
        onUpdateInstitution(institution.id, { notes: notesDraft });
      } else if (selected.type === 'business' && business) {
        onUpdateBusiness(business.id, { notes: notesDraft });
      } else if (selected.type === 'site' && site) {
        onUpdateSite(site.id, { notes: notesDraft });
      } else if (selected.type === 'stub' && stub) {
        onUpdateStub(stub.id, { notes: notesDraft });
      }
      notesDirtyRef.current = false;
      setNotesSavedPulse(true);
      setTimeout(() => setNotesSavedPulse(false), 1800);
    }, 400);
    return () => clearTimeout(timer);
  }, [
    notesDraft,
    selected.type,
    ward,
    institution,
    business,
    site,
    stub,
    onUpdateWard,
    onUpdateInstitution,
    onUpdateBusiness,
    onUpdateSite,
    onUpdateStub,
  ]);

  const title =
    ward?.name || institution?.name || business?.name || site?.name || stub?.name || selected.id;
  const wordCount = useMemo(() => countWords(draftBody), [draftBody]);
  const currentEraId = getCurrentEraId(almanac);
  const isHistoricalEra = activeEraId !== currentEraId;
  const marginalia = useMemo(
    () => computeMarginalia(selected.id, selected.type, almanac),
    [selected.id, selected.type, almanac]
  );

  const mapCoords = useMemo(() => {
    if (ward && typeof ward.mapX === 'number' && typeof ward.mapY === 'number') {
      return { x: ward.mapX, y: ward.mapY };
    }
    if (institution && typeof institution.mapX === 'number' && typeof institution.mapY === 'number') {
      return { x: institution.mapX, y: institution.mapY };
    }
    if (business && typeof business.mapX === 'number' && typeof business.mapY === 'number') {
      return { x: business.mapX, y: business.mapY };
    }
    if (site && typeof site.mapX === 'number' && typeof site.mapY === 'number') {
      return { x: site.mapX, y: site.mapY };
    }
    return null;
  }, [ward, institution, business, site]);

  const mergeTargets = useMemo(() => {
    const list: { id: string; type: EntityKind; name: string }[] = [
      ...almanac.wards
        .filter((w) => !w.archived)
        .map((w) => ({ id: w.id, type: 'ward' as const, name: w.name })),
      ...almanac.institutions
        .filter((i) => !i.archived)
        .map((i) => ({ id: i.id, type: 'institution' as const, name: i.name })),
      ...(almanac.businesses || [])
        .filter((b) => !b.archived)
        .map((b) => ({ id: b.id, type: 'business' as const, name: b.name })),
      ...(almanac.sites || [])
        .filter((s) => !s.archived)
        .map((s) => ({ id: s.id, type: 'site' as const, name: s.name })),
    ];
    return list.filter((t) => !(t.id === selected.id && t.type === selected.type));
  }, [almanac.wards, almanac.institutions, almanac.businesses, almanac.sites, selected]);

  const handleConfirmMerge = () => {
    if (!mergeTargetKey) return;
    const [tType, ...rest] = mergeTargetKey.split(':');
    const tId = rest.join(':');
    if (!tId) return;
    onMergeEntity(selected, { id: tId, type: tType as EntityKind });
    setMergeOpen(false);
    setOverflowOpen(false);
  };

  const handleExportDossier = async () => {
    const md = buildStandaloneDossierMarkdown(
      selected.id,
      selected.type,
      draftBody,
      almanac,
      keepRawTokens
    );
    const savedPath = await window.soundings.exportDossierMarkdown(`${selected.id}.md`, md);
    setExportOpen(false);
    if (savedPath) {
      setExportNotice(`Exported to ${savedPath}`);
      setTimeout(() => setExportNotice(null), 3500);
    }
  };

  const handleCopyWireBrief = async () => {
    const lines: string[] = [`${title} (${almanac.city.name}${almanac.city.stateOrRegion ? `, ${almanac.city.stateOrRegion}` : ''})`];
    if (ward) {
      lines.push(`Neighborhood · ${ward.zoning} · Pop. ${ward.population.toLocaleString()} · Median Rent $${ward.medianRent.toLocaleString()} · Est. ${ward.foundedYear}`);
    } else if (institution) {
      const wName = almanac.wards.find((w) => w.id === institution.wardId)?.name || institution.wardId;
      lines.push(`${CATEGORY_LABELS[institution.category]} · ${wName} · ${institution.status} · ${institution.staffCount} staff · Est. ${institution.foundedYear}`);
    } else if (business) {
      const wName = almanac.wards.find((w) => w.id === business.wardId)?.name || business.wardId;
      lines.push(`${SECTOR_LABELS[business.sector]} · ${wName} · ${business.status}${business.employees != null ? ` · ${business.employees} employees` : ''}${business.openedYear ? ` · Est. ${business.openedYear}` : ''}`);
    } else if (site) {
      const wName = almanac.wards.find((w) => w.id === site.wardId)?.name || site.wardId;
      lines.push(`${SITE_CATEGORY_LABELS[site.category]} · ${wName}${site.yearBuilt ? ` · Built ${site.yearBuilt}` : ''}${site.significance ? ` · ${site.significance}` : ''}`);
    }
    if (notesDraft.trim()) {
      lines.push('', notesDraft.trim());
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    setBriefCopied(true);
    setTimeout(() => setBriefCopied(false), 2000);
  };

  const handleInsertScrap = (template: string) => {
    const next = draftBody.trimEnd() + template;
    setDraftBody(next);
    setDirty(true);
    setScrapOpen(false);
    setMode('edit');
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const handleLogMarginaliaNote = (note: string) => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const addition = `\n\n- **Desk Note (${dateStr}):** ${note} `;
    const next = draftBody.trimEnd() + addition;
    setDraftBody(next);
    onSaveDossierBody(selected.id, selected.type, next);
    setDirty(false);
    setMode('edit');
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const renderInlineTokensAndMentions = (text: string, keyPrefix: string): React.ReactNode[] => {
    const pattern =
      /(\{\{[^{}]+\}\}|(^|[\s([{"'—–-])@[A-Za-z0-9][A-Za-z0-9_-]{1,63}|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
    const nodes: React.ReactNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    let partIdx = 0;

    while ((match = pattern.exec(text)) !== null) {
      const fullMatch = match[0];
      const matchStart = match.index;

      if (matchStart > lastIdx) {
        nodes.push(text.slice(lastIdx, matchStart));
      }

      if (fullMatch.startsWith('{{') && fullMatch.endsWith('}}')) {
        const expr = fullMatch.slice(2, -2).trim();
        const { resolved, found } = resolveToken(expr, almanac);
        nodes.push(
          <span
            key={`${keyPrefix}-tok-${partIdx++}`}
            className={`token-badge mono ${found ? '' : 'token-unresolved'}`}
            title={found ? `Live token: {{${expr}}}` : `Unresolved token: {{${expr}}}`}
          >
            {resolved}
          </span>
        );
      } else if (fullMatch.includes('@')) {
        const atPos = fullMatch.indexOf('@');
        const leading = fullMatch.slice(0, atPos);
        const token = fullMatch.slice(atPos + 1);
        if (leading) nodes.push(leading);

        const res = resolveMention(token, almanac);
        if (res.found) {
          nodes.push(
            <button
              key={`${keyPrefix}-men-${partIdx++}`}
              type="button"
              className="mention-pill"
              title={`Open ${res.name} (${res.type})`}
              onClick={() => onSelectEntity({ id: res.id, type: res.type })}
            >
              @{token}
            </button>
          );
        } else {
          nodes.push(
            <button
              key={`${keyPrefix}-ghost-${partIdx++}`}
              type="button"
              className="ghost-pill"
              title={`Unfiled reference — click to create stub dossier for "${res.token}"`}
              onClick={() => onCreateStubFromGhost(res.token, res.normalizedId)}
            >
              @{token}
            </button>
          );
        }
      } else if (fullMatch.startsWith('**') && fullMatch.endsWith('**')) {
        nodes.push(
          <strong key={`${keyPrefix}-b-${partIdx++}`}>
            {renderInlineTokensAndMentions(fullMatch.slice(2, -2), `${keyPrefix}-b${partIdx}`)}
          </strong>
        );
      } else if (fullMatch.startsWith('*') && fullMatch.endsWith('*')) {
        nodes.push(
          <em key={`${keyPrefix}-i-${partIdx++}`}>
            {renderInlineTokensAndMentions(fullMatch.slice(1, -1), `${keyPrefix}-i${partIdx}`)}
          </em>
        );
      } else if (fullMatch.startsWith('`') && fullMatch.endsWith('`')) {
        nodes.push(
          <code key={`${keyPrefix}-c-${partIdx++}`} className="inline-code mono">
            {fullMatch.slice(1, -1)}
          </code>
        );
      }

      lastIdx = matchStart + fullMatch.length;
    }

    if (lastIdx < text.length) {
      nodes.push(text.slice(lastIdx));
    }
    return nodes;
  };

  const renderMarkdownPreview = (body: string): React.ReactNode => {
    if (!body.trim()) {
      return (
        <p className="empty-hint">
          No dossier prose yet. Switch to Edit or use “+ Insert scrap” to begin.
        </p>
      );
    }

    const lines = body.split(/\r?\n/);
    const elements: React.ReactNode[] = [];
    let listItems: string[] = [];
    let quoteLines: string[] = [];
    let blockKey = 0;

    const flushList = () => {
      if (listItems.length === 0) return;
      elements.push(
        <ul key={`ul-${blockKey++}`} className="dossier-ul">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineTokensAndMentions(item, `li-${blockKey}-${idx}`)}</li>
          ))}
        </ul>
      );
      listItems = [];
    };

    const flushQuote = () => {
      if (quoteLines.length === 0) return;
      elements.push(
        <blockquote key={`bq-${blockKey++}`} className="dossier-quote">
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInlineTokensAndMentions(ql, `bq-${blockKey}-${idx}`)}</p>
          ))}
        </blockquote>
      );
      quoteLines = [];
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('> ')) {
        flushList();
        quoteLines.push(trimmed.slice(2));
        continue;
      } else {
        flushQuote();
      }

      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        listItems.push(trimmed.slice(2));
        continue;
      } else {
        flushList();
      }

      if (!trimmed) continue;

      if (trimmed.startsWith('### ')) {
        elements.push(
          <h3 key={`h3-${blockKey++}`} className="dossier-h3">
            {renderInlineTokensAndMentions(trimmed.slice(4), `h3-${blockKey}`)}
          </h3>
        );
      } else if (trimmed.startsWith('## ')) {
        elements.push(
          <h2 key={`h2-${blockKey++}`} className="dossier-h2">
            {renderInlineTokensAndMentions(trimmed.slice(3), `h2-${blockKey}`)}
          </h2>
        );
      } else if (trimmed.startsWith('# ')) {
        elements.push(
          <h1 key={`h1-${blockKey++}`} className="dossier-h1">
            {renderInlineTokensAndMentions(trimmed.slice(2), `h1-${blockKey}`)}
          </h1>
        );
      } else {
        elements.push(
          <p key={`p-${blockKey++}`} className="dossier-p">
            {renderInlineTokensAndMentions(line, `p-${blockKey}`)}
          </p>
        );
      }
    }

    flushList();
    flushQuote();
    return elements;
  };

  const typeDisplay = selected.type === 'ward' ? 'NEIGHBORHOOD' : selected.type.toUpperCase();

  return (
    <div className="dossier-pane">
      {/* Stacked Title Header + Overflow Menu */}
      <div className="dossier-top-bar">
        <div className="dossier-title-stack">
          <h2 className="dossier-entity-title">{title}</h2>
          <div className="dossier-subtitle-meta mono">
            <span className="entity-type-tag">{typeDisplay}</span>
            <span className="dossier-entity-id">{selected.id}</span>
          </div>
        </div>

        <div className="dossier-top-actions">
          <div className="scrap-dropdown-wrap">
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => {
                setExportOpen((v) => !v);
                setOverflowOpen(false);
                setMergeOpen(false);
              }}
              title="Export standalone Markdown"
            >
              <Download size={12} /> Export
            </button>
            {exportOpen && (
              <div className="export-popover">
                <label className="export-checkbox">
                  <input
                    type="checkbox"
                    checked={keepRawTokens}
                    onChange={(e) => setKeepRawTokens(e.target.checked)}
                  />
                  <span>Keep raw {'{{tokens}}'}</span>
                </label>
                <button type="button" className="btn-primary btn-xs" onClick={handleExportDossier}>
                  Export .md
                </button>
              </div>
            )}
          </div>

          <div className="scrap-dropdown-wrap">
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setOverflowOpen((v) => !v);
                setExportOpen(false);
                setMergeOpen(false);
              }}
              title="More actions"
              aria-label="More actions"
            >
              <MoreHorizontal size={16} />
            </button>
            {overflowOpen && (
              <div className="scrap-menu">
                <button
                  type="button"
                  onClick={() => {
                    setMergeOpen(true);
                    setOverflowOpen(false);
                  }}
                >
                  <GitMerge size={13} /> Merge into…
                </button>
                {selected.type !== 'stub' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverflowOpen(false);
                      onArchiveEntity(selected);
                    }}
                  >
                    <Archive size={13} /> Archive record
                  </button>
                )}
              </div>
            )}
            {mergeOpen && (
              <div className="export-popover merge-popover">
                <span className="settings-section-label">Merge into target</span>
                <select
                  value={mergeTargetKey}
                  onChange={(e) => setMergeTargetKey(e.target.value)}
                >
                  <option value="">Select target…</option>
                  {mergeTargets.map((t) => (
                    <option key={`${t.type}:${t.id}`} value={`${t.type}:${t.id}`}>
                      {t.name} ({t.type === 'ward' ? 'neighborhood' : t.type})
                    </option>
                  ))}
                </select>
                <div className="merge-actions-row">
                  <button
                    type="button"
                    className="btn-ghost btn-xs"
                    onClick={() => setMergeOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-xs"
                    disabled={!mergeTargetKey}
                    onClick={handleConfirmMerge}
                  >
                    Confirm Merge
                  </button>
                </div>
              </div>
            )}
          </div>

          <button type="button" className="icon-btn" onClick={onClose} title="Close dossier pane">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Mini Quick-Actions Strip */}
      <div className="quick-actions-strip">
        <button
          type="button"
          className="quick-action-btn"
          onClick={() => notesRef.current?.focus()}
        >
          <StickyNote size={12} /> + Add Note
        </button>
        <button
          type="button"
          className="quick-action-btn"
          disabled={!mapCoords}
          title={mapCoords ? 'Jump to pin on Map' : 'Not placed on Map yet'}
          onClick={() => mapCoords && onViewOnMap(mapCoords.x, mapCoords.y)}
        >
          <MapPin size={12} /> View on Map
        </button>
        <button
          type="button"
          className="quick-action-btn"
          onClick={handleCopyWireBrief}
        >
          {briefCopied ? <Check size={12} /> : <Copy size={12} />}
          {briefCopied ? 'Copied Brief' : 'Copy Wire Brief'}
        </button>
      </div>

      {exportNotice && <div className="export-toast mono">{exportNotice}</div>}

      {/* Inline-Editable Fact Strip (replaces heavy form wall) */}
      {ward && (
        <div className="fact-strip">
          <div className="fact-item">
            <span className="fact-label">Pop.</span>
            <input
              type="number"
              className="fact-input mono"
              value={ward.population}
              onChange={(e) =>
                onUpdateWard(ward.id, { population: Number(e.target.value) || 0 })
              }
            />
          </div>
          <div className="fact-item">
            <span className="fact-label">Rent</span>
            <div className="fact-prefix-wrap">
              <span className="mono">$</span>
              <input
                type="number"
                className="fact-input mono"
                value={ward.medianRent}
                onChange={(e) =>
                  onUpdateWard(ward.id, { medianRent: Number(e.target.value) || 0 })
                }
              />
            </div>
          </div>
          <div className="fact-item">
            <span className="fact-label">Est.</span>
            <input
              type="number"
              className="fact-input mono"
              value={ward.foundedYear}
              onChange={(e) =>
                onUpdateWard(ward.id, { foundedYear: Number(e.target.value) || 0 })
              }
            />
          </div>
          <div className="fact-item">
            <span className="fact-label">Area</span>
            <div className="fact-prefix-wrap">
              <input
                type="number"
                step="0.1"
                className="fact-input mono"
                style={{ width: 48 }}
                value={ward.areaSqMi}
                onChange={(e) =>
                  onUpdateWard(ward.id, { areaSqMi: Number(e.target.value) || 0 })
                }
              />
              <span className="mono">sq mi</span>
            </div>
          </div>
          <div className="fact-item fact-item-wide">
            <span className="fact-label">Zoning</span>
            <input
              type="text"
              className="fact-input"
              value={ward.zoning}
              onChange={(e) => onUpdateWard(ward.id, { zoning: e.target.value })}
            />
          </div>
          {isHistoricalEra && (
            <div className="fact-item">
              <span className="fact-label">{activeEraId} Pop.</span>
              <input
                type="number"
                className="fact-input mono"
                value={ward.snapshots?.[activeEraId]?.population ?? ''}
                placeholder={String(ward.population)}
                onChange={(e) => {
                  const val = e.target.value === '' ? undefined : Number(e.target.value);
                  onUpdateWard(ward.id, {
                    snapshots: {
                      ...(ward.snapshots || {}),
                      [activeEraId]: {
                        ...(ward.snapshots?.[activeEraId] || {}),
                        population: val,
                      },
                    },
                  });
                }}
              />
            </div>
          )}
        </div>
      )}

      {institution && (
        <div className="fact-strip">
          <div className="fact-item">
            <span className="fact-label">Category</span>
            <select
              className="fact-input"
              value={institution.category}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  category: e.target.value as InstitutionCategory,
                })
              }
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Neighborhood</span>
            <select
              className="fact-input"
              value={institution.wardId}
              onChange={(e) =>
                onUpdateInstitution(institution.id, { wardId: e.target.value })
              }
            >
              <option value="">Unassigned</option>
              {almanac.wards
                .filter((w) => !w.archived)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Status</span>
            <select
              className="fact-input"
              value={institution.status}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  status: e.target.value as Institution['status'],
                })
              }
            >
              <option value="Active">● Active</option>
              <option value="Defunct">○ Defunct</option>
              <option value="Planned">○ Planned</option>
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Staff</span>
            <input
              type="number"
              className="fact-input mono"
              style={{ width: 64 }}
              value={institution.staffCount}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  staffCount: Number(e.target.value) || 0,
                })
              }
            />
          </div>
          <div className="fact-item">
            <span className="fact-label">Budget</span>
            <div className="fact-prefix-wrap">
              <span className="mono">$</span>
              <input
                type="number"
                className="fact-input mono"
                style={{ width: 88 }}
                value={institution.annualBudget}
                onChange={(e) =>
                  onUpdateInstitution(institution.id, {
                    annualBudget: Number(e.target.value) || 0,
                  })
                }
              />
            </div>
          </div>
          <div className="fact-item">
            <span className="fact-label">Est.</span>
            <input
              type="number"
              className="fact-input mono"
              style={{ width: 64 }}
              value={institution.foundedYear}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  foundedYear: Number(e.target.value) || 0,
                })
              }
            />
          </div>
          {showAddressInput || institution.address ? (
            <div className="fact-item fact-item-wide">
              <span className="fact-label">Address</span>
              <input
                type="text"
                className="fact-input"
                value={institution.address}
                placeholder="Street address..."
                onChange={(e) =>
                  onUpdateInstitution(institution.id, { address: e.target.value })
                }
              />
            </div>
          ) : (
            <button
              type="button"
              className="fact-add-link"
              onClick={() => setShowAddressInput(true)}
            >
              + Add address
            </button>
          )}
        </div>
      )}

      {business && (
        <div className="fact-strip">
          <div className="fact-item">
            <span className="fact-label">Sector</span>
            <select
              className="fact-input"
              value={business.sector}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  sector: e.target.value as BusinessSector,
                })
              }
            >
              {Object.entries(SECTOR_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Neighborhood</span>
            <select
              className="fact-input"
              value={business.wardId}
              onChange={(e) =>
                onUpdateBusiness(business.id, { wardId: e.target.value })
              }
            >
              <option value="">Unassigned</option>
              {almanac.wards
                .filter((w) => !w.archived)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Status</span>
            <select
              className="fact-input"
              value={business.status}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  status: e.target.value as BusinessStatus,
                })
              }
            >
              <option value="operating">● Operating</option>
              <option value="closed">○ Closed</option>
              <option value="vacant">○ Vacant</option>
              <option value="relocated">○ Relocated</option>
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Employees</span>
            <input
              type="number"
              className="fact-input mono"
              style={{ width: 64 }}
              value={business.employees ?? 0}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  employees: Number(e.target.value) || 0,
                })
              }
            />
          </div>
          <div className="fact-item">
            <span className="fact-label">Est.</span>
            <input
              type="number"
              className="fact-input mono"
              style={{ width: 64 }}
              value={business.openedYear ?? ''}
              placeholder="Year"
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  openedYear: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </div>
          {(business.status === 'closed' || business.closedYear != null) && (
            <div className="fact-item">
              <span className="fact-label">Closed</span>
              <input
                type="number"
                className="fact-input mono"
                style={{ width: 64 }}
                value={business.closedYear ?? ''}
                placeholder="Year"
                onChange={(e) =>
                  onUpdateBusiness(business.id, {
                    closedYear: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
            </div>
          )}
          {showOwnerInput || business.owner ? (
            <div className="fact-item">
              <span className="fact-label">Owner</span>
              <input
                type="text"
                className="fact-input"
                value={business.owner ?? ''}
                placeholder="Owner name..."
                onChange={(e) =>
                  onUpdateBusiness(business.id, { owner: e.target.value })
                }
              />
            </div>
          ) : (
            <button
              type="button"
              className="fact-add-link"
              onClick={() => setShowOwnerInput(true)}
            >
              + Add owner
            </button>
          )}
          {showFormerUseInput || business.formerUse ? (
            <div className="fact-item">
              <span className="fact-label">Former Use</span>
              <input
                type="text"
                className="fact-input"
                value={business.formerUse ?? ''}
                placeholder="Former building use..."
                onChange={(e) =>
                  onUpdateBusiness(business.id, { formerUse: e.target.value })
                }
              />
            </div>
          ) : (
            <button
              type="button"
              className="fact-add-link"
              onClick={() => setShowFormerUseInput(true)}
            >
              + Add former use
            </button>
          )}
        </div>
      )}

      {site && (
        <div className="fact-strip">
          <div className="fact-item">
            <span className="fact-label">Category</span>
            <select
              className="fact-input"
              value={site.category}
              onChange={(e) =>
                onUpdateSite(site.id, { category: e.target.value as SiteCategory })
              }
            >
              {Object.entries(SITE_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Neighborhood</span>
            <select
              className="fact-input"
              value={site.wardId}
              onChange={(e) => onUpdateSite(site.id, { wardId: e.target.value })}
            >
              <option value="">Unassigned</option>
              {almanac.wards
                .filter((w) => !w.archived)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="fact-item">
            <span className="fact-label">Built</span>
            <input
              type="number"
              className="fact-input mono"
              style={{ width: 64 }}
              value={site.yearBuilt ?? ''}
              placeholder="Year"
              onChange={(e) =>
                onUpdateSite(site.id, {
                  yearBuilt: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </div>
          {showSigInput || site.significance ? (
            <div className="fact-item fact-item-wide">
              <span className="fact-label">Significance</span>
              <input
                type="text"
                className="fact-input"
                value={site.significance ?? ''}
                placeholder="Why it matters..."
                onChange={(e) =>
                  onUpdateSite(site.id, { significance: e.target.value })
                }
              />
            </div>
          ) : (
            <button
              type="button"
              className="fact-add-link"
              onClick={() => setShowSigInput(true)}
            >
              + Add significance
            </button>
          )}
        </div>
      )}

      {/* Always-Editable General Notes Scratchpad */}
      <div className="general-notes-box">
        <div className="general-notes-head">
          <span className="mono">GENERAL NOTES</span>
          {notesSavedPulse && <span className="notes-saved-pulse mono">Saved</span>}
        </div>
        <textarea
          ref={notesRef}
          className="general-notes-input"
          value={notesDraft}
          rows={2}
          placeholder="Click to jot quick desk notes, rumors, or reminders..."
          onChange={(e) => {
            setNotesDraft(e.target.value);
            notesDirtyRef.current = true;
          }}
        />
      </div>

      {/* Formatted Dossier Toolbar */}
      <div className="dossier-toolbar">
        <div className="segmented-tabs">
          <button
            type="button"
            className={mode === 'preview' ? 'active' : ''}
            onClick={() => setMode('preview')}
          >
            Preview
          </button>
          <button
            type="button"
            className={mode === 'edit' ? 'active' : ''}
            onClick={() => setMode('edit')}
          >
            Edit Markdown
          </button>
        </div>

        <div className="dossier-toolbar-right">
          <div className="scrap-dropdown-wrap">
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => setScrapOpen((v) => !v)}
            >
              <Plus size={12} /> Insert scrap
            </button>
            {scrapOpen && (
              <div className="scrap-menu">
                {DOSSIER_SCRAPS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleInsertScrap(s.template)}
                  >
                    <FileText size={13} /> {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="save-status mono">
            {dirty ? 'Saving…' : dossier?.frontmatter.updated ? `Saved ${dossier.frontmatter.updated}` : 'Ready'}
          </span>
        </div>
      </div>

      {/* Main Dossier Body */}
      <div className={`dossier-body-scroll density-${editorDensity}`}>
        {mode === 'preview' ? (
          <div className="dossier-prose">{renderMarkdownPreview(draftBody)}</div>
        ) : (
          <textarea
            ref={textareaRef}
            className="dossier-textarea mono"
            value={draftBody}
            onChange={(e) => {
              setDraftBody(e.target.value);
              setDirty(true);
            }}
            placeholder="Write dossier notes in Markdown. Use {{ward.id.population}} for live tokens and @EntityName to link records..."
          />
        )}

        {wordCount >= 450 && (
          <div className="length-hint">
            <span>Long entry ({wordCount} words) — consider exporting as a standalone draft.</span>
          </div>
        )}

        {/* Automatic Mentioned In Backlinks Footer */}
        <div className="dossier-footer-section">
          <div className="dossier-footer-title">
            Mentioned In <span className="mono">({backlinks.length})</span>
          </div>
          {backlinks.length === 0 ? (
            <p className="footer-muted">No other dossiers reference this record yet.</p>
          ) : (
            <div className="backlink-pills">
              {backlinks.map((bl) => (
                <button
                  key={bl.sourceId}
                  type="button"
                  className="mention-pill"
                  onClick={() => onSelectEntity({ id: bl.sourceId, type: bl.sourceType })}
                >
                  @{bl.sourceName}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Data-Anomaly Marginalia (Muted Collapsible Footer) */}
        {showMarginalia && marginalia.length > 0 && (
          <div className="marginalia-footer">
            <button
              type="button"
              className="marginalia-toggle"
              onClick={() => setMarginaliaOpen((v) => !v)}
            >
              {marginaliaOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span>Marginalia ({marginalia.length})</span>
            </button>
            {marginaliaOpen && (
              <ul className="marginalia-list">
                {marginalia.map((note, idx) => (
                  <li key={idx} className="marginalia-item">
                    <span>{note}</span>
                    <button
                      type="button"
                      className="marginalia-note-btn"
                      onClick={() => handleLogMarginaliaNote(note)}
                    >
                      + Log a note
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
