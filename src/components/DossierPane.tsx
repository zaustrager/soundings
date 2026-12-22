import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ChevronDown, ChevronRight, Download, FileText, GitMerge, Plus, X } from 'lucide-react';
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
  Ward,
} from '../types/soundings';
import {
  CATEGORY_LABELS,
  DOSSIER_SCRAPS,
  SECTOR_LABELS,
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
  onSaveDossierBody: (entityId: string, entityType: EntityKind, body: string) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onCreateStubFromGhost: (token: string, normalizedId: string) => void;
  onArchiveEntity: (entity: SelectedEntity) => void;
  onMergeEntity: (source: SelectedEntity, target: SelectedEntity) => void;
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
  onSaveDossierBody,
  onSelectEntity,
  onCreateStubFromGhost,
  onArchiveEntity,
  onMergeEntity,
}) => {
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [draftBody, setDraftBody] = useState(dossier?.body ?? '');
  const [scrapOpen, setScrapOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTargetKey, setMergeTargetKey] = useState('');
  const [keepRawTokens, setKeepRawTokens] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [marginaliaOpen, setMarginaliaOpen] = useState(true);
  const [dirty, setDirty] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraftBody(dossier?.body ?? '');
    setDirty(false);
    setScrapOpen(false);
    setExportOpen(false);
    setMergeOpen(false);
    setExportNotice(null);
  }, [selected.id, selected.type, dossier?.body]);

  // Debounced auto-save when editing
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => {
      onSaveDossierBody(selected.id, selected.type, draftBody);
      setDirty(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [dirty, draftBody, selected.id, selected.type, onSaveDossierBody]);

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

  const stub = useMemo(
    () =>
      selected.type === 'stub'
        ? (almanac.stubs || []).find((s) => s.id === selected.id)
        : undefined,
    [almanac.stubs, selected]
  );

  const title = ward?.name || institution?.name || business?.name || stub?.name || selected.id;
  const wordCount = useMemo(() => countWords(draftBody), [draftBody]);
  const currentEraId = getCurrentEraId(almanac);
  const isHistoricalEra = activeEraId !== currentEraId;
  const marginalia = useMemo(
    () => computeMarginalia(selected.id, selected.type, almanac),
    [selected.id, selected.type, almanac]
  );

  const mergeTargets = useMemo(() => {
    const list: { id: string; type: EntityKind; name: string }[] = [
      ...almanac.wards.filter((w) => !w.archived).map((w) => ({ id: w.id, type: 'ward' as const, name: w.name })),
      ...almanac.institutions
        .filter((i) => !i.archived)
        .map((i) => ({ id: i.id, type: 'institution' as const, name: i.name })),
      ...(almanac.businesses || [])
        .filter((b) => !b.archived)
        .map((b) => ({ id: b.id, type: 'business' as const, name: b.name })),
    ];
    return list.filter((t) => !(t.id === selected.id && t.type === selected.type));
  }, [almanac.wards, almanac.institutions, almanac.businesses, selected]);

  const handleConfirmMerge = () => {
    if (!mergeTargetKey) return;
    const [tType, ...rest] = mergeTargetKey.split(':');
    const tId = rest.join(':');
    if (!tId) return;
    onMergeEntity(selected, { id: tId, type: tType as EntityKind });
    setMergeOpen(false);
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
    // Match {{token}}, @mention, **bold**, *italic*, `code`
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

  return (
    <div className="dossier-pane">
      <div className="dossier-top-bar">
        <div className="dossier-title-group">
          <span className="entity-type-tag mono">
            {selected.type === 'ward' ? 'neighborhood' : selected.type}
          </span>
          <h2 className="dossier-entity-title">{title}</h2>
          <span className="dossier-entity-id mono">{selected.id}</span>
        </div>
        <div className="dossier-top-actions">
          <div className="scrap-dropdown-wrap">
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => {
                setMergeOpen((v) => !v);
                setExportOpen(false);
              }}
              title="Merge this record into another entity"
            >
              <GitMerge size={12} /> Merge into…
            </button>
            {mergeOpen && (
              <div className="export-popover merge-popover">
                <span className="settings-section-label">Merge target</span>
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
                <button
                  type="button"
                  className="btn-primary btn-xs"
                  disabled={!mergeTargetKey}
                  onClick={handleConfirmMerge}
                >
                  Confirm Merge
                </button>
              </div>
            )}
          </div>
          {selected.type !== 'stub' && (
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => onArchiveEntity(selected)}
              title="Archive record"
            >
              <Archive size={12} />
            </button>
          )}
          <div className="scrap-dropdown-wrap">
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => {
                setExportOpen((v) => !v);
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
          <button type="button" className="icon-btn" onClick={onClose} title="Close dossier pane">
            <X size={16} />
          </button>
        </div>
      </div>
      {exportNotice && <div className="export-toast mono">{exportNotice}</div>}

      {/* Live Almanac <-> Dossier Structured Stats Header */}
      {ward && (
        <div className="stats-header">
          <label className="stat-field">
            <span>Population</span>
            <input
              type="number"
              className="mono"
              value={ward.population}
              onChange={(e) =>
                onUpdateWard(ward.id, { population: Number(e.target.value) || 0 })
              }
            />
          </label>
          <label className="stat-field">
            <span>Median Rent ($)</span>
            <input
              type="number"
              className="mono"
              value={ward.medianRent}
              onChange={(e) =>
                onUpdateWard(ward.id, { medianRent: Number(e.target.value) || 0 })
              }
            />
          </label>
          <label className="stat-field">
            <span>Founded</span>
            <input
              type="number"
              className="mono"
              value={ward.foundedYear}
              onChange={(e) =>
                onUpdateWard(ward.id, { foundedYear: Number(e.target.value) || 0 })
              }
            />
          </label>
          <label className="stat-field">
            <span>Area (sq mi)</span>
            <input
              type="number"
              step="0.1"
              className="mono"
              value={ward.areaSqMi}
              onChange={(e) =>
                onUpdateWard(ward.id, { areaSqMi: Number(e.target.value) || 0 })
              }
            />
          </label>
          <label className="stat-field stat-field-wide">
            <span>Zoning</span>
            <input
              type="text"
              value={ward.zoning}
              onChange={(e) => onUpdateWard(ward.id, { zoning: e.target.value })}
            />
          </label>
          {isHistoricalEra && (
            <label className="stat-field">
              <span>{activeEraId} Snapshot Pop.</span>
              <input
                type="number"
                className="mono"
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
            </label>
          )}
        </div>
      )}

      {institution && (
        <div className="stats-header">
          <label className="stat-field">
            <span>Category</span>
            <select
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
          </label>
          <label className="stat-field">
            <span>Neighborhood</span>
            <select
              value={institution.wardId}
              onChange={(e) =>
                onUpdateInstitution(institution.id, { wardId: e.target.value })
              }
            >
              <option value="">Unassigned</option>
              {almanac.wards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="stat-field">
            <span>Status</span>
            <select
              value={institution.status}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  status: e.target.value as Institution['status'],
                })
              }
            >
              <option value="Active">Active</option>
              <option value="Defunct">Defunct</option>
              <option value="Planned">Planned</option>
            </select>
          </label>
          <label className="stat-field">
            <span>Staff</span>
            <input
              type="number"
              className="mono"
              value={institution.staffCount}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  staffCount: Number(e.target.value) || 0,
                })
              }
            />
          </label>
          <label className="stat-field">
            <span>Budget ($)</span>
            <input
              type="number"
              className="mono"
              value={institution.annualBudget}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  annualBudget: Number(e.target.value) || 0,
                })
              }
            />
          </label>
          <label className="stat-field">
            <span>Founded</span>
            <input
              type="number"
              className="mono"
              value={institution.foundedYear}
              onChange={(e) =>
                onUpdateInstitution(institution.id, {
                  foundedYear: Number(e.target.value) || 0,
                })
              }
            />
          </label>
        </div>
      )}

      {business && (
        <div className="stats-header">
          <label className="stat-field">
            <span>Sector</span>
            <select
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
          </label>
          <label className="stat-field">
            <span>Neighborhood</span>
            <select
              value={business.wardId}
              onChange={(e) =>
                onUpdateBusiness(business.id, { wardId: e.target.value })
              }
            >
              <option value="">Unassigned</option>
              {almanac.wards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="stat-field">
            <span>Status</span>
            <select
              value={business.status}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  status: e.target.value as BusinessStatus,
                })
              }
            >
              <option value="operating">Operating</option>
              <option value="closed">Closed</option>
              <option value="vacant">Vacant</option>
              <option value="relocated">Relocated</option>
            </select>
          </label>
          <label className="stat-field">
            <span>Employees</span>
            <input
              type="number"
              className="mono"
              value={business.employees ?? 0}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  employees: Number(e.target.value) || 0,
                })
              }
            />
          </label>
          <label className="stat-field">
            <span>Opened</span>
            <input
              type="number"
              className="mono"
              value={business.openedYear ?? ''}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  openedYear: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </label>
          <label className="stat-field">
            <span>Closed</span>
            <input
              type="number"
              className="mono"
              value={business.closedYear ?? ''}
              onChange={(e) =>
                onUpdateBusiness(business.id, {
                  closedYear: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </label>
          <label className="stat-field stat-field-wide">
            <span>Owner</span>
            <input
              type="text"
              value={business.owner ?? ''}
              onChange={(e) =>
                onUpdateBusiness(business.id, { owner: e.target.value })
              }
            />
          </label>
          <label className="stat-field">
            <span>Former Use</span>
            <input
              type="text"
              value={business.formerUse ?? ''}
              onChange={(e) =>
                onUpdateBusiness(business.id, { formerUse: e.target.value })
              }
            />
          </label>
        </div>
      )}

      {/* Editor / Preview Toolbar */}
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
