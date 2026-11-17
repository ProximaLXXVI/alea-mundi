// Alea Mundi — ponte sicuro tra la pagina e la finestra dell'app (riduci a icona, esci, schermo intero)
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("geodadiApp", {
  minimize: () => ipcRenderer.send("geodadi-win", "min"),
  quit: () => ipcRenderer.send("geodadi-win", "quit"),
  fullscreen: () => ipcRenderer.send("geodadi-win", "fs"),
});
