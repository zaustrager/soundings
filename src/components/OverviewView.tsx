import React from 'react';
import type { AlmanacData, NavSection, SelectedEntity, UnfiledReference } from '../types/soundings';
import {
  getEras,
  getTotalPopulationForEra,
  getWardEraDelta,
  getWardPopulationForEra,
} from '../lib/almanacUtils';
import { EraSwitcher } from './EraSwitcher';

interface OverviewViewProps {
  almanac: AlmanacData;
  unfiled: UnfiledReference[];
  selectedEntity: SelectedEntity | null;
  activeEraId: string;
  showUnfiledCounter: boolean;
  onSelectEra: (eraId: string) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onNavigate: (section: NavSection) => void;
  onUpdateCity: (patch: Partial<AlmanacData['city']>) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  almanac,
  unfiled,
  selectedEntity,
  activeEraId,
  showUnfiledCounter,
  onSelectEra,
  onSelectEntity,
  onNavigate,
  onUpdateCity,
}) => {
  const eras = getEras(almanac);
  const totalPop = getTotalPopulationForEra(almanac, activeEraId);
  const years = almanac.timeline.map((e) => e.year);
  const minYear = years.length ? Math.min(...years) : almanac.city.foundedYear;
  const maxYear = years.length ? Math.max(...years) : new Date().getFullYear();

  return (
    <div className="view-stack">
      <div className="broadsheet-sheet">
        <div className="broadsheet-masthead">
          <div className="broadsheet-top-row">
            <div className="broadsheet-kicker mono">
              Incorporated {almanac.city.foundedYear} ·{' '}
              {almanac.city.stateOrRegion ? `${almanac.city.stateOrRegion} · ` : ''}
              Assessor &amp; Clerk Digest
            </div>
            <EraSwitcher eras={eras} activeEraId={activeEraId} onSelectEra={onSelectEra} />
          </div>
          <h1 className="broadsheet-title">
            {almanac.city.name}
            {almanac.city.stateOrRegion ? `, ${almanac.city.stateOrRegion}` : ''}
          </h1>
          <textarea
            className="broadsheet-notes-input"
            value={almanac.city.notes}
            onChange={(e) => onUpdateCity({ notes: e.target.value })}
            placeholder="Clerk's desk notes..."
            rows={2}
          />
        </div>

        {/* Compact Hairline-Ruled Monospace Summary Strip */}
        <div className="wire-summary-strip mono">
          <span>
            POP. ({activeEraId}) <strong>{totalPop.toLocaleString()}</strong>
          </span>
          <span className="strip-dot">·</span>
          <button type="button" className="strip-link" onClick={() => onNavigate('wards')}>
            {almanac.wards.length} NEIGHBORHOODS
          </button>
          <span className="strip-dot">·</span>
          <button type="button" className="strip-link" onClick={() => onNavigate('institutions')}>
            {almanac.institutions.length} INST.
          </button>
          <span className="strip-dot">·</span>
          <button type="button" className="strip-link" onClick={() => onNavigate('timeline')}>
            SPAN {almanac.timeline.length > 0 ? `${minYear}–${maxYear}` : '—'}
          </button>
          {showUnfiledCounter && (
            <>
              <span className="strip-dot">·</span>
              <span className={unfiled.length > 0 ? 'text-warn' : ''}>
                {unfiled.length} UNFILED REFS
              </span>
            </>
          )}
        </div>

        {/* Asymmetric Broadsheet Split: 1.4fr Wards Ledger | 0.85fr Dispatches */}
        <div className="broadsheet-split">
          <section className="broadsheet-col broadsheet-col-ledger">
            <div className="broadsheet-col-head">
              <h2>Neighborhoods &amp; Assessment Roll</h2>
            </div>
            {almanac.wards.length === 0 ? (
              <p className="empty-hint">No neighborhoods logged yet. Open Neighborhoods to add your first district.</p>
            ) : (
              <table className="wire-table">
                <thead>
                  <tr>
                    <th>Neighborhood</th>
                    <th className="num">Pop. ({activeEraId})</th>
                    <th className="num">Rent</th>
                  </tr>
                </thead>
                <tbody>
                  {almanac.wards.map((w) => {
                    const eraPop = getWardPopulationForEra(w, activeEraId, almanac);
                    const delta = getWardEraDelta(w, activeEraId, almanac);
                    return (
                      <tr
                        key={w.id}
                        className={selectedEntity?.id === w.id ? 'selected' : ''}
                        onClick={() => onSelectEntity({ id: w.id, type: 'ward' })}
                      >
                        <td>
                          <div className="cell-title">{w.name}</div>
                          <div className="cell-sub mono">{w.zoning}</div>
                        </td>
                        <td className="num">
                          <span className="mono">
                            {eraPop.unrecorded ? '—' : eraPop.population.toLocaleString()}
                          </span>
                          {delta && !eraPop.unrecorded && (
                            <div className={`delta-badge mono ${delta.pct < 0 ? 'neg' : 'pos'}`}>
                              {delta.label}
                            </div>
                          )}
                        </td>
                        <td className="num mono">${w.medianRent.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>

          <section className="broadsheet-col broadsheet-col-dispatches">
            <div className="broadsheet-col-head">
              <h2>Clerk&apos;s Dispatches</h2>
            </div>
            {almanac.timeline.length === 0 ? (
              <p className="empty-hint">No timeline events logged yet.</p>
            ) : (
              <ul className="dispatch-list">
                {[...almanac.timeline]
                  .sort((a, b) => b.year - a.year)
                  .slice(0, 5)
                  .map((evt) => (
                    <li key={evt.id} className="dispatch-item">
                      <span className="dispatch-year mono">{evt.year}</span>
                      <div>
                        <div className="dispatch-title">{evt.title}</div>
                        {evt.summary && <div className="dispatch-summary">{evt.summary}</div>}
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
