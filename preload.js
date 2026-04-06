const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("trackFinder", {
  pickExcelFile: () => ipcRenderer.invoke("pick-excel-file"),
  selectExcelSheet: (payload) => ipcRenderer.invoke("select-excel-sheet", payload),
  getExcelPreview: (payload) => ipcRenderer.invoke("get-excel-preview", payload),
  parseFile: (payload) => ipcRenderer.invoke("parse-file", payload),
  lookupTrackId: (payload) => ipcRenderer.invoke("lookup-track-id", payload),
  lookupBundleId: (payload) => ipcRenderer.invoke("lookup-bundle-id", payload),
  lookupBatchTrackId: (payload) => ipcRenderer.invoke("lookup-batch-track-id", payload),
  lookupBatchBundleId: (payload) => ipcRenderer.invoke("lookup-batch-bundle-id", payload),
  exportToFile: (payload) => ipcRenderer.invoke("export-to-file", payload),
  copyToClipboard: (payload) => ipcRenderer.invoke("copy-to-clipboard", payload),
  downloadTemplate: (payload) => ipcRenderer.invoke("download-template", payload),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  copyText: (text) => ipcRenderer.invoke("copy-text", text)
});
