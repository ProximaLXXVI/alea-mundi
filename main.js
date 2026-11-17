// Alea Mundi — app da desktop (Electron): finestra a schermo intero, scheda video dedicata (NVIDIA)
const { app, BrowserWindow, Menu, ipcMain } = require("electron");
const path = require("path");

app.commandLine.appendSwitch("force_high_performance_gpu");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");

const SMOKE = process.argv.includes("--smoke"); // test rapido: apre, controlla errori e GPU, chiude

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    show: false,
    fullscreen: !SMOKE,
    backgroundColor: "#0b1d26",
    title: "Alea Mundi",
    icon: path.join(__dirname, "icon.ico"),
    webPreferences: { backgroundThrottling: false, spellcheck: false, preload: path.join(__dirname, "preload.js") },
  });
  // F11 = schermo intero sì/no · Ctrl+R = ricarica
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.control && input.key.toLowerCase() === "r") { win.reload(); e.preventDefault(); }
  });
  win.once("ready-to-show", () => win.show());
  // comandi dalla pagina: riduci a icona, esci, schermo intero
  ipcMain.on("geodadi-win", (e, cmd) => {
    if (cmd === "min") win.minimize();
    else if (cmd === "quit") app.quit();
    else if (cmd === "fs") win.setFullScreen(!win.isFullScreen());
  });
  win.loadFile(path.join(__dirname, "index.html"));
  if (SMOKE) {
    const errors = [];
    win.webContents.on("console-message", (ev) => { if (ev.level === "error") errors.push(ev.message); });
    win.webContents.on("did-finish-load", () => {
      setTimeout(async () => {
        const info = await app.getGPUInfo("complete").catch(() => ({}));
        const gpus = (info.auxAttributes && info.auxAttributes.glRenderer) || "?";
        const ok = await win.webContents.executeJavaScript("!!(window.GD && GD.game && GD.game.state && document.querySelector('#start')) + ' · app: ' + !!window.geodadiApp + ' · pulsante riduci: ' + !document.querySelector('#btnMin').classList.contains('hidden')").catch((e) => "errore " + e);
        const fs = require("fs");
        fs.writeFileSync(path.join(app.getPath("temp"), "geodadi-smoke.txt"), [
          "gioco caricato: " + ok,
          "gpu: " + gpus + " | canvas: " + app.getGPUFeatureStatus()["2d_canvas"] + " | compositing: " + app.getGPUFeatureStatus().gpu_compositing,
          "errori: " + (errors.length ? errors.join(" | ") : "nessuno"),
        ].join(" ;; "));
        app.quit();
      }, 5000);
    });
  }
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
