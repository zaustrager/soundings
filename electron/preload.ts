import { contextBridge, ipcRenderer } from 'electron';
import type {
  AlmanacData,
  AppSettings,
  CityBundle,
  CitySummary,
  DossierFile,
  EntityKind,
  SystemInfoPayload,
} from '../src/types/soundings';

export interface SoundingsApi {
  listCities: () => Promise<CitySummary[]>;
  loadCity: (slug: string) => Promise<CityBundle>;
  saveAlmanac: (slug: string, almanac: AlmanacData) => Promise<boolean>;
  saveDossier: (slug: string, entityId: string, entityType: EntityKind, body: string) => Promise<DossierFile>;
  createEmptyCity: (name: string, stateOrRegion: string) => Promise<CityBundle>;
  getCitiesRoot: () => Promise<string>;
  getCityFolder: (slug: string) => Promise<string>;
  openCityFolder: (slug: string) => Promise<boolean>;
  loadSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<boolean>;
  pickMapBackground: (slug: string) => Promise<{ fileName: string; dataUrl: string } | null>;
  copyMapBackgroundFromPath: (slug: string, sourcePath: string) => Promise<{ fileName: string; dataUrl: string } | null>;
  loadMapBackground: (slug: string, fileName: string) => Promise<string | null>;
  exportDossierMarkdown: (defaultFileName: string, content: string) => Promise<string | null>;
  exportCityBundle: (
    slug: string,
    almanac: AlmanacData,
    summaryMd: string,
    dossiers: Record<string, string>
  ) => Promise<string | null>;
  deleteDossier: (slug: string, entityId: string) => Promise<boolean>;
  archiveDossierFile: (slug: string, entityId: string) => Promise<boolean>;
  backupCity: (slug: string) => Promise<string | null>;
  restoreCity: () => Promise<{ slug: string; name: string } | null>;
  getSystemInfo: () => Promise<SystemInfoPayload>;
}

const api: SoundingsApi = {
  listCities: () => ipcRenderer.invoke('cities:list'),
  loadCity: (slug: string) => ipcRenderer.invoke('cities:load', slug),
  saveAlmanac: (slug: string, almanac: AlmanacData) => ipcRenderer.invoke('cities:saveAlmanac', slug, almanac),
  saveDossier: (slug: string, entityId: string, entityType: EntityKind, body: string) =>
    ipcRenderer.invoke('cities:saveDossier', slug, entityId, entityType, body),
  createEmptyCity: (name: string, stateOrRegion: string) =>
    ipcRenderer.invoke('cities:createEmpty', name, stateOrRegion),
  getCitiesRoot: () => ipcRenderer.invoke('app:getUserDataPath'),
  getCityFolder: (slug: string) => ipcRenderer.invoke('app:getCityFolder', slug),
  openCityFolder: (slug: string) => ipcRenderer.invoke('app:openCityFolder', slug),
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings: AppSettings) => ipcRenderer.invoke('settings:save', settings),
  pickMapBackground: (slug: string) => ipcRenderer.invoke('map:pickBackground', slug),
  copyMapBackgroundFromPath: (slug: string, sourcePath: string) =>
    ipcRenderer.invoke('map:copyBackgroundFromPath', slug, sourcePath),
  loadMapBackground: (slug: string, fileName: string) =>
    ipcRenderer.invoke('map:loadBackground', slug, fileName),
  exportDossierMarkdown: (defaultFileName: string, content: string) =>
    ipcRenderer.invoke('export:dossierMarkdown', defaultFileName, content),
  exportCityBundle: (slug: string, almanac: AlmanacData, summaryMd: string, dossiers: Record<string, string>) =>
    ipcRenderer.invoke('export:cityBundle', slug, almanac, summaryMd, dossiers),
  deleteDossier: (slug: string, entityId: string) =>
    ipcRenderer.invoke('dossiers:delete', slug, entityId),
  archiveDossierFile: (slug: string, entityId: string) =>
    ipcRenderer.invoke('dossiers:archive', slug, entityId),
  backupCity: (slug: string) => ipcRenderer.invoke('city:backup', slug),
  restoreCity: () => ipcRenderer.invoke('city:restore'),
  getSystemInfo: () => ipcRenderer.invoke('app:getSystemInfo'),
};

contextBridge.exposeInMainWorld('soundings', api);
