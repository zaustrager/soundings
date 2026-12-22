import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Layers,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Route,
  Ruler,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AlmanacData,
  AppSettings,
  BusinessStatus,
  GeographyData,
  Institution,
  MapPoint,
  RoadFeature,
  SelectedEntity,
  TransitLine,
  Ward,
} from '../types/soundings';
import { toSlug } from '../lib/almanacUtils';

interface MapViewProps {
  slug: string;
  almanac: AlmanacData;
  settings: AppSettings;
  selectedEntity: SelectedEntity | null;
  onSelectEntity: (entity: SelectedEntity) => void;
  onUpdateWardCoords: (wardId: string, mapX: number, mapY: number) => void;
  onUpdateWardPolygon: (wardId: string, polygon: MapPoint[], mapX: number, mapY: number) => void;
  onAddWard: (ward: Ward) => void;
  onUpdateInstitutionCoords: (instId: string, mapX: number, mapY: number) => void;
  onUpdateBusinessCoords: (bizId: string, mapX: number, mapY: number) => void;
  onUpdateCityMapMeta: (patch: Partial<AlmanacData['city']>) => void;
  onUpdateTransitLines: (lines: TransitLine[]) => void;
  onUpdateGeography: (geography: GeographyData) => void;
}

const GRID_SIZE = 40; // px per grid unit
const COLS = 32;
const ROWS = 22;

type MapNode = {
  id: string;
  type: 'ward' | 'institution' | 'business';
  name: string;
  category?: Institution['category'];
  bizStatus?: BusinessStatus;
  x: number;
  y: number;
};

type DrawMode = 'none' | 'road' | 'ward';

function getWardTint(zoning: string): string {
  const z = zoning.toLowerCase();
  if (z.includes('industrial') || z.includes('workforce')) return 'rgba(180, 83, 9, 0.065)';
  if (z.includes('maritime') || z.includes('commercial')) return 'rgba(15, 76, 129, 0.075)';
  if (z.includes('dense')) return 'rgba(71, 85, 105, 0.07)';
  if (z.includes('low-density') || z.includes('suburb')) return 'rgba(47, 107, 79, 0.065)';
  return 'rgba(15, 76, 129, 0.055)';
}

function polygonCentroid(pts: MapPoint[]): MapPoint {
  if (pts.length === 0) return { x: 10, y: 10 };
  const sum = pts.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return {
    x: Number((sum.x / pts.length).toFixed(2)),
    y: Number((sum.y / pts.length).toFixed(2)),
  };
}

export const MapView: React.FC<MapViewProps> = ({
  slug,
  almanac,
  settings,
  selectedEntity,
  onSelectEntity,
  onUpdateWardCoords,
  onUpdateWardPolygon,
  onAddWard,
  onUpdateInstitutionCoords,
  onUpdateBusinessCoords,
  onUpdateCityMapMeta,
  onUpdateTransitLines,
  onUpdateGeography,
}) => {
  // Layer visibility: Transit OFF by default
  const [showWards, setShowWards] = useState(true);
  const [showGeography, setShowGeography] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [showInstitutions, setShowInstitutions] = useState(true);
  const [showBusinesses, setShowBusinesses] = useState(true);
  const [showTransit, setShowTransit] = useState(false);

  // Tools
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePins, setMeasurePins] = useState<string[]>([]);
  const [drawMode, setDrawMode] = useState<DrawMode>('none');
  const [draftPoints, setDraftPoints] = useState<MapPoint[]>([]);
  const [cursorPt, setCursorPt] = useState<MapPoint | null>(null);

  // Pending Road Save Strip
  const [pendingRoadPoints, setPendingRoadPoints] = useState<MapPoint[] | null>(null);
  const [roadNameDraft, setRoadNameDraft] = useState('');
  const [roadTierDraft, setRoadTierDraft] = useState<'primary' | 'secondary'>('secondary');

  // Pending Ward Draw Target
  const [wardDrawTargetId, setWardDrawTargetId] = useState<string>(
    almanac.wards[0]?.id || '__new__'
  );
  const [newWardNameDraft, setNewWardNameDraft] = useState('');

  // Selected Road for Editing
  const [selectedRoadId, setSelectedRoadId] = useState<string | null>(null);

  // Unplaced & Transit Route Rename
  const [placingTarget, setPlacingTarget] = useState<{
    id: string;
    type: 'ward' | 'institution' | 'business';
    name: string;
  } | null>(null);
  const [unplacedOpen, setUnplacedOpen] = useState(true);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [routeNameDraft, setRouteNameDraft] = useState('');

  // Pan & Zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 24, y: 20 });
  const panningRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const draggingPinRef = useRef<{
    id: string;
    type: 'ward' | 'institution' | 'business';
    moved: boolean;
  } | null>(null);
  const draggingRoadVertexRef = useRef<{
    roadId: string;
    vertexIdx: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [bgDataUrl, setBgDataUrl] = useState<string | null>(null);

  const geography: GeographyData = useMemo(
    () => almanac.geography || { water: [], parks: [], roads: [] },
    [almanac.geography]
  );

  useEffect(() => {
    let active = true;
    const fileName = almanac.city.mapBackgroundImage;
    if (!fileName) {
      setBgDataUrl(null);
      return;
    }
    window.soundings.loadMapBackground(slug, fileName).then((url) => {
      if (active) setBgDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [slug, almanac.city.mapBackgroundImage]);

  const placedNodes = useMemo<MapNode[]>(() => {
    const nodes: MapNode[] = [];
    for (const w of almanac.wards) {
      if (typeof w.mapX === 'number' && typeof w.mapY === 'number') {
        nodes.push({ id: w.id, type: 'ward', name: w.name, x: w.mapX, y: w.mapY });
      }
    }
    for (const i of almanac.institutions) {
      if (typeof i.mapX === 'number' && typeof i.mapY === 'number') {
        nodes.push({
          id: i.id,
          type: 'institution',
          name: i.name,
          category: i.category,
          x: i.mapX,
          y: i.mapY,
        });
      }
    }
    for (const b of almanac.businesses || []) {
      if (typeof b.mapX === 'number' && typeof b.mapY === 'number') {
        nodes.push({
          id: b.id,
          type: 'business',
          name: b.name,
          bizStatus: b.status,
          x: b.mapX,
          y: b.mapY,
        });
      }
    }
    return nodes;
  }, [almanac.wards, almanac.institutions, almanac.businesses]);

  const unplacedItems = useMemo(() => {
    const items: { id: string; type: 'ward' | 'institution' | 'business'; name: string }[] = [];
    for (const w of almanac.wards) {
      if (typeof w.mapX !== 'number' || typeof w.mapY !== 'number') {
        items.push({ id: w.id, type: 'ward', name: w.name });
      }
    }
    for (const i of almanac.institutions) {
      if (typeof i.mapX !== 'number' || typeof i.mapY !== 'number') {
        items.push({ id: i.id, type: 'institution', name: i.name });
      }
    }
    for (const b of almanac.businesses || []) {
      if (typeof b.mapX !== 'number' || typeof b.mapY !== 'number') {
        items.push({ id: b.id, type: 'business', name: b.name });
      }
    }
    return items;
  }, [almanac.wards, almanac.institutions, almanac.businesses]);

  const nodeMap = useMemo(() => new Map(placedNodes.map((n) => [n.id, n])), [placedNodes]);

  const snapTargets = useMemo<MapPoint[]>(() => {
    const pts: MapPoint[] = [];
    for (const r of geography.roads) {
      if (r.points.length > 0) {
        pts.push(r.points[0], r.points[r.points.length - 1]);
      }
    }
    for (const n of placedNodes) {
      pts.push({ x: n.x, y: n.y });
    }
    return pts;
  }, [geography.roads, placedNodes]);

  const clientToGrid = useCallback(
    (clientX: number, clientY: number, shiftHeld = false): MapPoint => {
      const svg = svgRef.current;
      if (!svg) return { x: 10, y: 10 };
      const rect = svg.getBoundingClientRect();
      const rawX = (clientX - rect.left - pan.x) / zoom / GRID_SIZE;
      const rawY = (clientY - rect.top - pan.y) / zoom / GRID_SIZE;

      // Snap to nearby road endpoint or pin if Shift held or snapToGrid enabled
      if (shiftHeld || settings.map.snapToGrid) {
        let best: MapPoint | null = null;
        let bestDist = 0.65;
        for (const t of snapTargets) {
          const d = Math.hypot(t.x - rawX, t.y - rawY);
          if (d < bestDist) {
            bestDist = d;
            best = t;
          }
        }
        if (best && shiftHeld) {
          return { x: best.x, y: best.y };
        }
      }

      const snap = settings.map.snapToGrid;
      const x = Math.max(
        0.5,
        Math.min(COLS - 0.5, snap ? Math.round(rawX * 2) / 2 : Number(rawX.toFixed(2)))
      );
      const y = Math.max(
        0.5,
        Math.min(ROWS - 0.5, snap ? Math.round(rawY * 2) / 2 : Number(rawY.toFixed(2)))
      );
      return { x, y };
    },
    [pan, zoom, settings.map.snapToGrid, snapTargets]
  );

  const finishDraw = useCallback(() => {
    if (drawMode === 'road') {
      if (draftPoints.length >= 2) {
        setPendingRoadPoints(draftPoints);
        setRoadNameDraft(`New Corridor ${geography.roads.length + 1}`);
        setRoadTierDraft('secondary');
      }
      setDraftPoints([]);
      setCursorPt(null);
      setDrawMode('none');
    } else if (drawMode === 'ward') {
      if (draftPoints.length >= 3) {
        const center = polygonCentroid(draftPoints);
        if (wardDrawTargetId === '__new__' || !almanac.wards.some((w) => w.id === wardDrawTargetId)) {
          const name = newWardNameDraft.trim() || `District ${almanac.wards.length + 1}`;
          let id = toSlug(name);
          let n = 2;
          while (almanac.wards.some((w) => w.id === id)) {
            id = `${toSlug(name)}-${n++}`;
          }
          onAddWard({
            id,
            name,
            population: 1800,
            medianRent: 1600,
            foundedYear: new Date().getFullYear(),
            zoning: 'Mixed Residential',
            areaSqMi: 1.4,
            summary: '',
            mapX: center.x,
            mapY: center.y,
            polygon: draftPoints,
          });
          setNewWardNameDraft('');
        } else {
          onUpdateWardPolygon(wardDrawTargetId, draftPoints, center.x, center.y);
        }
      }
      setDraftPoints([]);
      setCursorPt(null);
      setDrawMode('none');
    }
  }, [
    drawMode,
    draftPoints,
    geography.roads.length,
    wardDrawTargetId,
    almanac.wards,
    newWardNameDraft,
    onAddWard,
    onUpdateWardPolygon,
  ]);

  // Keyboard shortcuts during Draw Road / Draw Ward
  useEffect(() => {
    if (drawMode === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDraftPoints([]);
        setCursorPt(null);
        setDrawMode('none');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        finishDraw();
      } else if (
        e.key === 'Backspace' ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        setDraftPoints((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawMode, finishDraw]);

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drawMode !== 'none') {
      if (e.detail >= 2) return; // handled by double-click
      const pt = clientToGrid(e.clientX, e.clientY, e.shiftKey);
      setDraftPoints((prev) => [...prev, pt]);
      return;
    }

    if (placingTarget) {
      const pt = clientToGrid(e.clientX, e.clientY, e.shiftKey);
      if (placingTarget.type === 'ward') {
        onUpdateWardCoords(placingTarget.id, pt.x, pt.y);
      } else if (placingTarget.type === 'institution') {
        onUpdateInstitutionCoords(placingTarget.id, pt.x, pt.y);
      } else {
        onUpdateBusinessCoords(placingTarget.id, pt.x, pt.y);
      }
      setPlacingTarget(null);
      return;
    }

    if (e.target === svgRef.current || (e.target as HTMLElement).dataset.bg === 'true') {
      setSelectedRoadId(null);
      panningRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
    }
  };

  const handleSvgDoubleClick = () => {
    if (drawMode !== 'none') {
      finishDraw();
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drawMode !== 'none') {
      setCursorPt(clientToGrid(e.clientX, e.clientY, e.shiftKey));
      return;
    }

    if (draggingRoadVertexRef.current) {
      const { roadId, vertexIdx } = draggingRoadVertexRef.current;
      const pt = clientToGrid(e.clientX, e.clientY, e.shiftKey);
      const nextRoads = geography.roads.map((r) => {
        if (r.id !== roadId) return r;
        const pts = r.points.map((p, idx) => (idx === vertexIdx ? pt : p));
        return { ...r, points: pts };
      });
      onUpdateGeography({ ...geography, roads: nextRoads });
      return;
    }

    if (draggingPinRef.current) {
      draggingPinRef.current.moved = true;
      const pt = clientToGrid(e.clientX, e.clientY, e.shiftKey);
      if (draggingPinRef.current.type === 'ward') {
        onUpdateWardCoords(draggingPinRef.current.id, pt.x, pt.y);
      } else if (draggingPinRef.current.type === 'institution') {
        onUpdateInstitutionCoords(draggingPinRef.current.id, pt.x, pt.y);
      } else {
        onUpdateBusinessCoords(draggingPinRef.current.id, pt.x, pt.y);
      }
      return;
    }

    if (panningRef.current) {
      setPan({
        x: panningRef.current.origX + (e.clientX - panningRef.current.startX),
        y: panningRef.current.origY + (e.clientY - panningRef.current.startY),
      });
    }
  };

  const handleSvgMouseUp = () => {
    panningRef.current = null;
    draggingPinRef.current = null;
    draggingRoadVertexRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.max(0.45, Math.min(2.4, Number((z * factor).toFixed(2)))));
  };

  const handlePinClick = (node: MapNode) => {
    if (drawMode !== 'none') return;
    if (measureMode) {
      setMeasurePins((prev) => {
        if (prev.includes(node.id)) return prev.filter((id) => id !== node.id);
        if (prev.length >= 2) return [prev[1], node.id];
        return [...prev, node.id];
      });
      return;
    }
    onSelectEntity({ id: node.id, type: node.type });
  };

  const handleSaveNewRoad = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRoadPoints || pendingRoadPoints.length < 2) return;
    const name = roadNameDraft.trim() || 'Unnamed Road';
    let id = toSlug(name);
    let n = 2;
    while (geography.roads.some((r) => r.id === id)) {
      id = `${toSlug(name)}-${n++}`;
    }
    const newRoad: RoadFeature = {
      id,
      name,
      tier: roadTierDraft,
      points: pendingRoadPoints,
    };
    onUpdateGeography({
      ...geography,
      roads: [...geography.roads, newRoad],
    });
    setPendingRoadPoints(null);
    setSelectedRoadId(id);
  };

  const selectedRoad = useMemo(
    () => (selectedRoadId ? geography.roads.find((r) => r.id === selectedRoadId) || null : null),
    [geography.roads, selectedRoadId]
  );

  const handleUpdateSelectedRoad = (patch: Partial<RoadFeature>) => {
    if (!selectedRoad) return;
    onUpdateGeography({
      ...geography,
      roads: geography.roads.map((r) => (r.id === selectedRoad.id ? { ...r, ...patch } : r)),
    });
  };

  const handleDeleteSelectedRoad = () => {
    if (!selectedRoad) return;
    onUpdateGeography({
      ...geography,
      roads: geography.roads.filter((r) => r.id !== selectedRoad.id),
    });
    setSelectedRoadId(null);
  };

  const handlePickBackground = async () => {
    const res = await window.soundings.pickMapBackground(slug);
    if (res) {
      setBgDataUrl(res.dataUrl);
      onUpdateCityMapMeta({ mapBackgroundImage: res.fileName });
    }
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0] as (File & { path?: string }) | undefined;
    if (file?.path) {
      const res = await window.soundings.copyMapBackgroundFromPath(slug, file.path);
      if (res) {
        setBgDataUrl(res.dataUrl);
        onUpdateCityMapMeta({ mapBackgroundImage: res.fileName });
      }
    }
  };

  const handleAddTransitRoute = () => {
    const defaultNodes = placedNodes.slice(0, 2).map((n) => n.id);
    if (defaultNodes.length < 2) return;
    const count = (almanac.transitLines || []).length + 1;
    const name = `Route ${count} — Crosstown`;
    const newLine: TransitLine = {
      id: toSlug(name) + '-' + count,
      name,
      color: '#0F4C81',
      nodeIds: defaultNodes,
    };
    onUpdateTransitLines([...(almanac.transitLines || []), newLine]);
  };

  const handleSaveRouteName = (lineId: string) => {
    const lines = (almanac.transitLines || []).map((l) =>
      l.id === lineId ? { ...l, name: routeNameDraft.trim() || l.name } : l
    );
    onUpdateTransitLines(lines);
    setEditingRouteId(null);
  };

  const measureResult = useMemo(() => {
    if (measurePins.length !== 2) return null;
    const a = nodeMap.get(measurePins[0]);
    const b = nodeMap.get(measurePins[1]);
    if (!a || !b) return null;
    const gridDist = Math.hypot(b.x - a.x, b.y - a.y);
    const unit = almanac.city.mapScaleUnit || 'mi';
    const baseMiles = gridDist * settings.map.gridUnitMiles;
    const displayDist = unit === 'km' ? baseMiles * 1.60934 : baseMiles;

    const formatMins = (mph: number) => {
      const mins = Math.max(1, Math.round((baseMiles / Math.max(1, mph)) * 60));
      return `${mins} min`;
    };

    return {
      a,
      b,
      distLabel: `${displayDist.toFixed(2)} ${unit}`,
      walk: formatMins(settings.map.walkMph),
      drive: formatMins(settings.map.driveMph),
      transit: formatMins(settings.map.transitMph),
    };
  }, [measurePins, nodeMap, almanac.city.mapScaleUnit, settings.map]);

  const instBadgeChar = (cat?: Institution['category']) => {
    switch (cat) {
      case 'school':
        return 'S';
      case 'fire_station':
        return 'F';
      case 'police_precinct':
        return 'P';
      case 'library':
        return 'L';
      case 'grocery_store':
        return 'G';
      case 'hospital':
        return 'H';
      default:
        return 'I';
    }
  };

  const scaleUnit = almanac.city.mapScaleUnit || 'mi';
  const twoGridVal = settings.map.gridUnitMiles * 2 * (scaleUnit === 'km' ? 1.60934 : 1);
  const fourGridVal = twoGridVal * 2;

  return (
    <div
      className="map-view-shell"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropFile}
    >
      {/* Top Map Toolbar */}
      <div className="map-toolbar">
        <div className="map-toolbar-group">
          <span className="map-toolbar-label mono">
            <Layers size={13} /> LAYERS
          </span>
          <button
            type="button"
            className={`layer-chip ${showGeography ? 'active' : ''}`}
            onClick={() => setShowGeography((v) => !v)}
          >
            Geography
          </button>
          <button
            type="button"
            className={`layer-chip ${showRoads ? 'active' : ''}`}
            onClick={() => setShowRoads((v) => !v)}
          >
            Roads ({geography.roads.length})
          </button>
          <button
            type="button"
            className={`layer-chip ${showWards ? 'active' : ''}`}
            onClick={() => setShowWards((v) => !v)}
          >
            Neighborhoods ({almanac.wards.length})
          </button>
          <button
            type="button"
            className={`layer-chip ${showInstitutions ? 'active' : ''}`}
            onClick={() => setShowInstitutions((v) => !v)}
          >
            Institutions ({almanac.institutions.length})
          </button>
          <button
            type="button"
            className={`layer-chip ${showBusinesses ? 'active' : ''}`}
            onClick={() => setShowBusinesses((v) => !v)}
          >
            Businesses ({(almanac.businesses || []).length})
          </button>
          <button
            type="button"
            className={`layer-chip ${showTransit ? 'active' : ''}`}
            onClick={() => setShowTransit((v) => !v)}
          >
            Transit ({(almanac.transitLines || []).length})
          </button>
        </div>

        <div className="map-toolbar-group">
          <div className="authoring-group">
            <button
              type="button"
              className={`layer-chip ${drawMode === 'road' ? 'active warn' : ''}`}
              onClick={() => {
                setMeasureMode(false);
                setSelectedRoadId(null);
                setDraftPoints([]);
                setCursorPt(null);
                setDrawMode((m) => (m === 'road' ? 'none' : 'road'));
              }}
            >
              <Route size={13} /> + Draw Road
            </button>
            <button
              type="button"
              className={`layer-chip ${drawMode === 'ward' ? 'active warn' : ''}`}
              onClick={() => {
                setMeasureMode(false);
                setSelectedRoadId(null);
                setDraftPoints([]);
                setCursorPt(null);
                setDrawMode((m) => (m === 'ward' ? 'none' : 'ward'));
              }}
            >
              <Pencil size={13} /> Draw Neighborhood
            </button>
          </div>

          <button
            type="button"
            className={`layer-chip ${measureMode ? 'active warn' : ''}`}
            onClick={() => {
              setDrawMode('none');
              setDraftPoints([]);
              setMeasureMode((v) => !v);
              setMeasurePins([]);
            }}
          >
            <Ruler size={13} /> Measure
          </button>

          <button type="button" className="btn-ghost btn-xs" onClick={handlePickBackground}>
            <ImageIcon size={13} /> {bgDataUrl ? 'Replace Image' : 'Load Map Image'}
          </button>

          {bgDataUrl && (
            <label className="opacity-slider-wrap">
              <span className="mono">Opacity</span>
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={almanac.city.mapBackgroundOpacity ?? 0.35}
                onChange={(e) =>
                  onUpdateCityMapMeta({ mapBackgroundOpacity: Number(e.target.value) })
                }
              />
            </label>
          )}

          <div className="zoom-controls">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
              title="Zoom out"
            >
              <Minus size={14} />
            </button>
            <span className="mono zoom-readout">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
              title="Zoom in"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setZoom(1);
                setPan({ x: 24, y: 20 });
              }}
              title="Reset view"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Draw Mode Active Strip */}
      {drawMode === 'road' && (
        <div className="authoring-banner">
          <span>
            <strong>Draw Road:</strong> Click to add vertices · Hold <kbd>Shift</kbd> to snap to endpoints · <kbd>Double-click</kbd> or <kbd>Enter</kbd> to finish · <kbd>Backspace</kbd> undo · <kbd>Esc</kbd> cancel
          </span>
          <div className="authoring-banner-actions">
            {draftPoints.length >= 2 && (
              <button type="button" className="btn-primary btn-xs" onClick={finishDraw}>
                <Check size={12} /> Finish ({draftPoints.length} pts)
              </button>
            )}
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => {
                setDrawMode('none');
                setDraftPoints([]);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {drawMode === 'ward' && (
        <div className="authoring-banner">
          <div className="authoring-ward-target">
            <strong>Draw Neighborhood Polygon:</strong>
            <select
              value={wardDrawTargetId}
              onChange={(e) => setWardDrawTargetId(e.target.value)}
            >
              {almanac.wards.map((w) => (
                <option key={w.id} value={w.id}>
                  Redraw: {w.name}
                </option>
              ))}
              <option value="__new__">+ New Neighborhood</option>
            </select>
            {wardDrawTargetId === '__new__' && (
              <input
                type="text"
                placeholder="New neighborhood name..."
                value={newWardNameDraft}
                onChange={(e) => setNewWardNameDraft(e.target.value)}
              />
            )}
            <span className="authoring-hint">
              Click ≥3 corners · <kbd>Enter</kbd>/<kbd>Double-click</kbd> to close
            </span>
          </div>
          <div className="authoring-banner-actions">
            {draftPoints.length >= 3 && (
              <button type="button" className="btn-primary btn-xs" onClick={finishDraw}>
                <Check size={12} /> Save Polygon
              </button>
            )}
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => {
                setDrawMode('none');
                setDraftPoints([]);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Pending New Road Save Strip */}
      {pendingRoadPoints && (
        <form className="authoring-banner" onSubmit={handleSaveNewRoad}>
          <div className="authoring-ward-target">
            <strong>Save New Road:</strong>
            <input
              type="text"
              value={roadNameDraft}
              onChange={(e) => setRoadNameDraft(e.target.value)}
              placeholder="Road name"
              autoFocus
              required
            />
            <select
              value={roadTierDraft}
              onChange={(e) => setRoadTierDraft(e.target.value as 'primary' | 'secondary')}
            >
              <option value="primary">Primary Arterial</option>
              <option value="secondary">Secondary Street</option>
            </select>
          </div>
          <div className="authoring-banner-actions">
            <button type="submit" className="btn-primary btn-xs">
              Save Road
            </button>
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => setPendingRoadPoints(null)}
            >
              Discard
            </button>
          </div>
        </form>
      )}

      {/* Selected Road Inspector Strip */}
      {selectedRoad && drawMode === 'none' && (
        <div className="road-inspector-strip">
          <span className="mono road-inspector-tag">ROAD</span>
          <input
            type="text"
            value={selectedRoad.name}
            onChange={(e) => handleUpdateSelectedRoad({ name: e.target.value })}
            aria-label="Road name"
          />
          <select
            value={selectedRoad.tier}
            onChange={(e) =>
              handleUpdateSelectedRoad({ tier: e.target.value as 'primary' | 'secondary' })
            }
          >
            <option value="primary">Primary Arterial</option>
            <option value="secondary">Secondary Street</option>
          </select>
          <span className="authoring-hint">Drag handles on map to reshape</span>
          <button
            type="button"
            className="btn-ghost btn-xs text-warn"
            onClick={handleDeleteSelectedRoad}
          >
            <Trash2 size={12} /> Delete
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSelectedRoadId(null)}
            title="Done editing road"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Transit Route Strip (only when Transit layer is ON) */}
      {showTransit && (
        <div className="transit-strip">
          <span className="mono transit-strip-label">TRANSIT LINES:</span>
          {(almanac.transitLines || []).map((line) => (
            <div key={line.id} className="transit-pill-wrap">
              {editingRouteId === line.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveRouteName(line.id);
                  }}
                  className="transit-rename-form"
                >
                  <input
                    type="text"
                    value={routeNameDraft}
                    onChange={(e) => setRouteNameDraft(e.target.value)}
                    onBlur={() => handleSaveRouteName(line.id)}
                    autoFocus
                  />
                </form>
              ) : (
                <button
                  type="button"
                  className="transit-pill"
                  title="Click to rename route"
                  onClick={() => {
                    setEditingRouteId(line.id);
                    setRouteNameDraft(line.name);
                  }}
                >
                  <span
                    className="transit-dot"
                    style={{ background: line.color || 'var(--accent)' }}
                  />
                  {line.name}
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn-ghost btn-xs"
            onClick={handleAddTransitRoute}
            disabled={placedNodes.length < 2}
          >
            <Plus size={11} /> Route
          </button>
        </div>
      )}

      {/* Measure Banner */}
      {measureMode && (
        <div className="measure-banner">
          {measureResult ? (
            <div className="measure-readout">
              <strong>
                {measureResult.a.name} → {measureResult.b.name}:
              </strong>{' '}
              <span className="mono">{measureResult.distLabel}</span>
              <span className="measure-sep">·</span>
              <span>Walk ~{measureResult.walk}</span>
              <span className="measure-sep">·</span>
              <span>Transit ~{measureResult.transit}</span>
              <span className="measure-sep">·</span>
              <span>Drive ~{measureResult.drive}</span>
            </div>
          ) : (
            <span>
              Measure tool active — select {2 - measurePins.length} pin(s) on the map to estimate distance and travel time.
            </span>
          )}
        </div>
      )}

      {/* Placement Mode Hint */}
      {placingTarget && (
        <div className="measure-banner">
          <span>
            Click anywhere on the map to place <strong>{placingTarget.name}</strong>.
          </span>
          <button type="button" className="btn-ghost btn-xs" onClick={() => setPlacingTarget(null)}>
            Cancel
          </button>
        </div>
      )}

      {/* Interactive SVG Cartographic Canvas */}
      <div className="map-canvas-wrap">
        <svg
          ref={svgRef}
          className={`map-svg ${placingTarget || drawMode !== 'none' ? 'placing-cursor' : ''}`}
          onMouseDown={handleSvgMouseDown}
          onDoubleClick={handleSvgDoubleClick}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          onMouseLeave={handleSvgMouseUp}
          onWheel={handleWheel}
        >
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Subtle Drafting Backdrop */}
            <rect
              data-bg="true"
              x={0}
              y={0}
              width={COLS * GRID_SIZE}
              height={ROWS * GRID_SIZE}
              fill="#F6F6F4"
              stroke="var(--border-hairline)"
              strokeWidth={1.25}
            />

            {/* Faint Edge Coordinate Ticks */}
            {Array.from({ length: COLS / 4 + 1 }, (_, i) => i * 4).map((gx) => (
              <g key={`tx-${gx}`} pointerEvents="none">
                <line
                  x1={gx * GRID_SIZE}
                  y1={0}
                  x2={gx * GRID_SIZE}
                  y2={6}
                  stroke="#B8B8B4"
                  strokeWidth={1}
                />
                {gx > 0 && gx < COLS && (
                  <text
                    x={gx * GRID_SIZE}
                    y={15}
                    textAnchor="middle"
                    className="map-tick-label mono"
                  >
                    {gx}
                  </text>
                )}
              </g>
            ))}
            {Array.from({ length: ROWS / 4 + 1 }, (_, i) => i * 4).map((gy) => (
              <g key={`ty-${gy}`} pointerEvents="none">
                <line
                  x1={0}
                  y1={gy * GRID_SIZE}
                  x2={6}
                  y2={gy * GRID_SIZE}
                  stroke="#B8B8B4"
                  strokeWidth={1}
                />
                {gy > 0 && gy < ROWS && (
                  <text x={10} y={gy * GRID_SIZE + 3} className="map-tick-label mono">
                    {gy}
                  </text>
                )}
              </g>
            ))}

            {/* Optional Local Map Background Image */}
            {bgDataUrl && (
              <image
                data-bg="true"
                href={bgDataUrl}
                x={0}
                y={0}
                width={COLS * GRID_SIZE}
                height={ROWS * GRID_SIZE}
                preserveAspectRatio="xMidYMid slice"
                opacity={almanac.city.mapBackgroundOpacity ?? 0.35}
              />
            )}

            {/* 1. Base Geography Layer: Water & Parks */}
            {showGeography && (
              <g data-bg="true">
                {geography.parks.map((park) => {
                  const pts = park.points
                    .map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`)
                    .join(' ');
                  const c = polygonCentroid(park.points);
                  return (
                    <g key={park.id} pointerEvents="none">
                      <polygon
                        points={pts}
                        fill="#E4EAE2"
                        stroke="#C5D2C0"
                        strokeWidth={1}
                      />
                      <text
                        x={c.x * GRID_SIZE}
                        y={c.y * GRID_SIZE}
                        textAnchor="middle"
                        className="map-park-label"
                      >
                        {park.name}
                      </text>
                    </g>
                  );
                })}

                {geography.water.map((w) => {
                  const pts = w.points
                    .map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`)
                    .join(' ');
                  if (w.kind === 'harbor') {
                    const c = polygonCentroid(w.points);
                    return (
                      <g key={w.id} pointerEvents="none">
                        <polygon
                          points={pts}
                          fill="#DCE6EE"
                          stroke="#9FB4C7"
                          strokeWidth={1.5}
                        />
                        <text
                          x={c.x * GRID_SIZE + 14}
                          y={c.y * GRID_SIZE}
                          textAnchor="middle"
                          className="map-water-label"
                        >
                          {w.name}
                        </text>
                      </g>
                    );
                  }
                  return (
                    <g key={w.id} pointerEvents="none">
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#9FB4C7"
                        strokeWidth={10}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#DCE6EE"
                        strokeWidth={7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* 2. Arterial Roads & Corridors (underneath wards & pins) */}
            {showRoads &&
              geography.roads.map((road) => {
                if (road.points.length < 2) return null;
                const ptsStr = road.points
                  .map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`)
                  .join(' ');
                const isRoadSelected = selectedRoadId === road.id && drawMode === 'none';
                const midIdx = Math.floor((road.points.length - 1) / 2);
                const pA = road.points[midIdx];
                const pB = road.points[midIdx + 1] || pA;
                const labelX = ((pA.x + pB.x) / 2) * GRID_SIZE;
                const labelY = ((pA.y + pB.y) / 2) * GRID_SIZE - 8;

                return (
                  <g
                    key={road.id}
                    className="map-road-group"
                    onClick={(e) => {
                      if (drawMode !== 'none' || measureMode) return;
                      e.stopPropagation();
                      setSelectedRoadId(road.id);
                    }}
                  >
                    {/* Invisible wider hit target for easy selection */}
                    <polyline
                      points={ptsStr}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {road.tier === 'primary' ? (
                      <>
                        <polyline
                          points={ptsStr}
                          fill="none"
                          stroke={isRoadSelected ? 'var(--accent)' : '#BDBDBD'}
                          strokeWidth={8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <polyline
                          points={ptsStr}
                          fill="none"
                          stroke="#FAFAFA"
                          strokeWidth={5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    ) : (
                      <polyline
                        points={ptsStr}
                        fill="none"
                        stroke={isRoadSelected ? 'var(--accent)' : '#D9D9D9'}
                        strokeWidth={3.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor="middle"
                      className="map-road-label"
                      pointerEvents="none"
                    >
                      {road.name}
                    </text>

                    {/* Vertex handles shown ONLY when road is selected & not drawing */}
                    {isRoadSelected &&
                      road.points.map((pt, vIdx) => (
                        <circle
                          key={`${road.id}-v-${vIdx}`}
                          cx={pt.x * GRID_SIZE}
                          cy={pt.y * GRID_SIZE}
                          r={5.5}
                          fill="#fff"
                          stroke="var(--accent)"
                          strokeWidth={2}
                          className="map-vertex-handle"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            draggingRoadVertexRef.current = { roadId: road.id, vertexIdx: vIdx };
                          }}
                        />
                      ))}
                  </g>
                );
              })}

            {/* 3. Ward Boundary Polygons */}
            {showWards &&
              almanac.wards.map((w) => {
                const isSelected = selectedEntity?.id === w.id;
                const hasPoly = w.polygon && w.polygon.length >= 3;
                const tint = getWardTint(w.zoning);
                const labelX = (w.mapX ?? 10) * GRID_SIZE;
                const labelY = (w.mapY ?? 10) * GRID_SIZE;

                return (
                  <g
                    key={w.id}
                    className="map-ward-poly-group"
                    onClick={(e) => {
                      if (drawMode !== 'none') return;
                      e.stopPropagation();
                      if (measureMode && typeof w.mapX === 'number') {
                        handlePinClick({
                          id: w.id,
                          type: 'ward',
                          name: w.name,
                          x: w.mapX,
                          y: w.mapY ?? 10,
                        });
                      } else {
                        onSelectEntity({ id: w.id, type: 'ward' });
                      }
                    }}
                  >
                    {hasPoly ? (
                      <polygon
                        points={w.polygon!
                          .map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`)
                          .join(' ')}
                        fill={tint}
                        stroke={isSelected ? 'var(--accent)' : '#8A99A6'}
                        strokeWidth={isSelected ? 2.25 : 1.35}
                        strokeDasharray="6 4"
                      />
                    ) : typeof w.mapX === 'number' && typeof w.mapY === 'number' ? (
                      <circle
                        cx={w.mapX * GRID_SIZE}
                        cy={w.mapY * GRID_SIZE}
                        r={42}
                        fill={tint}
                        stroke={isSelected ? 'var(--accent)' : '#8A99A6'}
                        strokeWidth={isSelected ? 2.25 : 1.35}
                        strokeDasharray="6 4"
                      />
                    ) : null}

                    {typeof w.mapX === 'number' && typeof w.mapY === 'number' && (
                      <text
                        x={labelX}
                        y={labelY}
                        textAnchor="middle"
                        className={`map-ward-watermark ${isSelected ? 'selected' : ''}`}
                        pointerEvents="none"
                      >
                        {w.name.toUpperCase()}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* 4. Transit Lines Layer (OFF by default) */}
            {showTransit &&
              (almanac.transitLines || []).map((line) => {
                const pts = line.nodeIds
                  .map((id) => nodeMap.get(id))
                  .filter((n): n is MapNode => Boolean(n));
                if (pts.length < 2) return null;
                const poly = pts.map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`).join(' ');
                // Place leader pill along clear first segment midpoint, offset away from pins
                const p0 = pts[0];
                const p1 = pts[1];
                const lx = ((p0.x + p1.x) / 2) * GRID_SIZE - 8;
                const ly = ((p0.y + p1.y) / 2) * GRID_SIZE - 18;
                const pillWidth = Math.max(110, line.name.length * 6.5 + 16);

                return (
                  <g key={line.id} pointerEvents="none">
                    <polyline
                      points={poly}
                      fill="none"
                      stroke={line.color || 'var(--accent)'}
                      strokeWidth={3}
                      strokeDasharray="6 4"
                      opacity={0.8}
                    />
                    <line
                      x1={((p0.x + p1.x) / 2) * GRID_SIZE}
                      y1={((p0.y + p1.y) / 2) * GRID_SIZE}
                      x2={lx}
                      y2={ly + 8}
                      stroke={line.color || 'var(--accent)'}
                      strokeWidth={1}
                      opacity={0.7}
                    />
                    <rect
                      x={lx - pillWidth / 2}
                      y={ly - 9}
                      width={pillWidth}
                      height={18}
                      rx={3}
                      fill="#FAFAFA"
                      stroke={line.color || 'var(--accent)'}
                      strokeWidth={1}
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      className="map-transit-label mono"
                      textAnchor="middle"
                    >
                      {line.name}
                    </text>
                  </g>
                );
              })}

            {/* Measure Line */}
            {measureResult && (
              <line
                x1={measureResult.a.x * GRID_SIZE}
                y1={measureResult.a.y * GRID_SIZE}
                x2={measureResult.b.x * GRID_SIZE}
                y2={measureResult.b.y * GRID_SIZE}
                stroke="var(--accent-warn)"
                strokeWidth={2.5}
                strokeDasharray="5 3"
                pointerEvents="none"
              />
            )}

            {/* 5. Institution Pins */}
            {showInstitutions &&
              placedNodes
                .filter((n) => n.type === 'institution')
                .map((node) => {
                  const cx = node.x * GRID_SIZE;
                  const cy = node.y * GRID_SIZE;
                  const isSelected = selectedEntity?.id === node.id;
                  const isMeasured = measurePins.includes(node.id);
                  return (
                    <g
                      key={node.id}
                      className="map-node"
                      transform={`translate(${cx}, ${cy})`}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (!measureMode && drawMode === 'none') {
                          draggingPinRef.current = {
                            id: node.id,
                            type: 'institution',
                            moved: false,
                          };
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!draggingPinRef.current?.moved) handlePinClick(node);
                      }}
                    >
                      <rect
                        x={-10}
                        y={-10}
                        width={20}
                        height={20}
                        rx={3}
                        fill={isMeasured ? 'var(--accent-warn)' : 'var(--bg-surface)'}
                        stroke={isSelected ? 'var(--accent)' : 'var(--ink-primary)'}
                        strokeWidth={isSelected ? 2.2 : 1.35}
                      />
                      <text
                        y={4}
                        textAnchor="middle"
                        className={`map-inst-char mono ${isMeasured ? 'inverted' : ''}`}
                      >
                        {instBadgeChar(node.category)}
                      </text>
                      <text y={23} textAnchor="middle" className="map-inst-label">
                        {node.name}
                      </text>
                    </g>
                  );
                })}

            {/* 6. Business Pins (hollow square for closed/vacant, solid diamond for operating) */}
            {showBusinesses &&
              placedNodes
                .filter((n) => n.type === 'business')
                .map((node) => {
                  const cx = node.x * GRID_SIZE;
                  const cy = node.y * GRID_SIZE;
                  const isSelected = selectedEntity?.id === node.id;
                  const isMeasured = measurePins.includes(node.id);
                  const isInactive =
                    node.bizStatus === 'closed' || node.bizStatus === 'vacant';
                  return (
                    <g
                      key={node.id}
                      className="map-node"
                      transform={`translate(${cx}, ${cy})`}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (!measureMode && drawMode === 'none') {
                          draggingPinRef.current = {
                            id: node.id,
                            type: 'business',
                            moved: false,
                          };
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!draggingPinRef.current?.moved) handlePinClick(node);
                      }}
                    >
                      {isInactive ? (
                        <rect
                          x={-6}
                          y={-6}
                          width={12}
                          height={12}
                          fill="#FAFAFA"
                          stroke={isSelected ? 'var(--accent)' : 'var(--accent-warn)'}
                          strokeWidth={isSelected ? 2 : 1.5}
                          strokeDasharray="3 2"
                        />
                      ) : (
                        <polygon
                          points="0,-7 7,0 0,7 -7,0"
                          fill={isMeasured ? 'var(--accent-warn)' : 'var(--ink-primary)'}
                          stroke={isSelected ? 'var(--accent)' : '#FAFAFA'}
                          strokeWidth={isSelected ? 2 : 1.25}
                        />
                      )}
                      <text
                        y={19}
                        textAnchor="middle"
                        className={`map-biz-label ${isInactive ? 'inactive' : ''}`}
                      >
                        {node.name}
                      </text>
                    </g>
                  );
                })}

            {/* Active Draw Preview (Road or Ward Polygon) */}
            {drawMode !== 'none' && draftPoints.length > 0 && (
              <g pointerEvents="none">
                {drawMode === 'ward' && draftPoints.length >= 3 && (
                  <polygon
                    points={draftPoints
                      .map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`)
                      .join(' ')}
                    fill="rgba(180, 83, 9, 0.08)"
                    stroke="var(--accent-warn)"
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                  />
                )}
                <polyline
                  points={draftPoints
                    .map((p) => `${p.x * GRID_SIZE},${p.y * GRID_SIZE}`)
                    .join(' ')}
                  fill="none"
                  stroke="var(--accent-warn)"
                  strokeWidth={2.5}
                />
                {cursorPt && (
                  <line
                    x1={draftPoints[draftPoints.length - 1].x * GRID_SIZE}
                    y1={draftPoints[draftPoints.length - 1].y * GRID_SIZE}
                    x2={cursorPt.x * GRID_SIZE}
                    y2={cursorPt.y * GRID_SIZE}
                    stroke="var(--accent-warn)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                )}
                {draftPoints.map((p, idx) => (
                  <circle
                    key={`draft-${idx}`}
                    cx={p.x * GRID_SIZE}
                    cy={p.y * GRID_SIZE}
                    r={4.5}
                    fill="#fff"
                    stroke="var(--accent-warn)"
                    strokeWidth={2}
                  />
                ))}
              </g>
            )}
          </g>
        </svg>

        {/* Graphic Scale Bar (Bottom-Left) */}
        <div className="map-scale-bar mono">
          <div className="scale-bar-ticks">
            <span>0</span>
            <span>{twoGridVal.toFixed(2).replace(/\.00$/, '')}</span>
            <span>
              {fourGridVal.toFixed(2).replace(/\.00$/, '')} {scaleUnit}
            </span>
          </div>
          <div className="scale-bar-graphic">
            <span className="scale-seg dark" />
            <span className="scale-seg light" />
          </div>
        </div>

        {/* Minimal Compass Rose (Bottom-Right) */}
        <div className="map-compass-rose mono" aria-hidden="true">
          <svg width="34" height="38" viewBox="0 0 34 38">
            <polygon points="17,3 22,20 17,16 12,20" fill="var(--ink-primary)" />
            <polygon points="17,35 22,20 17,24 12,20" fill="var(--border-hairline)" />
            <text x="17" y="34" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--ink-muted)">
              N
            </text>
          </svg>
        </div>
      </div>

      {/* Collapsible Unplaced Pins Strip */}
      {unplacedItems.length > 0 && (
        <div className="unplaced-strip">
          <button
            type="button"
            className="unplaced-toggle"
            onClick={() => setUnplacedOpen((v) => !v)}
          >
            {unplacedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span className="mono">Unplaced ({unplacedItems.length})</span>
            <span className="unplaced-hint">Click any item, then click the map to place it</span>
          </button>
          {unplacedOpen && (
            <div className="unplaced-chips">
              {unplacedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`unplaced-chip ${placingTarget?.id === item.id ? 'active' : ''}`}
                  onClick={() => setPlacingTarget(item)}
                >
                  {item.name} <span className="mono">({item.type})</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
