import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  Cross,
  Flame,
  GraduationCap,
  Landmark,
  Plus,
  Shield,
  ShoppingBasket,
} from 'lucide-react';
import type { Institution, InstitutionCategory, SelectedEntity, Ward } from '../types/soundings';
import { CATEGORY_LABELS, toSlug } from '../lib/almanacUtils';

interface InstitutionsViewProps {
  institutions: Institution[];
  wards: Ward[];
  cityName: string;
  cityRegion?: string;
  selectedEntity: SelectedEntity | null;
  onSelectEntity: (entity: SelectedEntity) => void;
  onAddInstitution: (inst: Institution) => void;
  onOpenRealism?: () => void;
}

type CategoryGroup = 'all' | 'education' | 'safety' | 'civic';
type SortKey = 'name' | 'staffCount' | 'annualBudget' | 'foundedYear';

export const InstitutionsView: React.FC<InstitutionsViewProps> = ({
  institutions,
  wards,
  cityName,
  cityRegion,
  selectedEntity,
  onSelectEntity,
  onAddInstitution,
  onOpenRealism,
}) => {
  const [group, setGroup] = useState<CategoryGroup>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InstitutionCategory>('school');
  const [wardId, setWardId] = useState(wards[0]?.id || '');
  const [foundedYear, setFoundedYear] = useState('1950');
  const [staffCount, setStaffCount] = useState('20');

  const filteredAndSorted = useMemo(() => {
    const list = institutions.filter((inst) => {
      if (group === 'education') {
        return inst.category === 'school' || inst.category === 'library';
      }
      if (group === 'safety') {
        return (
          inst.category === 'fire_station' ||
          inst.category === 'police_precinct' ||
          inst.category === 'hospital'
        );
      }
      if (group === 'civic') {
        return (
          inst.category === 'civic' ||
          inst.category === 'grocery_store' ||
          inst.category === 'other'
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mul;
      return ((a[sortKey] || 0) - (b[sortKey] || 0)) * mul;
    });
  }, [institutions, group, sortKey, sortAsc]);

  // ArrowUp / ArrowDown keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (filteredAndSorted.length === 0) return;

      e.preventDefault();
      const idx = filteredAndSorted.findIndex(
        (i) => selectedEntity?.type === 'institution' && selectedEntity.id === i.id
      );
      const nextIdx =
        e.key === 'ArrowDown'
          ? idx < 0
            ? 0
            : Math.min(filteredAndSorted.length - 1, idx + 1)
          : idx <= 0
          ? 0
          : idx - 1;
      onSelectEntity({ id: filteredAndSorted[nextIdx].id, type: 'institution' });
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

  const maxBudget = useMemo(
    () => Math.max(1, ...institutions.map((i) => i.annualBudget || 0)),
    [institutions]
  );

  const totals = useMemo(() => {
    const staff = filteredAndSorted.reduce((s, i) => s + (i.staffCount || 0), 0);
    const budget = filteredAndSorted.reduce((s, i) => s + (i.annualBudget || 0), 0);
    const oldest = filteredAndSorted.length
      ? Math.min(...filteredAndSorted.map((i) => i.foundedYear))
      : null;
    return { staff, budget, oldest };
  }, [filteredAndSorted]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    let id = toSlug(name);
    let suffix = 2;
    while (institutions.some((i) => i.id === id)) {
      id = `${toSlug(name)}-${suffix++}`;
    }
    onAddInstitution({
      id,
      name: name.trim(),
      category,
      wardId: wardId || wards[0]?.id || '',
      foundedYear: Number(foundedYear) || 1950,
      staffCount: Number(staffCount) || 0,
      annualBudget: 0,
      status: 'Active',
      address: '',
    });
    setName('');
    setShowAdd(false);
  };

  const wardName = (id: string) => wards.find((w) => w.id === id)?.name || id || '—';

  const renderCategoryIcon = (cat: InstitutionCategory) => {
    const props = { size: 13, className: `cat-icon cat-${cat}` };
    switch (cat) {
      case 'school':
        return <GraduationCap {...props} />;
      case 'fire_station':
        return <Flame {...props} />;
      case 'police_precinct':
        return <Shield {...props} />;
      case 'library':
        return <BookOpen {...props} />;
      case 'grocery_store':
        return <ShoppingBasket {...props} />;
      case 'hospital':
        return <Cross {...props} />;
      case 'civic':
        return <Landmark {...props} />;
      default:
        return <Building2 {...props} />;
    }
  };

  return (
    <div className="view-stack">
      <div className="view-header">
        <div>
          <h1>Institutions</h1>
          <p className="view-subtitle">
            Public, civic, and emergency institutions anchored to neighborhoods.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowAdd((v) => !v)}>
          <Plus size={14} /> Add Institution
        </button>
      </div>

      {/* Category Filter Chips */}
      <div className="filter-bar">
        <div className="filter-chips">
          <button
            type="button"
            className={`layer-chip ${group === 'all' ? 'active' : ''}`}
            onClick={() => setGroup('all')}
          >
            All ({institutions.length})
          </button>
          <button
            type="button"
            className={`layer-chip ${group === 'education' ? 'active' : ''}`}
            onClick={() => setGroup('education')}
          >
            Schools &amp; Libraries
          </button>
          <button
            type="button"
            className={`layer-chip ${group === 'safety' ? 'active' : ''}`}
            onClick={() => setGroup('safety')}
          >
            Safety &amp; Health
          </button>
          <button
            type="button"
            className={`layer-chip ${group === 'civic' ? 'active' : ''}`}
            onClick={() => setGroup('civic')}
          >
            Civic &amp; Other
          </button>
        </div>
      </div>

      {showAdd && (
        <form className="inline-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Institution name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as InstitutionCategory)}
          >
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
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
          <input
            type="number"
            placeholder="Founded"
            value={foundedYear}
            onChange={(e) => setFoundedYear(e.target.value)}
          />
          <input
            type="number"
            placeholder="Staff"
            value={staffCount}
            onChange={(e) => setStaffCount(e.target.value)}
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
          <p className="empty-hint">
            No institutions match the active filter.
          </p>
        ) : (
          <table className="wire-table ledger-table">
            <thead>
              <tr>
                <th className="sortable-th" onClick={() => toggleSort('name')}>
                  <span>Institution</span> <SortIcon col="name" />
                </th>
                <th>Category</th>
                <th>Neighborhood</th>
                <th>Status</th>
                <th className="num sortable-th" onClick={() => toggleSort('staffCount')}>
                  <span>Staff</span> <SortIcon col="staffCount" />
                </th>
                <th className="num sortable-th" onClick={() => toggleSort('annualBudget')}>
                  <span>Budget</span> <SortIcon col="annualBudget" />
                </th>
                <th className="num sortable-th" onClick={() => toggleSort('foundedYear')}>
                  <span>Founded</span> <SortIcon col="foundedYear" />
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSorted.map((inst) => {
                const budgetPct = Math.round(((inst.annualBudget || 0) / maxBudget) * 100);
                const isDefunct = inst.status === 'Defunct';
                const isPlanned = inst.status === 'Planned';
                return (
                  <tr
                    key={inst.id}
                    className={`${selectedEntity?.id === inst.id ? 'selected' : ''} ${
                      isDefunct ? 'row-muted' : ''
                    }`}
                    onClick={() => onSelectEntity({ id: inst.id, type: 'institution' })}
                  >
                    <td>
                      <div className="cell-title">{inst.name}</div>
                    </td>
                    <td>
                      <span className="cat-cell">
                        {renderCategoryIcon(inst.category)}
                        <span>{CATEGORY_LABELS[inst.category]}</span>
                      </span>
                    </td>
                    <td>
                      {inst.wardId ? (
                        <button
                          type="button"
                          className="table-xref-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectEntity({ id: inst.wardId, type: 'ward' });
                          }}
                        >
                          {wardName(inst.wardId)}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className="status-indicator">
                        <span
                          className={`status-dot ${
                            isDefunct ? 'hollow-warn' : isPlanned ? 'hollow-muted' : 'solid-ok'
                          }`}
                        />
                        <span>{inst.status}</span>
                      </span>
                    </td>
                    <td className="num mono">{inst.staffCount.toLocaleString()}</td>
                    <td className="num">
                      <div className="mono">
                        ${inst.annualBudget > 0 ? inst.annualBudget.toLocaleString() : '0'}
                      </div>
                      <div className="budget-bar-track">
                        <div className="budget-bar-fill" style={{ width: `${budgetPct}%` }} />
                      </div>
                    </td>
                    <td className="num mono">{inst.foundedYear}</td>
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
                <td className="num mono">{totals.staff.toLocaleString()}</td>
                <td className="num mono">${totals.budget.toLocaleString()}</td>
                <td className="num mono">{totals.oldest ? `Est. ${totals.oldest}` : '—'}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {institutions.length === 1 && (
        <p className="short-ledger-hint">
          1 institution logged in {cityName}
          {cityRegion ? `, ${cityRegion}` : ''} — add another or check{' '}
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
