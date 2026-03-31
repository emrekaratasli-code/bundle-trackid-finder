const singleTabButton = document.getElementById("single-tab");
const batchTabButton = document.getElementById("batch-tab");
const singlePanel = document.getElementById("single-panel");
const batchPanel = document.getElementById("batch-panel");
const form = document.getElementById("lookup-form");
const pickFileButton = document.getElementById("pick-file-button");
const fileMeta = document.getElementById("file-meta");
const pasteArea = document.getElementById("bundle-paste");
const bundleInput = document.getElementById("bundle-id");
const submitButton = document.getElementById("submit-button");
const runBatchButton = document.getElementById("run-batch-button");
const exportButton = document.getElementById("export-button");
const batchSummary = document.getElementById("batch-summary");
const resultsBody = document.getElementById("results-body");
const status = document.getElementById("status");
const resultCard = document.getElementById("result-card");
const trackId = document.getElementById("track-id");
const appName = document.getElementById("app-name");
const bundleOutput = document.getElementById("bundle-output");
const sellerName = document.getElementById("seller-name");
const version = document.getElementById("version");
const copyButton = document.getElementById("copy-button");
const openStoreButton = document.getElementById("open-store-button");

let currentResult = null;
let importedFile = null;
let batchResults = [];

function setActiveTab(tab) {
  const isSingle = tab === "single";

  singleTabButton.classList.toggle("is-active", isSingle);
  batchTabButton.classList.toggle("is-active", !isSingle);
  singlePanel.classList.toggle("is-active", isSingle);
  batchPanel.classList.toggle("is-active", !isSingle);
}

function setStatus(message, tone = "neutral") {
  status.textContent = message;
  status.dataset.tone = tone;
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading;
  submitButton.textContent = isLoading ? "Araniyor..." : "Sorgula";
}

function getPastedItems() {
  return pasteArea.value
    .split(/\r?\n/)
    .map((value, index) => ({
      rowNumber: index + 1,
      bundleId: value.trim()
    }))
    .filter((item) => item.bundleId);
}

function getBatchInputItems() {
  const pastedItems = getPastedItems();

  if (pastedItems.length) {
    return pastedItems;
  }

  return importedFile?.items ?? [];
}

function updateBatchInputState() {
  const pastedItems = getPastedItems();
  const hasInput = pastedItems.length > 0 || Boolean(importedFile?.items?.length);

  runBatchButton.disabled = !hasInput;
  exportButton.disabled = !batchResults.length;

  if (pastedItems.length) {
    fileMeta.textContent = `${pastedItems.length} bundle ID yapistirildi.`;
    return;
  }

  if (importedFile?.items?.length) {
    fileMeta.textContent = `${importedFile.fileName} · ${importedFile.totalRows} bundle ID`;
    return;
  }

  fileMeta.textContent = "Henuz Excel secilmedi veya liste yapistirilmadi.";
}

function showResult(result) {
  currentResult = result;
  trackId.textContent = result.trackId;
  appName.textContent = result.appName;
  bundleOutput.textContent = result.bundleId;
  sellerName.textContent = result.sellerName;
  version.textContent = result.version;
  resultCard.classList.remove("hidden");
}

function hideResult() {
  currentResult = null;
  resultCard.classList.add("hidden");
}

function renderBatchResults(rows) {
  if (!rows.length) {
    resultsBody.innerHTML = '<tr><td colspan="5" class="empty-state">Toplu arama sekmesinden veri gir.</td></tr>';
    return;
  }

  resultsBody.innerHTML = rows
    .map((row) => {
      const statusLabel =
        row.status === "found" ? "Bulundu" :
        row.status === "not_found" ? "Bulunamadi" :
        "Hata";

      return `
        <tr>
          <td>${row.rowNumber ?? "-"}</td>
          <td>${row.bundleId || "-"}</td>
          <td>${row.trackId || "-"}</td>
          <td>${row.appName || "-"}</td>
          <td><span class="pill pill-${row.status}">${statusLabel}</span></td>
        </tr>
      `;
    })
    .join("");
}

singleTabButton.addEventListener("click", () => setActiveTab("single"));
batchTabButton.addEventListener("click", () => setActiveTab("batch"));

pickFileButton.addEventListener("click", async () => {
  try {
    const file = await window.trackFinder.pickExcelFile();

    if (!file) {
      return;
    }

    importedFile = file;
    batchResults = [];
    batchSummary.textContent = "Dosya hazir. Toplu arama baslatilabilir.";
    renderBatchResults([]);
    updateBatchInputState();
    setStatus("Excel dosyasi yuklendi.", "success");
    setActiveTab("batch");
  } catch (error) {
    setStatus(error.message || "Excel okunamadi.", "error");
  }
});

pasteArea.addEventListener("input", () => {
  batchResults = [];
  batchSummary.textContent = "Liste hazir. Toplu arama baslatilabilir.";
  renderBatchResults([]);
  updateBatchInputState();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideResult();
  setLoading(true);
  setStatus("Apple lookup servisine baglaniliyor...");

  try {
    const result = await window.trackFinder.lookupTrackId({
      bundleId: bundleInput.value
    });

    if (!result) {
      setStatus("Bu bundle ID icin track ID bulunamadi.", "error");
      return;
    }

    showResult(result);
    setStatus("Track ID bulundu.", "success");
  } catch (error) {
    setStatus(error.message || "Beklenmeyen bir hata olustu.", "error");
  } finally {
    setLoading(false);
  }
});

runBatchButton.addEventListener("click", async () => {
  const items = getBatchInputItems();

  if (!items.length) {
    return;
  }

  runBatchButton.disabled = true;
  setStatus("Toplu arama calisiyor. Satir sayisina gore biraz surebilir...");
  batchSummary.textContent = "Tarama devam ediyor...";

  try {
    batchResults = await window.trackFinder.lookupBatchTrackId({
      bundleIds: items
    });

    const foundCount = batchResults.filter((row) => row.status === "found").length;
    const missingCount = batchResults.filter((row) => row.status === "not_found").length;
    const errorCount = batchResults.filter((row) => row.status === "error").length;

    renderBatchResults(batchResults);
    batchSummary.textContent = `${batchResults.length} satir tarandi · ${foundCount} bulundu · ${missingCount} bulunamadi · ${errorCount} hata`;
    setStatus("Toplu arama tamamlandi.", "success");
  } catch (error) {
    setStatus(error.message || "Toplu arama sirasinda hata olustu.", "error");
    batchSummary.textContent = "Tarama tamamlanamadi.";
  } finally {
    updateBatchInputState();
  }
});

exportButton.addEventListener("click", async () => {
  if (!batchResults.length) {
    return;
  }

  const rows = batchResults.map((row) => ({
    rowNumber: row.rowNumber ?? "",
    bundleId: row.bundleId ?? "",
    trackId: row.trackId ?? "",
    appName: row.appName ?? "",
    sellerName: row.sellerName ?? "",
    version: row.version ?? "",
    status: row.status ?? "",
    trackViewUrl: row.trackViewUrl ?? "",
    error: row.error ?? ""
  }));

  const savedPath = await window.trackFinder.saveResultsWorkbook({ rows });

  if (savedPath) {
    setStatus(`Excel dosyasi kaydedildi: ${savedPath}`, "success");
  }
});

copyButton.addEventListener("click", () => {
  if (!currentResult?.trackId) {
    return;
  }

  window.trackFinder.copyText(currentResult.trackId);
  setStatus("Track ID panoya kopyalandi.", "success");
});

openStoreButton.addEventListener("click", async () => {
  if (!currentResult?.trackViewUrl) {
    return;
  }

  await window.trackFinder.openExternal(currentResult.trackViewUrl);
});

setActiveTab("single");
updateBatchInputState();
