import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type {
  AlmanacData,
  DossierFile,
  SelectedEntity,
  UnfiledReference,
} from '../types/soundings';

interface QuickSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  almanac: AlmanacData;
  dossiers: Record<string, DossierFile>;
  unfiled: UnfiledReference[];
  onSelectEntity: (entity: SelectedEntity) => void;
  onCreateStubAndOpen: (token: string, normalizedId: string) => void;
  onJumpToTimeline: () => void;
}

interface SearchHit {
  key: string;
  kind: 'Neighborhood' | 'Institution' | 'Business' | 'Site' | 'Stub' | 'Timeline' | 'Unfiled Ref';
  title: string;
  subtitle: string;
  action: () => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  isOpen,
  onClose,
  almanac,
  dossiers,
  unfiled,
  onSelectEntity,
  onCreateStubAndOpen,
  onJumpToTimeline,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchHit[] = [];

    for (const w of almanac.wards) {
      const body = dossiers[w.id]?.body || '';
      const haystack = `${w.name} ${w.id} ${w.zoning} ${w.summary} ${body}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `ward-${w.id}`,
          kind: 'Neighborhood',
          title: w.name,
          subtitle: `Pop. ${w.population.toLocaleString()} · ${w.zoning}`,
          action: () => {
            onSelectEntity({ id: w.id, type: 'ward' });
            onClose();
          },
        });
      }
    }

    for (const inst of almanac.institutions) {
      const body = dossiers[inst.id]?.body || '';
      const haystack = `${inst.name} ${inst.id} ${inst.category} ${inst.address} ${body}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `inst-${inst.id}`,
          kind: 'Institution',
          title: inst.name,
          subtitle: `${inst.status} · ${inst.address || inst.wardId}`,
          action: () => {
            onSelectEntity({ id: inst.id, type: 'institution' });
            onClose();
          },
        });
      }
    }

    for (const biz of almanac.businesses || []) {
      const body = dossiers[biz.id]?.body || '';
      const haystack = `${biz.name} ${biz.id} ${biz.sector} ${biz.status} ${biz.owner || ''} ${biz.formerUse || ''} ${body}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `biz-${biz.id}`,
          kind: 'Business',
          title: biz.name,
          subtitle: `${biz.sector} · ${biz.status}${biz.owner ? ` · ${biz.owner}` : ''}${biz.formerUse ? ` · Former: ${biz.formerUse}` : ''}`,
          action: () => {
            onSelectEntity({ id: biz.id, type: 'business' });
            onClose();
          },
        });
      }
    }

    for (const site of almanac.sites || []) {
      const body = dossiers[site.id]?.body || '';
      const haystack = `${site.name} ${site.id} ${site.category} ${site.significance || ''} ${site.notes || ''} ${body}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `site-${site.id}`,
          kind: 'Site',
          title: site.name,
          subtitle: `${site.category}${site.significance ? ` · ${site.significance}` : ''}`,
          action: () => {
            onSelectEntity({ id: site.id, type: 'site' });
            onClose();
          },
        });
      }
    }

    for (const stub of almanac.stubs || []) {
      const body = dossiers[stub.id]?.body || '';
      const haystack = `${stub.name} ${stub.id} ${body}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `stub-${stub.id}`,
          kind: 'Stub',
          title: stub.name,
          subtitle: `Filed stub dossier`,
          action: () => {
            onSelectEntity({ id: stub.id, type: 'stub' });
            onClose();
          },
        });
      }
    }

    for (const evt of almanac.timeline) {
      const haystack = `${evt.year} ${evt.title} ${evt.category} ${evt.summary}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `evt-${evt.id}`,
          kind: 'Timeline',
          title: `${evt.year} — ${evt.title}`,
          subtitle: evt.summary || evt.category,
          action: () => {
            onJumpToTimeline();
            onClose();
          },
        });
      }
    }

    for (const ref of unfiled) {
      const haystack = `@${ref.token} ${ref.normalizedId}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        list.push({
          key: `unfiled-${ref.normalizedId}`,
          kind: 'Unfiled Ref',
          title: `@${ref.token}`,
          subtitle: `Unfiled ghost mention in ${ref.mentionedInIds.length} dossier(s) — click to file stub`,
          action: () => {
            onCreateStubAndOpen(ref.token, ref.normalizedId);
            onClose();
          },
        });
      }
    }

    return list.slice(0, 24);
  }, [query, almanac, dossiers, unfiled, onSelectEntity, onCreateStubAndOpen, onJumpToTimeline, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="search-modal-input-row">
          <Search size={16} className="search-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search neighborhoods, institutions, timeline events, dossier prose, or @mentions..."
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && hits.length > 0) hits[0].action();
            }}
          />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close search">
            <X size={15} />
          </button>
        </div>

        <div className="search-results">
          {hits.length === 0 ? (
            <div className="search-empty">No matching records in {almanac.city.name}.</div>
          ) : (
            hits.map((hit) => (
              <button
                key={hit.key}
                type="button"
                className="search-hit"
                onClick={hit.action}
              >
                <span className={`search-kind mono ${hit.kind === 'Unfiled Ref' ? 'warn' : ''}`}>
                  {hit.kind}
                </span>
                <div className="search-hit-body">
                  <div className="search-hit-title">{hit.title}</div>
                  <div className="search-hit-sub">{hit.subtitle}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
