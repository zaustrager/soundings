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
const isDev = !electron_1.app.isPackaged && process.argv.includes('--dev');
const DEFAULT_SETTINGS = {
    theme: 'newsroom-wire',
    editorDensity: 'comfortable',
    nudges: {
        showUnfiledCounter: true,
        showTimelineGaps: true,
        showMarginalia: true,
    },
    map: {
        gridUnitMiles: 0.25,
        walkMph: 3,
        driveMph: 22,
        transitMph: 14,
        snapToGrid: true,
    },
};
function getCitiesRoot() {
    return path.join(electron_1.app.getPath('userData'), 'cities');
}
function getSettingsPath() {
    return path.join(electron_1.app.getPath('userData'), 'settings.json');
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
    return (input
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'untitled-city');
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
            if (key === 'type' &&
                (val === 'ward' ||
                    val === 'institution' ||
                    val === 'business' ||
                    val === 'site' ||
                    val === 'stub')) {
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
function migrateAlmanacIfNeeded(slug, almanac) {
    if (!Array.isArray(almanac.stubs))
        almanac.stubs = [];
    if (!Array.isArray(almanac.transitLines))
        almanac.transitLines = [];
    if (!Array.isArray(almanac.businesses))
        almanac.businesses = [];
    if (!Array.isArray(almanac.sites))
        almanac.sites = [];
    if (!almanac.city.mapScaleUnit)
        almanac.city.mapScaleUnit = 'mi';
    if (typeof almanac.city.mapBackgroundOpacity !== 'number') {
        almanac.city.mapBackgroundOpacity = 0.35;
    }
    // Hydrate Harborview sample defaults if loaded from a Slice 1 userData folder
    if (slug === 'harborview-ma') {
        if (!almanac.city.profile) {
            almanac.city.profile = 'coastal_port';
        }
        const samplePath = path.join(getSampleCitySource(), 'almanac.json');
        if (fs.existsSync(samplePath)) {
            try {
                const sample = JSON.parse(fs.readFileSync(samplePath, 'utf-8'));
                if (!almanac.geography) {
                    almanac.geography = { water: [], parks: [], roads: [] };
                }
                if (!almanac.eras || almanac.eras.length === 0) {
                    almanac.eras = sample.eras;
                }
                if (almanac.transitLines.length === 0 && sample.transitLines) {
                    almanac.transitLines = sample.transitLines;
                }
                if (almanac.businesses && almanac.businesses.length === 0 && sample.businesses) {
                    almanac.businesses = sample.businesses;
                    almanac.institutions = almanac.institutions.filter((i) => i.id !== 'west-end-coop');
                }
                if (!almanac.geography && sample.geography) {
                    almanac.geography = sample.geography;
                }
                else if (almanac.geography && sample.geography) {
                    if (!Array.isArray(almanac.geography.water) || almanac.geography.water.length === 0) {
                        almanac.geography.water = sample.geography.water;
                    }
                    if (!Array.isArray(almanac.geography.parks) || almanac.geography.parks.length === 0) {
                        almanac.geography.parks = sample.geography.parks;
                    }
                    if (!Array.isArray(almanac.geography.roads) || almanac.geography.roads.length === 0) {
                        almanac.geography.roads = sample.geography.roads;
                    }
                }
                almanac.wards = almanac.wards.map((w) => {
                    const sw = sample.wards.find((s) => s.id === w.id);
                    if (!sw)
                        return w;
                    return {
                        ...w,
                        mapX: w.mapX ?? sw.mapX,
                        mapY: w.mapY ?? sw.mapY,
                        polygon: w.polygon && w.polygon.length >= 3 ? w.polygon : sw.polygon,
                        snapshots: w.snapshots ?? sw.snapshots,
                    };
                });
                almanac.institutions = almanac.institutions.map((i) => {
                    const si = sample.institutions.find((s) => s.id === i.id);
                    if (!si)
                        return i;
                    return {
                        ...i,
                        mapX: i.mapX ?? si.mapX,
                        mapY: i.mapY ?? si.mapY,
                    };
                });
            }
            catch {
                // Ignore sample hydration errors
            }
        }
    }
    if (!almanac.geography) {
        almanac.geography = { water: [], parks: [], roads: [] };
    }
    if (!almanac.eras || almanac.eras.length === 0) {
        almanac.eras = [
            { id: '1920', label: '1920', year: 1920 },
            { id: '1965', label: '1965', year: 1965 },
            { id: '2000', label: '2000', year: 2000 },
            { id: '2026', label: '2026 — Current', year: 2026, isCurrent: true },
        ];
    }
    return almanac;
}
function loadCityBundle(slug) {
    const cityDir = path.join(getCitiesRoot(), slug);
    const almanacPath = path.join(cityDir, 'almanac.json');
    const almanacRaw = fs.readFileSync(almanacPath, 'utf-8');
    const almanac = migrateAlmanacIfNeeded(slug, JSON.parse(almanacRaw));
    const dossiersDir = path.join(cityDir, 'dossiers');
    fs.mkdirSync(dossiersDir, { recursive: true });
    if (slug === 'harborview-ma') {
        if (!almanac.city.profile) {
            almanac.city.profile = 'coastal_port';
        }
        const sampleDossiersDir = path.join(getSampleCitySource(), 'dossiers');
        if (fs.existsSync(sampleDossiersDir)) {
            for (const f of fs.readdirSync(sampleDossiersDir)) {
                const dest = path.join(dossiersDir, f);
                if (!fs.existsSync(dest)) {
                    fs.copyFileSync(path.join(sampleDossiersDir, f), dest);
                }
            }
        }
    }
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
function loadSettings() {
    const p = getSettingsPath();
    if (!fs.existsSync(p))
        return DEFAULT_SETTINGS;
    try {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
        return {
            theme: parsed.theme || DEFAULT_SETTINGS.theme,
            editorDensity: parsed.editorDensity || DEFAULT_SETTINGS.editorDensity,
            lastCitySlug: parsed.lastCitySlug,
            nudges: { ...DEFAULT_SETTINGS.nudges, ...(parsed.nudges || {}) },
            map: { ...DEFAULT_SETTINGS.map, ...(parsed.map || {}) },
        };
    }
    catch {
        return DEFAULT_SETTINGS;
    }
}
function imageFileToDataUrl(filePath) {
    if (!fs.existsSync(filePath))
        return null;
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === '.svg'
        ? 'image/svg+xml'
        : ext === '.png'
            ? 'image/png'
            : ext === '.jpg' || ext === '.jpeg'
                ? 'image/jpeg'
                : 'application/octet-stream';
    const buf = fs.readFileSync(filePath);
    return `data:${mime};base64,${buf.toString('base64')}`;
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
                mapScaleUnit: 'mi',
                mapBackgroundOpacity: 0.35,
            },
            eras: [
                { id: '1920', label: '1920', year: 1920 },
                { id: '1965', label: '1965', year: 1965 },
                { id: '2000', label: '2000', year: 2000 },
                { id: '2026', label: '2026 — Current', year: 2026, isCurrent: true },
            ],
            wards: [],
            institutions: [],
            businesses: [],
            sites: [],
            timeline: [],
            stubs: [],
            transitLines: [],
            geography: { water: [], parks: [], roads: [] },
        };
        fs.writeFileSync(path.join(cityDir, 'almanac.json'), JSON.stringify(almanac, null, 2), 'utf-8');
        return { almanac, dossiers: {} };
    });
    electron_1.ipcMain.handle('app:getUserDataPath', () => getCitiesRoot());
    electron_1.ipcMain.handle('app:getCityFolder', (_event, slug) => path.join(getCitiesRoot(), slug));
    electron_1.ipcMain.handle('app:openCityFolder', async (_event, slug) => {
        const dir = path.join(getCitiesRoot(), slug);
        fs.mkdirSync(dir, { recursive: true });
        await electron_1.shell.openPath(dir);
        return true;
    });
    electron_1.ipcMain.handle('settings:load', () => loadSettings());
    electron_1.ipcMain.handle('settings:save', (_event, settings) => {
        fs.mkdirSync(electron_1.app.getPath('userData'), { recursive: true });
        fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
        return true;
    });
    electron_1.ipcMain.handle('map:pickBackground', async (_event, slug) => {
        const res = await electron_1.dialog.showOpenDialog({
            title: 'Select Local Map Background',
            properties: ['openFile'],
            filters: [{ name: 'Images', extensions: ['png', 'svg', 'jpg', 'jpeg'] }],
        });
        if (res.canceled || res.filePaths.length === 0)
            return null;
        const src = res.filePaths[0];
        const ext = path.extname(src).toLowerCase() || '.png';
        const fileName = `map${ext}`;
        const dest = path.join(getCitiesRoot(), slug, fileName);
        fs.copyFileSync(src, dest);
        const dataUrl = imageFileToDataUrl(dest);
        return dataUrl ? { fileName, dataUrl } : null;
    });
    electron_1.ipcMain.handle('map:copyBackgroundFromPath', (_event, slug, sourcePath) => {
        if (!sourcePath || !fs.existsSync(sourcePath))
            return null;
        const ext = path.extname(sourcePath).toLowerCase();
        if (!['.png', '.svg', '.jpg', '.jpeg'].includes(ext))
            return null;
        const fileName = `map${ext}`;
        const dest = path.join(getCitiesRoot(), slug, fileName);
        fs.copyFileSync(sourcePath, dest);
        const dataUrl = imageFileToDataUrl(dest);
        return dataUrl ? { fileName, dataUrl } : null;
    });
    electron_1.ipcMain.handle('map:loadBackground', (_event, slug, fileName) => {
        if (!fileName)
            return null;
        return imageFileToDataUrl(path.join(getCitiesRoot(), slug, fileName));
    });
    electron_1.ipcMain.handle('export:dossierMarkdown', async (_event, defaultFileName, content) => {
        const res = await electron_1.dialog.showSaveDialog({
            title: 'Export Dossier Markdown',
            defaultPath: defaultFileName,
            filters: [{ name: 'Markdown', extensions: ['md'] }],
        });
        if (res.canceled || !res.filePath)
            return null;
        fs.writeFileSync(res.filePath, content, 'utf-8');
        return res.filePath;
    });
    electron_1.ipcMain.handle('export:cityBundle', async (_event, slug, almanac, summaryMd, dossiers) => {
        const res = await electron_1.dialog.showOpenDialog({
            title: 'Choose Folder for City Briefing Bundle',
            properties: ['openDirectory', 'createDirectory'],
        });
        if (res.canceled || res.filePaths.length === 0)
            return null;
        const exportDir = path.join(res.filePaths[0], `${slug}-briefing`);
        const dossiersDir = path.join(exportDir, 'dossiers');
        fs.mkdirSync(dossiersDir, { recursive: true });
        fs.writeFileSync(path.join(exportDir, 'almanac.json'), JSON.stringify(almanac, null, 2), 'utf-8');
        fs.writeFileSync(path.join(exportDir, 'SUMMARY.md'), summaryMd, 'utf-8');
        for (const [id, md] of Object.entries(dossiers)) {
            fs.writeFileSync(path.join(dossiersDir, `${id}.md`), md, 'utf-8');
        }
        return exportDir;
    });
    electron_1.ipcMain.handle('dossiers:delete', (_event, slug, entityId) => {
        const filePath = path.join(getCitiesRoot(), slug, 'dossiers', `${entityId}.md`);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
        return true;
    });
    electron_1.ipcMain.handle('dossiers:archive', (_event, slug, entityId) => {
        const srcPath = path.join(getCitiesRoot(), slug, 'dossiers', `${entityId}.md`);
        if (fs.existsSync(srcPath)) {
            const archiveDir = path.join(getCitiesRoot(), slug, 'archive');
            fs.mkdirSync(archiveDir, { recursive: true });
            fs.renameSync(srcPath, path.join(archiveDir, `${entityId}.md`));
        }
        return true;
    });
    electron_1.ipcMain.handle('city:backup', async (_event, slug) => {
        const res = await electron_1.dialog.showOpenDialog({
            title: 'Choose Destination Folder for City Backup',
            properties: ['openDirectory', 'createDirectory'],
        });
        if (res.canceled || res.filePaths.length === 0)
            return null;
        const dateStamp = new Date().toISOString().slice(0, 10);
        const baseName = `${slug}-backup-${dateStamp}`;
        let destDir = path.join(res.filePaths[0], baseName);
        let n = 2;
        while (fs.existsSync(destDir)) {
            destDir = path.join(res.filePaths[0], `${baseName}-${n++}`);
        }
        copyDirRecursive(path.join(getCitiesRoot(), slug), destDir);
        return destDir;
    });
    electron_1.ipcMain.handle('city:restore', async () => {
        const res = await electron_1.dialog.showOpenDialog({
            title: 'Select City Folder to Restore / Import',
            properties: ['openDirectory'],
        });
        if (res.canceled || res.filePaths.length === 0)
            return null;
        const srcDir = res.filePaths[0];
        const almanacPath = path.join(srcDir, 'almanac.json');
        if (!fs.existsSync(almanacPath)) {
            await electron_1.dialog.showMessageBox({
                type: 'error',
                title: 'Invalid City Folder',
                message: 'Selected folder does not contain an almanac.json file.',
            });
            return null;
        }
        let parsed;
        try {
            parsed = JSON.parse(fs.readFileSync(almanacPath, 'utf-8'));
            if (!parsed.city?.name || !Array.isArray(parsed.wards)) {
                throw new Error('Missing required almanac fields');
            }
        }
        catch {
            await electron_1.dialog.showMessageBox({
                type: 'error',
                title: 'Invalid almanac.json',
                message: 'The almanac.json file in the selected folder could not be parsed.',
            });
            return null;
        }
        const baseSlug = slugify(parsed.city.slug || parsed.city.name);
        let targetSlug = baseSlug;
        const citiesRoot = getCitiesRoot();
        const existingDir = path.join(citiesRoot, targetSlug);
        if (fs.existsSync(existingDir)) {
            const choice = await electron_1.dialog.showMessageBox({
                type: 'question',
                buttons: ['Import as Copy', 'Overwrite Existing', 'Cancel'],
                defaultId: 0,
                cancelId: 2,
                title: 'City Already Exists',
                message: `A city with slug "${targetSlug}" already exists in Soundings.`,
                detail: 'Choose whether to import as a separate copy or overwrite the existing folder.',
            });
            if (choice.response === 2)
                return null;
            if (choice.response === 0) {
                let counter = 2;
                while (fs.existsSync(path.join(citiesRoot, `${baseSlug}-restored-${counter}`))) {
                    counter++;
                }
                targetSlug = `${baseSlug}-restored-${counter}`;
            }
        }
        const destDir = path.join(citiesRoot, targetSlug);
        copyDirRecursive(srcDir, destDir);
        parsed.city.slug = targetSlug;
        fs.writeFileSync(path.join(destDir, 'almanac.json'), JSON.stringify(parsed, null, 2), 'utf-8');
        return { slug: targetSlug, name: parsed.city.name };
    });
    electron_1.ipcMain.handle('app:getSystemInfo', () => {
        let appVersion = electron_1.app.getVersion();
        let buildNumber = 1;
        try {
            const pkgPath = path.join(electron_1.app.getAppPath(), 'package.json');
            if (fs.existsSync(pkgPath)) {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
                if (pkg.version)
                    appVersion = pkg.version;
                if (typeof pkg.buildNumber === 'number')
                    buildNumber = pkg.buildNumber;
            }
        }
        catch {
            // Fallback to defaults
        }
        return {
            appVersion,
            buildNumber,
            electronVersion: process.versions.electron,
            nodeVersion: process.versions.node,
            platform: process.platform,
            arch: process.arch,
        };
    });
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
        win.loadFile(path.join(electron_1.app.getAppPath(), 'dist', 'index.html'));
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
