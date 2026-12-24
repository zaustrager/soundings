import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import type { AlmanacData, SelectedEntity, Ward } from '../types/soundings';
import {
  getEras,
  getWardEraDelta,
  getWardPopulationForEra,
  toSlug,
} from '../lib/almanacUtils';
import { EraSwitcher } from './EraSwitcher';

interface WardsViewProps {
  almanac: AlmanacData;
  wards: Ward[];
  activeEraId: string;
  selectedEntity: SelectedEntity | null;
  onSelectEra: (eraId: string) => void;
  onSelectEntity: (entity: SelectedEntity) => void;
  onAddWard: (ward: Ward) => void;
  onOpenRealism?: () => void;
}

type SortKey = 'name' | 'population' | 'medianRent' | 'foundedYear' | 'areaSqMi';

export const WardsView: React.FC<WardsViewProps> = ({
  almanac,
  wards,
  activeEraId,
  selectedEntity,
  onSelectEra,
  onSelectEntity,
  onAddWard,
  onOpenRealism,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [population, setPopulation] = useState('2500');
  const [medianRent, setMedianRent] = useState('1500');
  const [foundedYear, setFoundedYear] = useState('1900');
  const [zoning, setZoning] = useState('Mixed Residential');

  const eras = getEras(almanac);

  const sorted = useMemo(() => {
    return [...wards].sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mul;
      if (sortKey === 'population') {
        const pa = getWardPopulationForEra(a, activeEraId, almanac).population;
        const pb = getWardPopulationForEra(b, activeEraId, almanac).population;
        return (pa - pb) * mul;
      }
      return ((a[sortKey] || 0) - (b[sortKey] || 0)) * mul;
    });
  }, [wards, sortKey, sortAsc, activeEraId, almanac]);

  // ArrowUp / ArrowDown keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (sorted.length === 0) return;

      e.preventDefault();
      const idx = sorted.findIndex(
        (w) => selectedEntity?.type === 'ward' && selectedEntity.id === w.id
      );
      const nextIdx =
        e.key === 'ArrowDown'
          ? idx < 0
            ? 0
            : Math.min(sorted.length - 1, idx + 1)
          : idx <= 0
          ? 0
          : idx - 1;
      onSelectEntity({ id: sorted[nextIdx].id, type: 'ward' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sorted, selectedEntity, onSelectEntity]);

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
    const pop = sorted.reduce(
      (s, w) => s + getWardPopulationForEra(w, activeEraId, almanac).population,
      0
    );
    const avgRent = sorted.length
      ? Math.round(sorted.reduce((s, w) => s + w.medianRent, 0) / sorted.length)
      : 0;
    const oldest = sorted.length ? Math.min(...sorted.map((w) => w.foundedYear)) : null;
    const area = sorted.reduce((s, w) => s + (w.areaSqMi || 0), 0);
    return { pop, avgRent, oldest, area };
  }, [sorted, activeEraId, almanac]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    let id = toSlug(name);
    let suffix = 2;
    while (wards.some((w) => w.id === id)) {
      id = `${toSlug(name)}-${suffix++}`;
    }
    onAddWard({
      id,
      name: name.trim(),
      population: Number(population) || 0,
      medianRent: Number(medianRent) || 0,
      foundedYear: Number(foundedYear) || 1900,
      zoning: zoning.trim() || 'Mixed Residential',
      areaSqMi: 1.5,
      summary: '',
    });
    setName('');
    setShowAdd(false);
  };

  return (
    <div className="view-stack">
      <div className="view-header">
        <div>
          <h1>Neighborhoods</h1>
          <p className="view-subtitle">
            Select any neighborhood to edit structured stats and open its dossier.
          </p>
        </div>
        <div className="view-header-actions">
          <EraSwitcher eras={eras} activeEraId={activeEraId} onSelectEra={onSelectEra} />
          <button className="btn-primary" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> Add Neighborhood
          </button>
        </div>
      </div>

      {showAdd && (
        <form className="inline-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Neighborhood name (e.g. South Dock)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            type="number"
            placeholder="Population"
            value={population}
            onChange={(e) => setPopulation(e.target.value)}
          />
          <input
            type="number"
            placeholder="Median Rent ($)"
            value={medianRent}
            onChange={(e) => setMedianRent(e.target.value)}
          />
          <input
            type="number"
            placeholder="Founded Year"
            value={foundedYear}
            onChange={(e) => setFoundedYear(e.target.value)}
          />
          <input
            type="text"
            placeholder="Zoning"
            value={zoning}
            onChange={(e) => setZoning(e.target.value)}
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
        {sorted.length === 0 ? (
          <p className="empty-hint">
            No neighborhoods yet. Click “Add Neighborhood” to create the first district.
          </p>
        ) : (
          <table className="wire-table ledger-table">
            <thead>
              <tr>
                <th className="sortable-th" onClick={() => toggleSort('name')}>
                  <span>Neighborhood</span> <SortIcon col="name" />
                </th>
                <th>Zoning</th>
                <th className="num sortable-th" onClick={() => toggleSort('population')}>
                  <span>Population ({activeEraId})</span> <SortIcon col="population" />
                </th>
                <th className="num sortable-th" onClick={() => toggleSort('medianRent')}>
                  <span>Median Rent</span> <SortIcon col="medianRent" />
                </th>
                <th className="num sortable-th" onClick={() => toggleSort('foundedYear')}>
                  <span>Founded</span> <SortIcon col="foundedYear" />
                </th>
                <th className="num sortable-th" onClick={() => toggleSort('areaSqMi')}>
                  <span>Area</span> <SortIcon col="areaSqMi" />
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((w) => {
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
                    </td>
                    <td className="mono cell-id">{w.zoning}</td>
                    <td className="num">
                      <span className="mono">
                        {eraPop.unrecorded ? '—' : eraPop.population.toLocaleString()}
                      </span>
                      {delta && !eraPop.unrecorded && (
                        <span className={`delta-badge inline mono ${delta.pct < 0 ? 'neg' : 'pos'}`}>
                          {delta.label}
                        </span>
                      )}
                    </td>
                    <td className="num mono">${w.medianRent.toLocaleString()}</td>
                    <td className="num mono">{w.foundedYear}</td>
                    <td className="num mono">{w.areaSqMi} sq mi</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="table-summary-footer">
                <td colSpan={2} className="mono">
                  TOTAL ({sorted.length}{' '}
                  {sorted.length === 1 ? 'NEIGHBORHOOD' : 'NEIGHBORHOODS'})
                </td>
                <td className="num mono">{totals.pop.toLocaleString()}</td>
                <td className="num mono">Avg ${totals.avgRent.toLocaleString()}</td>
                <td className="num mono">{totals.oldest ? `Est. ${totals.oldest}` : '—'}</td>
                <td className="num mono">{totals.area.toFixed(1)} sq mi</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {wards.length === 1 && (
        <p className="short-ledger-hint">
          1 neighborhood logged in {almanac.city.name}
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
