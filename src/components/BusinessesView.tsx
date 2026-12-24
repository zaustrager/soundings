import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowDown,
  ArrowUp,
  Factory,
  HeartPulse,
  Plus,
  ShoppingBag,
  ShoppingBasket,
  Store,
  Utensils,
  Wrench,
} from 'lucide-react';
import type {
  AlmanacData,
  Business,
  BusinessSector,
  BusinessStatus,
  SelectedEntity,
  Ward,
} from '../types/soundings';
import { SECTOR_LABELS, getEras, toSlug } from '../lib/almanacUtils';
import { EraSwitcher } from './EraSwitcher';

interface BusinessesViewProps {
  almanac: AlmanacData;
  businesses: Business[];
  wards: Ward[];
  activeEraId: string;
  selectedEntity: SelectedEntity | null;
  onSelectEra: (eraId: string) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onAddBusiness: (biz: Business) => void;
  onOpenRealism?: () => void;
}

type StatusFilter = 'all' | 'operating' | 'closed_vacant';
type SortKey = 'name' | 'employees' | 'openedYear';

export const BusinessesView: React.FC<BusinessesViewProps> = ({
  almanac,
  businesses,
  wards,
  activeEraId,
  selectedEntity,
  onSelectEra,
  onSelectEntity,
  onAddBusiness,
  onOpenRealism,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sectorFilter, setSectorFilter] = useState<BusinessSector | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [sector, setSector] = useState<BusinessSector>('retail');
  const [wardId, setWardId] = useState(wards[0]?.id || '');
  const [status, setStatus] = useState<BusinessStatus>('operating');
  const [openedYear, setOpenedYear] = useState('1980');
  const [employees, setEmployees] = useState('12');

  const eras = getEras(almanac);
  const activeEraObj = eras.find((e) => e.id === activeEraId);
  const eraYear = activeEraObj && !activeEraObj.isCurrent ? activeEraObj.year : null;

  const getEraStatus = (b: Business): { label: string; isInactive: boolean } => {
    if (eraYear !== null) {
      if (b.openedYear != null && eraYear < b.openedYear) {
        return { label: `Pre-open (${b.openedYear})`, isInactive: true };
      }
      if (b.closedYear != null && eraYear >= b.closedYear) {
        return { label: `Closed ${b.closedYear}`, isInactive: true };
      }
      if (b.status === 'vacant') {
        return { label: 'Vacant', isInactive: true };
      }
      return { label: 'Operating', isInactive: false };
    }

    if (b.status === 'closed') {
      return {
        label: b.closedYear ? `Closed ${b.closedYear}` : 'Closed',
        isInactive: true,
      };
    }
    if (b.status === 'vacant') return { label: 'Vacant', isInactive: true };
    if (b.status === 'relocated') return { label: 'Relocated', isInactive: true };
    return { label: 'Operating', isInactive: false };
  };

  const filteredAndSorted = useMemo(() => {
    const list = businesses.filter((b) => {
      if (sectorFilter !== 'all' && b.sector !== sectorFilter) return false;
      if (statusFilter === 'operating' && b.status !== 'operating') return false;
      if (
        statusFilter === 'closed_vacant' &&
        b.status !== 'closed' &&
        b.status !== 'vacant'
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mul;
      return ((a[sortKey] || 0) - (b[sortKey] || 0)) * mul;
    });
  }, [businesses, statusFilter, sectorFilter, sortKey, sortAsc]);

  // ArrowUp / ArrowDown keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (filteredAndSorted.length === 0) return;

      e.preventDefault();
      const idx = filteredAndSorted.findIndex(
        (b) => selectedEntity?.type === 'business' && selectedEntity.id === b.id
      );
      const nextIdx =
        e.key === 'ArrowDown'
          ? idx < 0
            ? 0
            : Math.min(filteredAndSorted.length - 1, idx + 1)
          : idx <= 0
          ? 0
          : idx - 1;
      onSelectEntity({ id: filteredAndSorted[nextIdx].id, type: 'business' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredAndSorted, selectedEntity, onSelectEntity]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return null;
    return sortAsc ? <ArrowUp size={11} /> : <ArrowDown size={11} />;
  };

  const totals = useMemo(() => {
    const emp = filteredAndSorted.reduce((s, b) => s + (b.employees || 0), 0);
    const years = filteredAndSorted
      .map((b) => b.openedYear)
      .filter((y): y is number => typeof y === 'number');
    const oldest = years.length ? Math.min(...years) : null;
    return { emp, oldest };
  }, [filteredAndSorted]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    let id = toSlug(name);
    let suffix = 2;
    while (businesses.some((b) => b.id === id)) {
      id = `${toSlug(name)}-${suffix++}`;
    }
    onAddBusiness({
      id,
      name: name.trim(),
      wardId: wardId || wards[0]?.id || '',
      sector,
      status,
      openedYear: Number(openedYear) || undefined,
      employees: Number(employees) || 0,
    });
    setName('');
    setShowAdd(false);
  };

  const wardName = (id: string) => wards.find((w) => w.id === id)?.name || id || '—';

  const renderSectorIcon = (sec: BusinessSector) => {
    const props = { size: 13, className: `cat-icon sec-${sec}` };
    switch (sec) {
      case 'retail':
        return <ShoppingBag {...props} />;
      case 'dining':
        return <Utensils {...props} />;
      case 'industrial':
        return <Factory {...props} />;
      case 'maritime':
        return <Anchor {...props} />;
      case 'services':
        return <Wrench {...props} />;
      case 'grocery':
        return <ShoppingBasket {...props} />;
      case 'healthcare':
        return <HeartPulse {...props} />;
      default:
        return <Store {...props} />;
    }
  };

  return (
    <div className="view-stack">
      <div className="view-header">
        <div>
          <h1>Businesses</h1>
          <p className="view-subtitle">
            Commercial &amp; private-sector ledger. Closed and vacant properties remain in the municipal record.
          </p>
        </div>
        <div className="view-header-actions">
          <EraSwitcher eras={eras} activeEraId={activeEraId} onSelectEra={onSelectEra} />
          <button className="btn-primary" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> Add Business
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="filter-chips">
          <button
            type="button"
            className={`layer-chip ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            All ({businesses.length})
          </button>
          <button
            type="button"
            className={`layer-chip ${statusFilter === 'operating' ? 'active' : ''}`}
            onClick={() => setStatusFilter('operating')}
          >
            Operating
          </button>
          <button
            type="button"
            className={`layer-chip ${statusFilter === 'closed_vacant' ? 'active warn' : ''}`}
            onClick={() => setStatusFilter('closed_vacant')}
          >
            Closed / Vacant
          </button>
        </div>

        <label className="sector-filter">
          <span className="mono">SECTOR</span>
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value as BusinessSector | 'all')}
          >
            <option value="all">All Sectors</option>
            {Object.entries(SECTOR_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {showAdd && (
        <form className="inline-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Business name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <select
            value={sector}
            onChange={(e) => setSector(e.target.value as BusinessSector)}
          >
            {Object.entries(SECTOR_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select value={wardId} onChange={(e) => setWardId(e.target.value)}>
            <option value="">Unassigned Neighborhood</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as BusinessStatus)}
          >
            <option value="operating">Operating</option>
            <option value="closed">Closed</option>
            <option value="vacant">Vacant</option>
            <option value="relocated">Relocated</option>
          </select>
          <input
            type="number"
            placeholder="Opened"
            value={openedYear}
            onChange={(e) => setOpenedYear(e.target.value)}
            style={{ width: 90 }}
          />
          <input
            type="number"
            placeholder="Employees"
            value={employees}
            onChange={(e) => setEmployees(e.target.value)}
            style={{ width: 95 }}
          />
          <button type="submit" className="btn-primary">
            Create
          </button>
          <button type="button" className="btn-ghost" onClick={() => setShowAdd(false)}>
            Cancel
          </button>
        </form>
      )}

      <div className="wire-card">
        {filteredAndSorted.length === 0 ? (
          <p className="empty-hint">No businesses match the active filter.</p>
        ) : (
          <table className="wire-table ledger-table">
            <thead>
              <tr>
                <th className="sortable-th" onClick={() => toggleSort('name')}>
                  <span>Business</span> <SortIcon col="name" />
                </th>
                <th>Sector</th>
                <th>Neighborhood</th>
                <th>Status</th>
                <th className="num sortable-th" onClick={() => toggleSort('employees')}>
                  <span>Employees</span> <SortIcon col="employees" />
                </th>
                <th className="num sortable-th" onClick={() => toggleSort('openedYear')}>
                  <span>Opened</span> <SortIcon col="openedYear" />
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSorted.map((b) => {
                const eraSt = getEraStatus(b);
                return (
                  <tr
                    key={b.id}
                    className={`${selectedEntity?.id === b.id ? 'selected' : ''} ${
                      eraSt.isInactive ? 'row-muted' : ''
                    }`}
                    onClick={() => onSelectEntity({ id: b.id, type: 'business' })}
                  >
                    <td>
                      <div className="cell-title">{b.name}</div>
                      {b.formerUse && (
                        <div className="cell-sub">Former: {b.formerUse}</div>
                      )}
                    </td>
                    <td>
                      <span className="cat-cell">
                        {renderSectorIcon(b.sector)}
                        <span>{SECTOR_LABELS[b.sector]}</span>
                      </span>
                    </td>
                    <td>
                      {b.wardId ? (
                        <button
                          type="button"
                          className="table-xref-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectEntity({ id: b.wardId, type: 'ward' });
                          }}
                        >
                          {wardName(b.wardId)}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className="status-indicator">
                        <span
                          className={`status-dot ${
                            eraSt.isInactive ? 'hollow-warn' : 'solid-ok'
                          }`}
                        />
                        <span>{eraSt.label}</span>
                      </span>
                    </td>
                    <td className="num mono">
                      {b.employees != null ? b.employees.toLocaleString() : '—'}
                    </td>
                    <td className="num mono">{b.openedYear ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="table-summary-footer">
                <td colSpan={4} className="mono">
                  TOTAL ({filteredAndSorted.length}{' '}
                  {filteredAndSorted.length === 1 ? 'RECORD' : 'RECORDS'})
                </td>
                <td className="num mono">{totals.emp.toLocaleString()}</td>
                <td className="num mono">{totals.oldest ? `Est. ${totals.oldest}` : '—'}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {businesses.length === 1 && (
        <p className="short-ledger-hint">
          1 business logged in {almanac.city.name}
          {almanac.city.stateOrRegion ? `, ${almanac.city.stateOrRegion}` : ''} — add another or
          check{' '}
          {onOpenRealism ? (
            <button type="button" className="link-btn" onClick={onOpenRealism}>
              Realism Check
            </button>
          ) : (
            'Realism Check'
          )}{' '}
          for tier baselines.
        </p>
      )}
    </div>
  );
};
