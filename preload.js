const { contextBridge, ipcRenderer, clipboard } = require("electron");

contextBridge.exposeInMainWorld("trackFinder", {
  pickExcelFile: () => ipcRenderer.invoke("pick-excel-file"),
  lookupTrackId: (payload) => ipcRenderer.invoke("lookup-track-id", payload),
  lookupBatchTrackId: (payload) => ipcRenderer.invoke("lookup-batch-track-id", payload),
  saveResultsWorkbook: (payload) => ipcRenderer.invoke("save-results-workbook", payload),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  copyText: (value) => clipboard.writeText(value)
});
