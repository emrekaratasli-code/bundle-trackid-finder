const { app, BrowserWindow, ipcMain, shell, dialog, clipboard } = require("electron");
const path = require("path");
const fs = require("fs");
const XLSX = require("xlsx");

const LOOKUP_BASE_URL = "https://itunes.apple.com/lookup";

const lookupCache = new Map();
const CACHE_TTL = 30 * 60 * 1000;

function createWindow() {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#f8fafc",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  window.loadFile(path.join(__dirname, "index.html"));
}

function normalizeCell(value) {
  return String(value || "").trim();
}

function isValidBundleId(value) {
  return /^[a-zA-Z][a-zA-Z0-9-]*(\.[a-zA-Z][a-zA-Z0-9-]*)+$/.test(value);
}

function isValidTrackId(value) {
  return /^\d+$/.test(value) && value.length >= 6 && value.length <= 15;
}

function getCacheKey(type, value) {
  return `${type}:${value}`;
}

function getCachedResult(type, value) {
  const key = getCacheKey(type, value);
  const cached = lookupCache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }
  return null;
}

function setCachedResult(type, value, data) {
  const key = getCacheKey(type, value);
  lookupCache.set(key, { data, timestamp: Date.now() });
}

function parseCSV(filePath) {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split(/\r?\n/).filter(line => line.trim());
  
  if (lines.length === 0) {
    throw new Error("CSV dosyasi bos.");
  }

  const items = [];
  for (let i = 0; i < lines.length; i++) {
    const value = lines[i].trim();
    if (value) {
      items.push({
        rowNumber: i + 1,
        value: value,
        bundleId: value,
        sourceType: "csv"
      });
    }
  }

  return {
    fileName: path.basename(filePath),
    filePath,
    totalRows: items.length,
    items
  };
}

function getExcelSheets(filePath) {
  const workbook = XLSX.readFile(filePath, { bookSheets: true });
  return workbook.SheetNames;
}

function extractRowsFromSheet(filePath, sheetName) {
  const workbook = XLSX.readFile(filePath);
  const worksheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: false,
    defval: ""
  });

  if (!rows.length) {
    return { headers: [], rows: [] };
  }

  return {
    headers: rows[0].map(h => normalizeCell(h)),
    rows: rows.slice(1)
  };
}

function detectInputColumn(headers, direction) {
  const bundlePatterns = ["bundleid", "bundle_id", "bundle id", "app bundle", "appbundle", "app id", "appid", "bundle"];
  const trackPatterns = ["trackid", "track_id", "track id", "track", "apple id", "appleid", "id"];
  
  const patterns = direction === "bundle-to-track" ? bundlePatterns : trackPatterns;
  
  for (let i = 0; i < headers.length; i++) {
    const header = headers[i].toLowerCase();
    if (patterns.some(p => header.includes(p))) {
      return i;
    }
  }
  return 0;
}

function extractBundleRows(filePath, sheetName = null, columnIndex = null) {
  const workbook = XLSX.readFile(filePath);
  const targetSheet = sheetName || workbook.SheetNames[0];
  
  if (!targetSheet) {
    throw new Error("Excel dosyasinda sayfa bulunamadi.");
  }

  const worksheet = workbook.Sheets[targetSheet];
  const rows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: false,
    defval: ""
  });

  if (!rows.length) {
    throw new Error("Excel dosyasi bos.");
  }

  const headerRow = rows[0].map((cell) => normalizeCell(cell));
  const headers = headerRow.map(h => h.toLowerCase());
  const preferredHeaders = ["bundleid", "bundle_id", "bundle id", "app id", "app bundle", "id", "bundle", "appbundle"];
  
  let bundleColumnIndex = columnIndex;
  if (bundleColumnIndex === null || bundleColumnIndex === undefined) {
    bundleColumnIndex = headers.findIndex((cell) => preferredHeaders.includes(cell));
  }
  if (bundleColumnIndex === -1) {
    bundleColumnIndex = 0;
  }

  const items = rows
    .slice(1)
    .map((row, index) => ({
      rowNumber: index + 2,
      value: normalizeCell(row[bundleColumnIndex]),
      bundleId: normalizeCell(row[bundleColumnIndex]),
      sourceType: "excel",
      sourceFile: path.basename(filePath),
      sourceSheet: targetSheet
    }))
    .filter((item) => item.value);

  if (!items.length) {
    throw new Error("Excel dosyasinda okunabilir veri bulunamadi.");
  }

  return {
    fileName: path.basename(filePath),
    filePath,
    sheetName: targetSheet,
    totalRows: items.length,
    items,
    headers: headerRow,
    detectedColumn: bundleColumnIndex
  };
}

async function findTrackId(bundleId) {
  const cached = getCachedResult("bundle", bundleId);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const url = new URL(LOOKUP_BASE_URL);
  url.searchParams.set("bundleId", bundleId);

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent": "bundle-trackid-finder"
    }
  });

  if (!response.ok) {
    throw new Error(`API Hatası: ${response.status}`);
  }

  const payload = await response.json();
  
  if (payload.resultCount === 0) {
    return null;
  }

  const appResult = payload.results?.find((item) => item.bundleId === bundleId) ?? payload.results?.[0];

  if (!appResult?.trackId) {
    return null;
  }

  const result = {
    trackId: String(appResult.trackId),
    appName: appResult.trackName ?? "Bilinmeyen Uygulama",
    bundleId: appResult.bundleId ?? bundleId,
    sellerName: appResult.sellerName ?? "-",
    version: appResult.version ?? "-",
    trackViewUrl: appResult.trackViewUrl ?? "",
    status: "found"
  };

  setCachedResult("bundle", bundleId, result);
  setCachedResult("track", result.trackId, result);
  
  return result;
}

async function findBundleId(trackId) {
  const cached = getCachedResult("track", trackId);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const url = new URL(LOOKUP_BASE_URL);
  url.searchParams.set("id", trackId);

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent": "bundle-trackid-finder"
    }
  });

  if (!response.ok) {
    throw new Error(`API Hatası: ${response.status}`);
  }

  const payload = await response.json();
  
  if (payload.resultCount === 0) {
    return null;
  }

  const appResult = payload.results?.[0];

  if (!appResult?.bundleId) {
    return null;
  }

  const result = {
    bundleId: appResult.bundleId,
    trackId: String(appResult.trackId ?? trackId),
    appName: appResult.trackName ?? "Bilinmeyen Uygulama",
    sellerName: appResult.sellerName ?? "-",
    version: appResult.version ?? "-",
    trackViewUrl: appResult.trackViewUrl ?? "",
    status: "found"
  };

  setCachedResult("bundle", result.bundleId, result);
  setCachedResult("track", trackId, result);
  
  return result;
}

function convertToCSV(data) {
  if (!data.length) return "";
  const headers = Object.keys(data[0]);
  const rows = data.map(row => 
    headers.map(header => {
      const value = row[header] || "";
      if (value.toString().includes(",") || value.toString().includes('"') || value.toString().includes("\n")) {
        return `"${value.toString().replace(/"/g, '""')}"`;
      }
      return value;
    }).join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

function convertToTSV(data) {
  if (!data.length) return "";
  const headers = Object.keys(data[0]);
  const rows = data.map(row => 
    headers.map(header => (row[header] || "").toString().replace(/\t/g, " ")).join("\t")
  );
  return [headers.join("\t"), ...rows].join("\n");
}

function convertToJSON(data) {
  return JSON.stringify(data, null, 2);
}

function prepareExportRows(results, direction) {
  return results.map(r => ({
    'Uygulama İsmi': r.appName || '',
    'Bundle ID': r.bundleId || '',
    'Track ID': r.trackId || '',
    'Durum': r.status === 'found' ? 'Bulundu' : 
             r.status === 'error' ? 'İşleme Hatası' :
             r.status === 'invalid_format' ? 'Geçersiz Format' :
             r.status === 'empty_value' ? 'Boş Değer' : 'Bulunamadı',
    'Hata Mesajı': r.error || '',
    'Kaynak Satır': r.rowNumber || ''
  }));
}

function prepareSummaryData(results, direction, sourceType, duration) {
  const found = results.filter(r => r.status === 'found').length;
  const notFound = results.filter(r => r.status === 'not_found').length;
  const errors = results.filter(r => r.status === 'error').length;
  const invalidFormat = results.filter(r => r.status === 'invalid_format').length;
  const emptyValue = results.filter(r => r.status === 'empty_value').length;
  
  return {
    'Metrik': [
      'Toplam Kayıt',
      'Bulunan',
      'Bulunamayan',
      'İşleme Hatası',
      'Geçersiz Format',
      'Boş Değer',
      'Arama Yönü',
      'Kaynak Türü',
      'İşlem Tarihi',
      'İşlem Süresi'
    ],
    'Değer': [
      results.length,
      found,
      notFound,
      errors,
      invalidFormat,
      emptyValue,
      direction === 'bundle-to-track' ? 'Bundle ID → Track ID' : 'Track ID → Bundle ID',
      sourceType,
      new Date().toLocaleString('tr-TR'),
      `${duration}ms`
    ]
  };
}

function exportToXlsxMultiSheet(results, direction, sourceType, duration, filePath) {
  const exportRows = prepareExportRows(results, direction);
  const summaryRows = prepareSummaryData(results, direction, sourceType, duration);
  const notFoundRows = prepareExportRows(results.filter(r => r.status === 'not_found'), direction);
  const errorRows = prepareExportRows(results.filter(r => r.status === 'error'), direction);
  
  const workbook = XLSX.utils.book_new();
  
  const resultsSheet = XLSX.utils.json_to_sheet(exportRows);
  XLSX.utils.book_append_sheet(workbook, resultsSheet, "Sonuçlar");
  
  if (notFoundRows.length > 0) {
    const notFoundSheet = XLSX.utils.json_to_sheet(notFoundRows);
    XLSX.utils.book_append_sheet(workbook, notFoundSheet, "Bulunamayanlar");
  }
  
  if (errorRows.length > 0) {
    const errorSheet = XLSX.utils.json_to_sheet(errorRows);
    XLSX.utils.book_append_sheet(workbook, errorSheet, "Hatalılar");
  }
  
  const summarySheet = XLSX.utils.json_to_sheet([
    { 'Metrik': 'Toplam Kayıt', 'Değer': results.length },
    { 'Metrik': 'Bulunan', 'Değer': results.filter(r => r.status === 'found').length },
    { 'Metrik': 'Bulunamayan', 'Değer': notFoundRows.length },
    { 'Metrik': 'İşleme Hatası', 'Değer': errorRows.length },
    { 'Metrik': 'Arama Yönü', 'Değer': direction === 'bundle-to-track' ? 'Bundle ID → Track ID' : 'Track ID → Bundle ID' },
    { 'Metrik': 'Kaynak Türü', 'Değer': sourceType },
    { 'Metrik': 'İşlem Tarihi', 'Değer': new Date().toLocaleString('tr-TR') }
  ]);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Özet");
  
  XLSX.writeFile(workbook, filePath);
  return filePath;
}

function createTemplateXlsx() {
  const data = [
    { 'Girdi': 'com.example.app' },
    { 'Girdi': 'com.apple.mobilesafari' },
    { 'Girdi': '1234567890' }
  ];
  
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Şablon");
  
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

function createTemplateCsv() {
  return "Girdi\ncom.example.app\ncom.apple.mobilesafari\n1234567890";
}

ipcMain.handle("pick-excel-file", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [{ name: "Data Files", extensions: ["xlsx", "xls", "csv"] }]
  });

  if (result.canceled || !result.filePaths[0]) {
    return null;
  }

  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".csv") {
    return parseCSV(filePath);
  }

  const sheets = getExcelSheets(filePath);
  
  if (sheets.length > 1) {
    return {
      multiSheet: true,
      sheets: sheets,
      fileName: path.basename(filePath),
      filePath: filePath
    };
  }

  return extractBundleRows(filePath);
});

ipcMain.handle("select-excel-sheet", async (_, { filePath, sheetName, columnIndex }) => {
  try {
    return extractBundleRows(filePath, sheetName, columnIndex);
  } catch (error) {
    throw new Error("Sayfa okunamiyor: " + error.message);
  }
});

ipcMain.handle("get-excel-preview", async (_, { filePath, sheetName }) => {
  try {
    const data = extractRowsFromSheet(filePath, sheetName);
    return {
      headers: data.headers,
      rows: data.rows.slice(0, 5),
      direction: "bundle-to-track"
    };
  } catch (error) {
    throw new Error("Önizleme alinamiyor: " + error.message);
  }
});

ipcMain.handle("parse-file", async (_, { path: filePath, type, sheetName, columnIndex }) => {
  try {
    if (type === "csv") {
      return parseCSV(filePath);
    }
    return extractBundleRows(filePath, sheetName, columnIndex);
  } catch (error) {
    throw new Error("Dosya okunamiyor: " + error.message);
  }
});

ipcMain.handle("lookup-track-id", async (_, { bundleId }) => {
  const cleanBundleId = String(bundleId || "").trim();

  if (!cleanBundleId) {
    throw new Error("Bundle ID gerekli.");
  }

  if (!isValidBundleId(cleanBundleId)) {
    return {
      bundleId: cleanBundleId,
      trackId: "",
      appName: "",
      sellerName: "",
      version: "",
      trackViewUrl: "",
      status: "invalid_format",
      error: "Geçersiz Bundle ID formatı"
    };
  }

  return findTrackId(cleanBundleId);
});

ipcMain.handle("lookup-bundle-id", async (_, { trackId }) => {
  const cleanTrackId = String(trackId || "").trim();

  if (!cleanTrackId) {
    throw new Error("Track ID gerekli.");
  }

  if (!isValidTrackId(cleanTrackId)) {
    return {
      bundleId: "",
      trackId: cleanTrackId,
      appName: "",
      sellerName: "",
      version: "",
      trackViewUrl: "",
      status: "invalid_format",
      error: "Geçersiz Track ID formatı"
    };
  }

  return findBundleId(cleanTrackId);
});

ipcMain.handle("lookup-batch-track-id", async (_, { bundleIds, direction }) => {
  const items = Array.isArray(bundleIds) ? bundleIds : [];
  const results = [];
  const startTime = Date.now();

  for (const item of items) {
    const value = item.bundleId || item.value || "";
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      results.push({
        rowNumber: item.rowNumber,
        bundleId: "",
        trackId: "",
        appName: "",
        sellerName: "",
        version: "",
        trackViewUrl: "",
        status: "empty_value",
        error: "Boş değer"
      });
      continue;
    }

    if (!isValidBundleId(trimmedValue)) {
      results.push({
        rowNumber: item.rowNumber,
        bundleId: trimmedValue,
        trackId: "",
        appName: "",
        sellerName: "",
        version: "",
        trackViewUrl: "",
        status: "invalid_format",
        error: "Geçersiz Bundle ID formatı"
      });
      continue;
    }

    try {
      const found = await findTrackId(trimmedValue);

      if (found) {
        results.push({
          rowNumber: item.rowNumber,
          ...found
        });
      } else {
        results.push({
          rowNumber: item.rowNumber,
          bundleId: trimmedValue,
          trackId: "",
          appName: "",
          sellerName: "",
          version: "",
          trackViewUrl: "",
          status: "not_found"
        });
      }
    } catch (error) {
      results.push({
        rowNumber: item.rowNumber,
        bundleId: trimmedValue,
        trackId: "",
        appName: "",
        sellerName: "",
        version: "",
        trackViewUrl: "",
        status: "error",
        error: error.message
      });
    }
  }

  return {
    results,
    duration: Date.now() - startTime
  };
});

ipcMain.handle("lookup-batch-bundle-id", async (_, { trackIds, direction }) => {
  const items = Array.isArray(trackIds) ? trackIds : [];
  const results = [];
  const startTime = Date.now();

  for (const item of items) {
    const value = item.value || item.trackId || "";
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      results.push({
        rowNumber: item.rowNumber,
        bundleId: "",
        trackId: "",
        appName: "",
        sellerName: "",
        version: "",
        trackViewUrl: "",
        status: "empty_value",
        error: "Boş değer"
      });
      continue;
    }

    if (!isValidTrackId(trimmedValue)) {
      results.push({
        rowNumber: item.rowNumber,
        bundleId: "",
        trackId: trimmedValue,
        appName: "",
        sellerName: "",
        version: "",
        trackViewUrl: "",
        status: "invalid_format",
        error: "Geçersiz Track ID formatı"
      });
      continue;
    }

    try {
      const found = await findBundleId(trimmedValue);

      if (found) {
        results.push({
          rowNumber: item.rowNumber,
          ...found
        });
      } else {
        results.push({
          rowNumber: item.rowNumber,
          bundleId: "",
          trackId: trimmedValue,
          appName: "",
          sellerName: "",
          version: "",
          trackViewUrl: "",
          status: "not_found"
        });
      }
    } catch (error) {
      results.push({
        rowNumber: item.rowNumber,
        bundleId: "",
        trackId: trimmedValue,
        appName: "",
        sellerName: "",
        version: "",
        trackViewUrl: "",
        status: "error",
        error: error.message
      });
    }
  }

  return {
    results,
    duration: Date.now() - startTime
  };
});

ipcMain.handle("export-to-file", async (_, { format, data, direction, sourceType, duration }) => {
  const filters = {
    xlsx: [{ name: "Excel Files", extensions: ["xlsx"] }],
    csv: [{ name: "CSV Files", extensions: ["csv"] }],
    tsv: [{ name: "TSV Files", extensions: ["tsv"] }],
    json: [{ name: "JSON Files", extensions: ["json"] }]
  };

  const extensions = {
    xlsx: "xlsx",
    csv: "csv",
    tsv: "tsv",
    json: "json"
  };

  const result = await dialog.showSaveDialog({
    defaultPath: `results.${extensions[format] || "xlsx"}`,
    filters: filters[format] || filters.xlsx
  });

  if (result.canceled || !result.filePath) {
    return null;
  }

  try {
    if (format === "xlsx") {
      exportToXlsxMultiSheet(data, direction, sourceType, duration, result.filePath);
    } else if (format === "csv") {
      fs.writeFileSync(result.filePath, convertToCSV(data), "utf-8");
    } else if (format === "tsv") {
      fs.writeFileSync(result.filePath, convertToTSV(data), "utf-8");
    } else if (format === "json") {
      fs.writeFileSync(result.filePath, convertToJSON(data), "utf-8");
    }

    return result.filePath;
  } catch (error) {
    throw new Error("Dışa aktarma başarısız: " + error.message);
  }
});

ipcMain.handle("copy-to-clipboard", async (_, { data }) => {
  if (!data || !data.length) {
    throw new Error("Kopyalanacak veri yok");
  }
  
  const text = convertToTSV(data);
  clipboard.writeText(text);
  return true;
});

ipcMain.handle("download-template", async (_, { type }) => {
  const result = await dialog.showSaveDialog({
    defaultPath: type === "xlsx" ? "sablon.xlsx" : "sablon.csv",
    filters: [
      type === "xlsx" 
        ? { name: "Excel Files", extensions: ["xlsx"] }
        : { name: "CSV Files", extensions: ["csv"] }
    ]
  });

  if (result.canceled || !result.filePath) {
    return null;
  }

  try {
    if (type === "xlsx") {
      const buffer = createTemplateXlsx();
      fs.writeFileSync(result.filePath, buffer);
    } else {
      fs.writeFileSync(result.filePath, createTemplateCsv(), "utf-8");
    }
    return result.filePath;
  } catch (error) {
    throw new Error("Şablon oluşturulamadı: " + error.message);
  }
});

ipcMain.handle("open-external", async (_, url) => {
  if (!url) {
    return false;
  }

  await shell.openExternal(url);
  return true;
});

ipcMain.handle("copy-text", async (_, text) => {
  if (!text) {
    return false;
  }

  clipboard.writeText(text);
  return true;
});

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
