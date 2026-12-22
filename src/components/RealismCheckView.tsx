import React from 'react';
import { Plus } from 'lucide-react';
import type { AlmanacData, CityProfile } from '../types/soundings';
import {
  CITY_PROFILE_LABELS,
  computeMunicipalAudit,
  getEras,
  type AuditQuickAdd,
} from '../lib/almanacUtils';
import { EraSwitcher } from './EraSwitcher';

interface RealismCheckViewProps {
  almanac: AlmanacData;
  activeEraId: string;
  onSelectEra: (eraId: string) => void;
  onUpdateProfile: (profile: CityProfile) => void;
  onQuickAdd: (kind: AuditQuickAdd) => void;
}

export const RealismCheckView: React.FC<RealismCheckViewProps> = ({
  almanac,
  activeEraId,
  onSelectEra,
  onUpdateProfile,
  onQuickAdd,
}) => {
  const eras = getEras(almanac);
  const audit = computeMunicipalAudit(almanac, activeEraId);

  const statusClass = (status: string) => {
    switch (status) {
      case 'IN RANGE':
        return 'audit-status-ok';
      case 'LOW':
        return 'audit-status-low';
      case 'HIGH':
        return 'audit-status-high';
      default:
        return 'audit-status-na';
    }
  };

  return (
    <div className="view-stack">
      <div className="view-header">
        <div>
          <h1>Realism Check</h1>
          <p className="view-subtitle">
            Tier-adaptive municipal audit calibrated to{' '}
            <span className="mono">{audit.totalPopulation.toLocaleString()}</span> residents ({activeEraId}).
          </p>
        </div>
        <div className="view-header-actions">
          <EraSwitcher eras={eras} activeEraId={activeEraId} onSelectEra={onSelectEra} />
        </div>
      </div>

      {/* Classification & Profile Strip */}
      <div className="audit-tier-strip">
        <div className="audit-tier-info">
          <span className="audit-tier-kicker mono">CLASSIFICATION</span>
          <span className="audit-tier-name">{audit.tier.label}</span>
          <span className="audit-tier-range mono">({audit.tier.rangeLabel} pop.)</span>
        </div>

        <label className="audit-profile-select">
          <span className="mono">PROFILE</span>
          <select
            value={audit.profile}
            onChange={(e) => onUpdateProfile(e.target.value as CityProfile)}
          >
            {Object.entries(CITY_PROFILE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* 5 Clean Hairline-Ruled Broadsheet Audit Sections */}
      <div className="audit-sections">
        {audit.sections.map((section) => (
          <section key={section.id} className="wire-card">
            <div className="audit-section-head">
              <h2>{section.title}</h2>
            </div>
            <table className="wire-table audit-table">
              <thead>
                <tr>
                  <th>Benchmark</th>
                  <th className="num">Expected</th>
                  <th className="num">Logged</th>
                  <th>Status</th>
                  <th className="num" style={{ width: 84 }}></th>
                </tr>
              </thead>
              <tbody>
                {section.rows.map((row) => (
                  <tr key={row.id} className="audit-row">
                    <td className="cell-title">{row.label}</td>
                    <td className="num mono">
                      {row.status === 'N/A FOR TIER'
                        ? '—'
                        : row.expectedMin === row.expectedMax
                        ? row.expectedMin
                        : `${row.expectedMin}–${row.expectedMax}`}
                    </td>
                    <td className="num mono">{row.actual}</td>
                    <td>
                      <span className={`audit-cue mono ${statusClass(row.status)}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="num">
                      {row.status === 'LOW' && row.quickAdd && (
                        <button
                          type="button"
                          className="btn-ghost btn-xs"
                          onClick={() => onQuickAdd(row.quickAdd!)}
                        >
                          <Plus size={11} /> Add
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      {/* Quiet Story-Nudge Notes */}
      {audit.nudges.length > 0 && (
        <div className="audit-nudges">
          <div className="audit-nudges-label mono">PLANNING OBSERVATIONS</div>
          <ul>
            {audit.nudges.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
