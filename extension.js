console.log("EXTENSION LOADED");

const vscode = require("vscode");
const http = require("http");
const path = require("path");

const COMMON_PORTS = [
  5173, 4173, 3000, 3001, 3002, 3003, 4200, 5000, 5500, 8000, 8080, 8787, 9000,
  1234,
];

let floatingWindow = null;
let reconnectTimer = null;

async function checkPort(port) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        host: "localhost",
        port,
        timeout: 800,
      },
      (res) => {
        res.resume();
        resolve(true);
      },
    );

    req.on("error", () => resolve(false));

    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function detectDevServer() {
  for (const port of COMMON_PORTS) {
    const running = await checkPort(port);

    if (running) {
      return `http://localhost:${port}`;
    }
  }

  return null;
}

function getSavedState(context) {
  return {
    x: context.globalState.get("pip.x"),
    y: context.globalState.get("pip.y"),
    width: context.globalState.get("pip.width", 500),
    height: context.globalState.get("pip.height", 360),
    url: context.globalState.get("pip.url", ""),
    zoom: context.globalState.get("pip.zoom", 1),
  };
}

async function saveWindowState(context) {
  if (!floatingWindow || floatingWindow.isDestroyed()) {
    return;
  }

  const bounds = floatingWindow.getBounds();

  await context.globalState.update("pip.x", bounds.x);

  await context.globalState.update("pip.y", bounds.y);

  await context.globalState.update("pip.width", bounds.width);

  await context.globalState.update("pip.height", bounds.height);
}

async function createFloatingWindow(context, initialUrl) {
  const electron = require("electron");

  const { BrowserWindow, ipcMain, shell } = electron;

  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.focus();

    if (initialUrl) {
      floatingWindow.webContents.send("load-url", initialUrl);
    }

    return;
  }

  const state = getSavedState(context);

  floatingWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,

    minWidth: 350,
    minHeight: 220,

    frame: false,
    resizable: true,

    alwaysOnTop: true,

    backgroundColor: "#1e1e1e",

    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
  });

  floatingWindow.loadFile(path.join(__dirname, "floating.html"));

  floatingWindow.webContents.once("did-finish-load", () => {
    floatingWindow.webContents.send("restore-state", {
      url: initialUrl || state.url,

      zoom: state.zoom || 1,
    });
  });

  const saveUrlHandler = async (event, url) => {
    await context.globalState.update("pip.url", url);
  };

  const saveZoomHandler = async (event, zoom) => {
    await context.globalState.update("pip.zoom", zoom);
  };

  const openBrowserHandler = (event, url) => {
    shell.openExternal(url);
  };

  const opacityHandler = (event, value) => {
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.setOpacity(value);
    }
  };

  const clickThroughHandler = (event, enabled) => {
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.setIgnoreMouseEvents(enabled, {
        forward: true,
      });
    }
  };

  ipcMain.on("pip-save-url", saveUrlHandler);

  ipcMain.on("pip-save-zoom", saveZoomHandler);

  ipcMain.on("pip-open-browser", openBrowserHandler);

  ipcMain.on("pip-set-opacity", opacityHandler);

  ipcMain.on("pip-set-click-through", clickThroughHandler);

  floatingWindow.on("move", () => saveWindowState(context));

  floatingWindow.on("resize", () => saveWindowState(context));

  floatingWindow.on("closed", () => {
    ipcMain.removeListener("pip-save-url", saveUrlHandler);

    ipcMain.removeListener("pip-save-zoom", saveZoomHandler);

    ipcMain.removeListener("pip-open-browser", openBrowserHandler);

    ipcMain.removeListener("pip-set-opacity", opacityHandler);

    ipcMain.removeListener("pip-set-click-through", clickThroughHandler);

    floatingWindow = null;
  });
}

function startReconnectWatcher(context) {
  if (reconnectTimer) {
    clearInterval(reconnectTimer);
  }

  reconnectTimer = setInterval(async () => {
    if (!floatingWindow || floatingWindow.isDestroyed()) {
      return;
    }

    const url = await detectDevServer();

    if (!url) {
      return;
    }

    floatingWindow.webContents.send("server-found", url);
  }, 5000);
}

function activate(context) {
  const command = vscode.commands.registerCommand(
    "livePreviewPip.open",
    async () => {
      try {
        vscode.window.setStatusBarMessage(
          "Live Preview PiP: scanning ports...",
          2500,
        );

        const url = await detectDevServer();

        if (!url) {
          vscode.window.showInformationMessage(
            "No running dev server detected. Window will open in manual mode.",
          );
        }

        await createFloatingWindow(context, url);

        startReconnectWatcher(context);
      } catch (error) {
        vscode.window.showErrorMessage(`Live Preview PiP: ${error.message}`);
      }
    },
  );

  context.subscriptions.push(command);
}

function deactivate() {
  if (reconnectTimer) {
    clearInterval(reconnectTimer);
  }

  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.close();
  }
}

module.exports = {
  activate,
  deactivate,
};
