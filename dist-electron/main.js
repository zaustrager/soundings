"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const isDev = !electron_1.app.isPackaged;
function getCitiesRoot() {
    return path.join(electron_1.app.getPath('userData'), 'cities');
}
function getSampleCitySource() {
    const devPath = path.join(electron_1.app.getAppPath(), 'resources', 'sample-city');
    if (fs.existsSync(devPath))
        return devPath;
    return path.join(process.resourcesPath, 'sample-city');
}
function copyDirRecursive(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirRecursive(srcPath, destPath);
        }
        else {
            fs.copyFileSync(srcPath, destPath);
        }
    }
}
function ensureSampleCity() {
    const citiesRoot = getCitiesRoot();
    fs.mkdirSync(citiesRoot, { recursive: true });
    const targetDir = path.join(citiesRoot, 'harborview-ma');
    if (!fs.existsSync(targetDir)) {
        const srcDir = getSampleCitySource();
        if (fs.existsSync(srcDir)) {
            copyDirRecursive(srcDir, targetDir);
        }
    }
}
function slugify(input) {
    return input
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'untitled-city';
}
function parseDossierMarkdown(fileId, raw) {
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    const today = new Date().toISOString().slice(0, 10);
    const frontmatter = {
        id: fileId,
        type: 'ward',
        updated: today,
    };
    let body = raw;
    if (match) {
        const yamlBlock = match[1];
        body = match[2].replace(/^\r?\n/, '');
        for (const line of yamlBlock.split(/\r?\n/)) {
            const colonIdx = line.indexOf(':');
            if (colonIdx === -1)
                continue;
            const key = line.slice(0, colonIdx).trim();
            const val = line.slice(colonIdx + 1).trim();
            if (key === 'id' && val)
                frontmatter.id = val;
            if (key === 'type' && (val === 'ward' || val === 'institution' || val === 'stub')) {
                frontmatter.type = val;
            }
            if (key === 'updated' && val)
                frontmatter.updated = val;
        }
    }
    return {
        id: frontmatter.id,
        frontmatter,
        body,
        raw,
    };
}
function serializeDossierMarkdown(id, type, body) {
    const updated = new Date().toISOString().slice(0, 10);
    const cleanBody = body.replace(/^\r?\n+/, '');
    const raw = `---\nid: ${id}\ntype: ${type}\nupdated: ${updated}\n---\n\n${cleanBody}`;
    return { raw, updated };
}
function loadCityBundle(slug) {
    const cityDir = path.join(getCitiesRoot(), slug);
    const almanacPath = path.join(cityDir, 'almanac.json');
    const almanacRaw = fs.readFileSync(almanacPath, 'utf-8');
    const almanac = JSON.parse(almanacRaw);
    if (!Array.isArray(almanac.stubs)) {
        almanac.stubs = [];
    }
    const dossiersDir = path.join(cityDir, 'dossiers');
    fs.mkdirSync(dossiersDir, { recursive: true });
    const dossiers = {};
    for (const fileName of fs.readdirSync(dossiersDir)) {
        if (!fileName.endsWith('.md'))
            continue;
        const entityId = fileName.slice(0, -3);
        const raw = fs.readFileSync(path.join(dossiersDir, fileName), 'utf-8');
        dossiers[entityId] = parseDossierMarkdown(entityId, raw);
    }
    return { almanac, dossiers };
}
function listCities() {
    const citiesRoot = getCitiesRoot();
    if (!fs.existsSync(citiesRoot))
        return [];
    const results = [];
    for (const entry of fs.readdirSync(citiesRoot, { withFileTypes: true })) {
        if (!entry.isDirectory())
            continue;
        const almanacPath = path.join(citiesRoot, entry.name, 'almanac.json');
        if (!fs.existsSync(almanacPath))
            continue;
        try {
            const almanac = JSON.parse(fs.readFileSync(almanacPath, 'utf-8'));
            const totalPopulation = (almanac.wards || []).reduce((sum, w) => sum + (Number(w.population) || 0), 0);
            results.push({
                slug: entry.name,
                name: almanac.city?.name || entry.name,
                stateOrRegion: almanac.city?.stateOrRegion || '',
                totalPopulation,
                wardCount: (almanac.wards || []).length,
                institutionCount: (almanac.institutions || []).length,
            });
        }
        catch {
            // Skip malformed city directory
        }
    }
    return results.sort((a, b) => a.name.localeCompare(b.name));
}
function registerIpcHandlers() {
    electron_1.ipcMain.handle('cities:list', () => listCities());
    electron_1.ipcMain.handle('cities:load', (_event, slug) => loadCityBundle(slug));
    electron_1.ipcMain.handle('cities:saveAlmanac', (_event, slug, almanac) => {
        const cityDir = path.join(getCitiesRoot(), slug);
        fs.mkdirSync(cityDir, { recursive: true });
        const almanacPath = path.join(cityDir, 'almanac.json');
        fs.writeFileSync(almanacPath, JSON.stringify(almanac, null, 2), 'utf-8');
        return true;
    });
    electron_1.ipcMain.handle('cities:saveDossier', (_event, slug, entityId, entityType, body) => {
        const dossiersDir = path.join(getCitiesRoot(), slug, 'dossiers');
        fs.mkdirSync(dossiersDir, { recursive: true });
        const { raw, updated } = serializeDossierMarkdown(entityId, entityType, body);
        const filePath = path.join(dossiersDir, `${entityId}.md`);
        fs.writeFileSync(filePath, raw, 'utf-8');
        return {
            id: entityId,
            frontmatter: { id: entityId, type: entityType, updated },
            body: body.replace(/^\r?\n+/, ''),
            raw,
        };
    });
    electron_1.ipcMain.handle('cities:createEmpty', (_event, name, stateOrRegion) => {
        const citiesRoot = getCitiesRoot();
        const baseSlug = slugify(stateOrRegion ? `${name}-${stateOrRegion}` : name);
        let slug = baseSlug;
        let counter = 2;
        while (fs.existsSync(path.join(citiesRoot, slug))) {
            slug = `${baseSlug}-${counter++}`;
        }
        const cityDir = path.join(citiesRoot, slug);
        fs.mkdirSync(path.join(cityDir, 'dossiers'), { recursive: true });
        const almanac = {
            city: {
                slug,
                name: name.trim() || 'New Municipality',
                stateOrRegion: stateOrRegion.trim(),
                foundedYear: new Date().getFullYear(),
                motto: '',
                notes: 'Fresh municipal ledger. Add wards, institutions, and timeline milestones to begin.',
            },
            wards: [],
            institutions: [],
            timeline: [],
            stubs: [],
        };
        fs.writeFileSync(path.join(cityDir, 'almanac.json'), JSON.stringify(almanac, null, 2), 'utf-8');
        return { almanac, dossiers: {} };
    });
    electron_1.ipcMain.handle('app:getUserDataPath', () => getCitiesRoot());
}
function createWindow() {
    const win = new electron_1.BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1024,
        minHeight: 680,
        title: 'Soundings — Municipal Wire & Dossier Desk',
        backgroundColor: '#EFEFEF',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    if (isDev) {
        win.loadURL('http://127.0.0.1:5173');
    }
    else {
        win.loadFile(path.join(__dirname, '../dist/index.html'));
    }
}
electron_1.app.whenReady().then(() => {
    ensureSampleCity();
    registerIpcHandlers();
    createWindow();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        electron_1.app.quit();
    }
});
