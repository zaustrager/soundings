import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  AlmanacData,
  AppSettings,
  CityBundle,
  CitySummary,
  DossierFile,
  DossierFrontmatter,
  EntityKind,
  SystemInfoPayload,
} from '../src/types/soundings';

const isDev = !app.isPackaged && process.argv.includes('--dev');

const DEFAULT_SETTINGS: AppSettings = {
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

function getCitiesRoot(): string {
  return path.join(app.getPath('userData'), 'cities');
}

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

function getSampleCitySource(): string {
  const devPath = path.join(app.getAppPath(), 'resources', 'sample-city');
  if (fs.existsSync(devPath)) return devPath;
  return path.join(process.resourcesPath, 'sample-city');
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function ensureSampleCity(): void {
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

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled-city'
  );
}

function parseDossierMarkdown(fileId: string, raw: string): DossierFile {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const today = new Date().toISOString().slice(0, 10);
  const frontmatter: DossierFrontmatter = {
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
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const val = line.slice(colonIdx + 1).trim();
      if (key === 'id' && val) frontmatter.id = val;
      if (
        key === 'type' &&
        (val === 'ward' ||
          val === 'institution' ||
          val === 'business' ||
          val === 'site' ||
          val === 'stub')
      ) {
        frontmatter.type = val;
      }
      if (key === 'updated' && val) frontmatter.updated = val;
    }
  }

  return {
    id: frontmatter.id,
    frontmatter,
    body,
    raw,
  };
}

function serializeDossierMarkdown(
  id: string,
  type: EntityKind,
  body: string
): { raw: string; updated: string } {
  const updated = new Date().toISOString().slice(0, 10);
  const cleanBody = body.replace(/^\r?\n+/, '');
  const raw = `---\nid: ${id}\ntype: ${type}\nupdated: ${updated}\n---\n\n${cleanBody}`;
  return { raw, updated };
}

function migrateAlmanacIfNeeded(slug: string, almanac: AlmanacData): AlmanacData {
  if (!Array.isArray(almanac.stubs)) almanac.stubs = [];
  if (!Array.isArray(almanac.transitLines)) almanac.transitLines = [];
  if (!Array.isArray(almanac.businesses)) almanac.businesses = [];
  if (!Array.isArray(almanac.sites)) almanac.sites = [];
  if (!almanac.city.mapScaleUnit) almanac.city.mapScaleUnit = 'mi';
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
        const sample = JSON.parse(fs.readFileSync(samplePath, 'utf-8')) as AlmanacData;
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
        } else if (almanac.geography && sample.geography) {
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
          if (!sw) return w;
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
          if (!si) return i;
          return {
            ...i,
            mapX: i.mapX ?? si.mapX,
            mapY: i.mapY ?? si.mapY,
          };
        });
      } catch {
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

function loadCityBundle(slug: string): CityBundle {
  const cityDir = path.join(getCitiesRoot(), slug);
  const almanacPath = path.join(cityDir, 'almanac.json');
  const almanacRaw = fs.readFileSync(almanacPath, 'utf-8');
  const almanac = migrateAlmanacIfNeeded(slug, JSON.parse(almanacRaw) as AlmanacData);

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
  const dossiers: Record<string, DossierFile> = {};

  for (const fileName of fs.readdirSync(dossiersDir)) {
    if (!fileName.endsWith('.md')) continue;
    const entityId = fileName.slice(0, -3);
    const raw = fs.readFileSync(path.join(dossiersDir, fileName), 'utf-8');
    dossiers[entityId] = parseDossierMarkdown(entityId, raw);
  }

  return { almanac, dossiers };
}

function listCities(): CitySummary[] {
  const citiesRoot = getCitiesRoot();
  if (!fs.existsSync(citiesRoot)) return [];
  const results: CitySummary[] = [];

  for (const entry of fs.readdirSync(citiesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const almanacPath = path.join(citiesRoot, entry.name, 'almanac.json');
    if (!fs.existsSync(almanacPath)) continue;
    try {
      const almanac = JSON.parse(fs.readFileSync(almanacPath, 'utf-8')) as AlmanacData;
      const totalPopulation = (almanac.wards || []).reduce(
        (sum, w) => sum + (Number(w.population) || 0),
        0
      );
      results.push({
        slug: entry.name,
        name: almanac.city?.name || entry.name,
        stateOrRegion: almanac.city?.stateOrRegion || '',
        totalPopulation,
        wardCount: (almanac.wards || []).length,
        institutionCount: (almanac.institutions || []).length,
      });
    } catch {
      // Skip malformed city directory
    }
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

function loadSettings(): AppSettings {
  const p = getSettingsPath();
  if (!fs.existsSync(p)) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as Partial<AppSettings>;
    return {
      theme: parsed.theme || DEFAULT_SETTINGS.theme,
      editorDensity: parsed.editorDensity || DEFAULT_SETTINGS.editorDensity,
      lastCitySlug: parsed.lastCitySlug,
      nudges: { ...DEFAULT_SETTINGS.nudges, ...(parsed.nudges || {}) },
      map: { ...DEFAULT_SETTINGS.map, ...(parsed.map || {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function imageFileToDataUrl(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.svg'
      ? 'image/svg+xml'
      : ext === '.png'
      ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : 'application/octet-stream';
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function registerIpcHandlers(): void {
  ipcMain.handle('cities:list', () => listCities());
  ipcMain.handle('cities:load', (_event, slug: string) => loadCityBundle(slug));

  ipcMain.handle('cities:saveAlmanac', (_event, slug: string, almanac: AlmanacData) => {
    const cityDir = path.join(getCitiesRoot(), slug);
    fs.mkdirSync(cityDir, { recursive: true });
    const almanacPath = path.join(cityDir, 'almanac.json');
    fs.writeFileSync(almanacPath, JSON.stringify(almanac, null, 2), 'utf-8');
    return true;
  });

  ipcMain.handle(
    'cities:saveDossier',
    (_event, slug: string, entityId: string, entityType: EntityKind, body: string) => {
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
      } satisfies DossierFile;
    }
  );

  ipcMain.handle('cities:createEmpty', (_event, name: string, stateOrRegion: string) => {
    const citiesRoot = getCitiesRoot();
    const baseSlug = slugify(stateOrRegion ? `${name}-${stateOrRegion}` : name);
    let slug = baseSlug;
    let counter = 2;
    while (fs.existsSync(path.join(citiesRoot, slug))) {
      slug = `${baseSlug}-${counter++}`;
    }

    const cityDir = path.join(citiesRoot, slug);
    fs.mkdirSync(path.join(cityDir, 'dossiers'), { recursive: true });

    const almanac: AlmanacData = {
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
    return { almanac, dossiers: {} } satisfies CityBundle;
  });

  ipcMain.handle('app:getUserDataPath', () => getCitiesRoot());
  ipcMain.handle('app:getCityFolder', (_event, slug: string) => path.join(getCitiesRoot(), slug));
  ipcMain.handle('app:openCityFolder', async (_event, slug: string) => {
    const dir = path.join(getCitiesRoot(), slug);
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return true;
  });

  ipcMain.handle('settings:load', () => loadSettings());
  ipcMain.handle('settings:save', (_event, settings: AppSettings) => {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
    return true;
  });

  ipcMain.handle('map:pickBackground', async (_event, slug: string) => {
    const res = await dialog.showOpenDialog({
      title: 'Select Local Map Background',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'svg', 'jpg', 'jpeg'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const src = res.filePaths[0];
    const ext = path.extname(src).toLowerCase() || '.png';
    const fileName = `map${ext}`;
    const dest = path.join(getCitiesRoot(), slug, fileName);
    fs.copyFileSync(src, dest);
    const dataUrl = imageFileToDataUrl(dest);
    return dataUrl ? { fileName, dataUrl } : null;
  });

  ipcMain.handle('map:copyBackgroundFromPath', (_event, slug: string, sourcePath: string) => {
    if (!sourcePath || !fs.existsSync(sourcePath)) return null;
    const ext = path.extname(sourcePath).toLowerCase();
    if (!['.png', '.svg', '.jpg', '.jpeg'].includes(ext)) return null;
    const fileName = `map${ext}`;
    const dest = path.join(getCitiesRoot(), slug, fileName);
    fs.copyFileSync(sourcePath, dest);
    const dataUrl = imageFileToDataUrl(dest);
    return dataUrl ? { fileName, dataUrl } : null;
  });

  ipcMain.handle('map:loadBackground', (_event, slug: string, fileName: string) => {
    if (!fileName) return null;
    return imageFileToDataUrl(path.join(getCitiesRoot(), slug, fileName));
  });

  ipcMain.handle('export:dossierMarkdown', async (_event, defaultFileName: string, content: string) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Dossier Markdown',
      defaultPath: defaultFileName,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, content, 'utf-8');
    return res.filePath;
  });

  ipcMain.handle(
    'export:cityBundle',
    async (
      _event,
      slug: string,
      almanac: AlmanacData,
      summaryMd: string,
      dossiers: Record<string, string>
    ) => {
      const res = await dialog.showOpenDialog({
        title: 'Choose Folder for City Briefing Bundle',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (res.canceled || res.filePaths.length === 0) return null;

      const exportDir = path.join(res.filePaths[0], `${slug}-briefing`);
      const dossiersDir = path.join(exportDir, 'dossiers');
      fs.mkdirSync(dossiersDir, { recursive: true });
      fs.writeFileSync(path.join(exportDir, 'almanac.json'), JSON.stringify(almanac, null, 2), 'utf-8');
      fs.writeFileSync(path.join(exportDir, 'SUMMARY.md'), summaryMd, 'utf-8');
      for (const [id, md] of Object.entries(dossiers)) {
        fs.writeFileSync(path.join(dossiersDir, `${id}.md`), md, 'utf-8');
      }
      return exportDir;
    }
  );

  ipcMain.handle('dossiers:delete', (_event, slug: string, entityId: string) => {
    const filePath = path.join(getCitiesRoot(), slug, 'dossiers', `${entityId}.md`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    return true;
  });

  ipcMain.handle('dossiers:archive', (_event, slug: string, entityId: string) => {
    const srcPath = path.join(getCitiesRoot(), slug, 'dossiers', `${entityId}.md`);
    if (fs.existsSync(srcPath)) {
      const archiveDir = path.join(getCitiesRoot(), slug, 'archive');
      fs.mkdirSync(archiveDir, { recursive: true });
      fs.renameSync(srcPath, path.join(archiveDir, `${entityId}.md`));
    }
    return true;
  });

  ipcMain.handle('city:backup', async (_event, slug: string) => {
    const res = await dialog.showOpenDialog({
      title: 'Choose Destination Folder for City Backup',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;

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

  ipcMain.handle('city:restore', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select City Folder to Restore / Import',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;

    const srcDir = res.filePaths[0];
    const almanacPath = path.join(srcDir, 'almanac.json');
    if (!fs.existsSync(almanacPath)) {
      await dialog.showMessageBox({
        type: 'error',
        title: 'Invalid City Folder',
        message: 'Selected folder does not contain an almanac.json file.',
      });
      return null;
    }

    let parsed: AlmanacData;
    try {
      parsed = JSON.parse(fs.readFileSync(almanacPath, 'utf-8')) as AlmanacData;
      if (!parsed.city?.name || !Array.isArray(parsed.wards)) {
        throw new Error('Missing required almanac fields');
      }
    } catch {
      await dialog.showMessageBox({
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
      const choice = await dialog.showMessageBox({
        type: 'question',
        buttons: ['Import as Copy', 'Overwrite Existing', 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        title: 'City Already Exists',
        message: `A city with slug "${targetSlug}" already exists in Soundings.`,
        detail: 'Choose whether to import as a separate copy or overwrite the existing folder.',
      });
      if (choice.response === 2) return null;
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

  ipcMain.handle('app:getSystemInfo', (): SystemInfoPayload => {
    let appVersion = app.getVersion();
    let buildNumber = 1;
    try {
      const pkgPath = path.join(app.getAppPath(), 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
          version?: string;
          buildNumber?: number;
        };
        if (pkg.version) appVersion = pkg.version;
        if (typeof pkg.buildNumber === 'number') buildNumber = pkg.buildNumber;
      }
    } catch {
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

function createWindow(): void {
  const win = new BrowserWindow({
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
  } else {
    win.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  ensureSampleCity();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
