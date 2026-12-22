import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { AlmanacData, SelectedEntity, TimelineEvent, Ward } from '../types/soundings';
import { getEras, toSlug } from '../lib/almanacUtils';
import { EraSwitcher } from './EraSwitcher';

interface TimelineViewProps {
  almanac: AlmanacData;
  events: TimelineEvent[];
  wards: Ward[];
  activeEraId: string;
  showTimelineGaps: boolean;
  onSelectEra: (eraId: string) => void;
  onAddEvent: (event: TimelineEvent) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
}

const GAP_THRESHOLD_YEARS = 7;

export const TimelineView: React.FC<TimelineViewProps> = ({
  almanac,
  events,
  wards,
  activeEraId,
  showTimelineGaps,
  onSelectEra,
  onAddEvent,
  onSelectEntity,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [year, setYear] = useState('1996');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TimelineEvent['category']>('civic');
  const [significance, setSignificance] = useState<'major' | 'minor'>('major');
  const [wardId, setWardId] = useState(wards[0]?.id || '');
  const [summary, setSummary] = useState('');

  const eras = getEras(almanac);
  const activeEraObj = eras.find((e) => e.id === activeEraId);
  const cutoffYear = activeEraObj && !activeEraObj.isCurrent ? activeEraObj.year : null;

  const sorted = [...events]
    .filter((e) => (cutoffYear ? e.year <= cutoffYear : true))
    .sort((a, b) => a.year - b.year);

  const openAddForYear = (suggestedYear: number) => {
    setYear(String(suggestedYear));
    setShowAdd(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const yr = Number(year) || new Date().getFullYear();
    onAddEvent({
      id: `evt-${yr}-${toSlug(title).slice(0, 24)}`,
      year: yr,
      title: title.trim(),
      category,
      significance,
      wardId: wardId || undefined,
      summary: summary.trim(),
    });
    setTitle('');
    setSummary('');
    setShowAdd(false);
  };

  const wardName = (id?: string) => (id ? wards.find((w) => w.id === id)?.name : undefined);

  return (
    <div className="view-stack">
      <div className="view-header">
        <div>
          <h1>Timeline</h1>
          <p className="view-subtitle">Chronological municipal docket, 1920–present.</p>
        </div>
        <div className="view-header-actions">
          <EraSwitcher eras={eras} activeEraId={activeEraId} onSelectEra={onSelectEra} />
          <button className="btn-primary" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> Add Event
          </button>
        </div>
      </div>

      {showAdd && (
        <form className="inline-form timeline-form" onSubmit={handleSubmit}>
          <input
            type="number"
            placeholder="Year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            style={{ width: 90 }}
            required
          />
          <input
            type="text"
            placeholder="Event headline"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{ flex: 2 }}
            required
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as TimelineEvent['category'])}
          >
            <option value="civic">Civic</option>
            <option value="economic">Economic</option>
            <option value="infrastructure">Infrastructure</option>
            <option value="institution">Institution</option>
            <option value="incident">Incident</option>
          </select>
          <select
            value={significance}
            onChange={(e) => setSignificance(e.target.value as 'major' | 'minor')}
          >
            <option value="major">Major</option>
            <option value="minor">Minor</option>
          </select>
          <select value={wardId} onChange={(e) => setWardId(e.target.value)}>
            <option value="">Citywide</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Brief docket note..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            style={{ flex: 3 }}
          />
          <button type="submit" className="btn-primary">
            Log Event
          </button>
          <button type="button" className="btn-ghost" onClick={() => setShowAdd(false)}>
            Cancel
          </button>
        </form>
      )}

      <div className="docket-stream">
        {sorted.length === 0 ? (
          <p className="empty-hint">No timeline events logged up to {cutoffYear || 'present'}.</p>
        ) : (
          sorted.map((evt, idx) => {
            const prev = idx > 0 ? sorted[idx - 1] : null;
            const gapYears = prev ? evt.year - prev.year : 0;
            const unfiledSpan = gapYears - 1;
            const hasGap = showTimelineGaps && prev && unfiledSpan >= GAP_THRESHOLD_YEARS;
            const gapStart = prev ? prev.year + 1 : 0;
            const gapEnd = evt.year - 1;
            const midYear = prev ? Math.round((prev.year + evt.year) / 2) : evt.year;
            const wName = wardName(evt.wardId);
            const isMinor = evt.significance === 'minor';
            const newDecade =
              prev && Math.floor(prev.year / 20) !== Math.floor(evt.year / 20) && !hasGap;

            return (
              <React.Fragment key={evt.id}>
                {newDecade && <div className="docket-era-rule" />}

                {hasGap && (
                  <div className="docket-gap-row">
                    <div className="docket-year-col" />
                    <div className="docket-spine-col">
                      <span className="docket-gap-tick" />
                    </div>
                    <div className="docket-gap-inline">
                      <span>
                        — <span className="mono">{unfiledSpan}</span> yrs unfiled (
                        <span className="mono">
                          {gapStart}–{gapEnd}
                        </span>
                        )
                      </span>
                      <button
                        type="button"
                        className="docket-gap-add"
                        onClick={() => openAddForYear(midYear)}
                      >
                        + Add event
                      </button>
                    </div>
                  </div>
                )}

                <div className={`docket-row ${isMinor ? 'docket-row-minor' : ''}`}>
                  <div className="docket-year-col">
                    <span className="docket-year mono">{evt.year}</span>
                  </div>
                  <div className="docket-spine-col">
                    <span className={`docket-dot ${isMinor ? 'minor' : ''}`} />
                  </div>
                  <div className="docket-entry-body">
                    <div className="docket-entry-head">
                      <span className="docket-title">{evt.title}</span>
                      <span className="docket-meta">
                        {evt.category.toUpperCase()}
                        {' / '}
                        {wName && evt.wardId ? (
                          <button
                            type="button"
                            className="docket-ward-link"
                            onClick={() =>
                              onSelectEntity({ id: evt.wardId!, type: 'ward' })
                            }
                          >
                            {wName.toUpperCase()}
                          </button>
                        ) : (
                          'CITYWIDE'
                        )}
                      </span>
                    </div>
                    {evt.summary && <p className="docket-summary">{evt.summary}</p>}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>
    </div>
  );
};
