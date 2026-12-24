export type EntityKind = 'ward' | 'institution' | 'business' | 'site' | 'stub';

export type SiteCategory =
  | 'residence'
  | 'landmark'
  | 'ruin'
  | 'natural'
  | 'civic_site'
  | 'other';

export interface Site {
  id: string;
  name: string;
  wardId: string;
  category: SiteCategory;
  yearBuilt?: number;
  significance?: string;
  notes?: string;
  mapX?: number;
  mapY?: number;
  archived?: boolean;
}

export type BusinessSector =
  | 'retail'
  | 'dining'
  | 'industrial'
  | 'maritime'
  | 'services'
  | 'grocery'
  | 'healthcare'
  | 'other';

export type BusinessStatus = 'operating' | 'closed' | 'vacant' | 'relocated';

export interface Business {
  id: string;
  name: string;
  wardId: string;
  sector: BusinessSector;
  status: BusinessStatus;
  openedYear?: number;
  closedYear?: number;
  formerUse?: string;
  employees?: number;
  owner?: string;
  mapX?: number;
  mapY?: number;
  notes?: string;
  archived?: boolean;
}

export type InstitutionCategory =
  | 'school'
  | 'fire_station'
  | 'police_precinct'
  | 'grocery_store'
  | 'library'
  | 'hospital'
  | 'civic'
  | 'other';

export interface EraSnapshot {
  population?: number;
  medianRent?: number;
  status?: string;
}

export interface EraDefinition {
  id: string;
  label: string;
  year: number;
  isCurrent?: boolean;
}

export interface MapPoint {
  x: number;
  y: number;
}

export interface RoadFeature {
  id: string;
  name: string;
  tier: 'primary' | 'secondary';
  points: MapPoint[];
}

export interface WaterFeature {
  id: string;
  name: string;
  kind: 'harbor' | 'river';
  points: MapPoint[];
}

export interface ParkFeature {
  id: string;
  name: string;
  points: MapPoint[];
}

export interface GeographyData {
  water: WaterFeature[];
  parks: ParkFeature[];
  roads: RoadFeature[];
}

export interface Ward {
  id: string;
  name: string;
  population: number;
  historicalPeakPopulation?: number;
  historicalPeakYear?: number;
  medianRent: number;
  foundedYear: number;
  zoning: string;
  areaSqMi: number;
  summary: string;
  mapX?: number;
  mapY?: number;
  polygon?: MapPoint[];
  snapshots?: Record<string, EraSnapshot>;
  notes?: string;
  archived?: boolean;
}

export interface Institution {
  id: string;
  name: string;
  category: InstitutionCategory;
  wardId: string;
  foundedYear: number;
  staffCount: number;
  annualBudget: number;
  status: 'Active' | 'Defunct' | 'Planned';
  address: string;
  mapX?: number;
  mapY?: number;
  notes?: string;
  archived?: boolean;
}

export interface TransitLine {
  id: string;
  name: string;
  color?: string;
  nodeIds: string[];
}

export interface StubEntity {
  id: string;
  name: string;
  createdAt: string;
  sourceMentions: string[];
  notes?: string;
}

export interface TimelineEvent {
  id: string;
  year: number;
  title: string;
  category: 'civic' | 'economic' | 'infrastructure' | 'incident' | 'institution';
  wardId?: string;
  significance?: 'major' | 'minor';
  summary: string;
}

export type CityProfile =
  | 'standard'
  | 'coastal_port'
  | 'college_town'
  | 'suburban'
  | 'seasonal_resort';

export interface CityMetadata {
  slug: string;
  name: string;
  stateOrRegion: string;
  foundedYear: number;
  motto: string;
  notes: string;
  profile?: CityProfile;
  mapScaleUnit?: 'mi' | 'km';
  mapBackgroundImage?: string;
  mapBackgroundOpacity?: number;
}

export interface AlmanacData {
  city: CityMetadata;
  wards: Ward[];
  institutions: Institution[];
  businesses?: Business[];
  sites?: Site[];
  timeline: TimelineEvent[];
  stubs: StubEntity[];
  eras?: EraDefinition[];
  transitLines?: TransitLine[];
  geography?: GeographyData;
}

export interface DossierFrontmatter {
  id: string;
  type: EntityKind;
  updated: string;
}

export interface DossierFile {
  id: string;
  frontmatter: DossierFrontmatter;
  body: string;
  raw: string;
}

export interface CitySummary {
  slug: string;
  name: string;
  stateOrRegion: string;
  totalPopulation: number;
  wardCount: number;
  institutionCount: number;
}

export interface CityBundle {
  almanac: AlmanacData;
  dossiers: Record<string, DossierFile>;
}

export type NavSection =
  | 'overview'
  | 'wards'
  | 'institutions'
  | 'businesses'
  | 'timeline'
  | 'map'
  | 'realism';

export interface SelectedEntity {
  id: string;
  type: EntityKind;
}

export interface UnfiledReference {
  token: string;
  normalizedId: string;
  mentionedInIds: string[];
}

export type ThemeId = 'newsroom-wire' | 'municipal-blueprint' | 'county-survey';
export type EditorDensity = 'compact' | 'comfortable';

export interface AppSettings {
  theme: ThemeId;
  editorDensity: EditorDensity;
  lastCitySlug?: string;
  nudges: {
    showUnfiledCounter: boolean;
    showTimelineGaps: boolean;
    showMarginalia: boolean;
  };
  map: {
    gridUnitMiles: number;
    walkMph: number;
    driveMph: number;
    transitMph: number;
    snapToGrid: boolean;
  };
}

export interface SystemInfoPayload {
  appVersion: string;
  buildNumber: number;
  electronVersion: string;
  nodeVersion: string;
  platform: string;
  arch: string;
}
