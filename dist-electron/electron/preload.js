"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const api = {
    listCities: () => electron_1.ipcRenderer.invoke('cities:list'),
    loadCity: (slug) => electron_1.ipcRenderer.invoke('cities:load', slug),
    saveAlmanac: (slug, almanac) => electron_1.ipcRenderer.invoke('cities:saveAlmanac', slug, almanac),
    saveDossier: (slug, entityId, entityType, body) => electron_1.ipcRenderer.invoke('cities:saveDossier', slug, entityId, entityType, body),
    createEmptyCity: (name, stateOrRegion) => electron_1.ipcRenderer.invoke('cities:createEmpty', name, stateOrRegion),
    getCitiesRoot: () => electron_1.ipcRenderer.invoke('app:getUserDataPath'),
    getCityFolder: (slug) => electron_1.ipcRenderer.invoke('app:getCityFolder', slug),
    openCityFolder: (slug) => electron_1.ipcRenderer.invoke('app:openCityFolder', slug),
    loadSettings: () => electron_1.ipcRenderer.invoke('settings:load'),
    saveSettings: (settings) => electron_1.ipcRenderer.invoke('settings:save', settings),
    pickMapBackground: (slug) => electron_1.ipcRenderer.invoke('map:pickBackground', slug),
    copyMapBackgroundFromPath: (slug, sourcePath) => electron_1.ipcRenderer.invoke('map:copyBackgroundFromPath', slug, sourcePath),
    loadMapBackground: (slug, fileName) => electron_1.ipcRenderer.invoke('map:loadBackground', slug, fileName),
    exportDossierMarkdown: (defaultFileName, content) => electron_1.ipcRenderer.invoke('export:dossierMarkdown', defaultFileName, content),
    exportCityBundle: (slug, almanac, summaryMd, dossiers) => electron_1.ipcRenderer.invoke('export:cityBundle', slug, almanac, summaryMd, dossiers),
    deleteDossier: (slug, entityId) => electron_1.ipcRenderer.invoke('dossiers:delete', slug, entityId),
    archiveDossierFile: (slug, entityId) => electron_1.ipcRenderer.invoke('dossiers:archive', slug, entityId),
    backupCity: (slug) => electron_1.ipcRenderer.invoke('city:backup', slug),
    restoreCity: () => electron_1.ipcRenderer.invoke('city:restore'),
    getSystemInfo: () => electron_1.ipcRenderer.invoke('app:getSystemInfo'),
};
electron_1.contextBridge.exposeInMainWorld('soundings', api);
