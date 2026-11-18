// Alea Mundi — ponte sicuro tra la pagina e la finestra dell'app (riduci a icona, esci, schermo intero)
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("aleaApp", {
  minimize: () => ipcRenderer.send("alea-win", "min"),
  quit: () => ipcRenderer.send("alea-win", "quit"),
  fullscreen: () => ipcRenderer.send("alea-win", "fs"),
});
