const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const path = require("path");
const XLSX = require("xlsx");

const LOOKUP_BASE_URL = "https://itunes.apple.com/lookup";

function createWindow() {
  const window = new BrowserWindow({
    width: 980,
    height: 760,
    minWidth: 820,
    minHeight: 620,
    backgroundColor: "#f4ede1",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  window.loadFile(path.join(__dirname, "index.html"));
}

function normalizeBundleCell(value) {
  return String(value || "").trim();
}

function extractBundleRows(filePath) {
  const workbook = XLSX.readFile(filePath);
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error("Excel dosyasinda sayfa bulunamadi.");
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: false,
    defval: ""
  });

  if (!rows.length) {
    throw new Error("Excel dosyasi bos.");
  }

  const headerRow = rows[0].map((cell) => normalizeBundleCell(cell).toLowerCase());
  const preferredHeaders = ["bundleid", "bundle_id", "bundle id", "app id", "app bundle"];
  let bundleColumnIndex = headerRow.findIndex((cell) => preferredHeaders.includes(cell));

  if (bundleColumnIndex === -1) {
    bundleColumnIndex = 0;
  }

  const items = rows
    .slice(1)
    .map((row, index) => ({
      rowNumber: index + 2,
      bundleId: normalizeBundleCell(row[bundleColumnIndex])
    }))
    .filter((item) => item.bundleId);

  if (!items.length) {
    throw new Error("Excel dosyasinda okunabilir bundle ID bulunamadi.");
  }

  return {
    fileName: path.basename(filePath),
    filePath,
    totalRows: items.length,
    items
  };
}

async function findTrackId(bundleId) {
  const url = new URL(LOOKUP_BASE_URL);
  url.searchParams.set("bundleId", bundleId);

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent": "bundle-trackid-finder"
    }
  });

  if (!response.ok) {
    throw new Error(`Lookup failed with status ${response.status}`);
  }

  const payload = await response.json();
  const appResult = payload.results?.find((item) => item.bundleId === bundleId) ?? payload.results?.[0];

  if (!appResult?.trackId) {
    return null;
  }

  return {
    trackId: String(appResult.trackId),
    appName: appResult.trackName ?? "Unknown app",
    bundleId: appResult.bundleId ?? bundleId,
    sellerName: appResult.sellerName ?? "-",
    version: appResult.version ?? "-",
    trackViewUrl: appResult.trackViewUrl ?? "",
    status: "found"
  };
}

ipcMain.handle("pick-excel-file", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [{ name: "Excel Files", extensions: ["xlsx", "xls", "csv"] }]
  });

  if (result.canceled || !result.filePaths[0]) {
    return null;
  }

  return extractBundleRows(result.filePaths[0]);
});

ipcMain.handle("lookup-track-id", async (_, { bundleId }) => {
  const cleanBundleId = String(bundleId || "").trim();

  if (!cleanBundleId) {
    throw new Error("Bundle ID is required.");
  }

  return findTrackId(cleanBundleId);
});

ipcMain.handle("lookup-batch-track-id", async (_, { bundleIds }) => {
  const items = Array.isArray(bundleIds) ? bundleIds : [];
  const results = [];

  for (const item of items) {
    try {
      const found = await findTrackId(item.bundleId);

      if (found) {
        results.push({
          rowNumber: item.rowNumber,
          ...found
        });
      } else {
        results.push({
          rowNumber: item.rowNumber,
          bundleId: item.bundleId,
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
        bundleId: item.bundleId,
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

  return results;
});

ipcMain.handle("save-results-workbook", async (_, { rows }) => {
  const result = await dialog.showSaveDialog({
    defaultPath: "trackid-results.xlsx",
    filters: [{ name: "Excel Files", extensions: ["xlsx"] }]
  });

  if (result.canceled || !result.filePath) {
    return null;
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Results");
  XLSX.writeFile(workbook, result.filePath);

  return result.filePath;
});

ipcMain.handle("open-external", async (_, url) => {
  if (!url) {
    return false;
  }

  await shell.openExternal(url);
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
