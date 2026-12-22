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
};
electron_1.contextBridge.exposeInMainWorld('soundings', api);
