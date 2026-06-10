const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

let mainWindow;
let serverProcess;
let pythonProcess;
let pythonPort = 8765;
let serverPort = 3001;

function startServer() {
  const serverPath = path.join(__dirname, 'server.js');
  serverProcess = spawn('node', [serverPath], {
    env: { ...process.env, PORT: String(serverPort) },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  serverProcess.stdout.on('data', d => console.log(`[server] ${d}`));
  serverProcess.stderr.on('data', d => console.error(`[server] ${d}`));
  serverProcess.on('exit', () => console.log('Server exited'));
}

function startPython() {
  const pyDir = path.join(__dirname, 'python-backend');
  const pyPath = path.join(pyDir, 'server.py');

  const isPackaged = app.isPackaged;
  let pythonCmd;

  if (isPackaged) {
    const resourcePath = process.resourcesPath;
    pythonCmd = path.join(resourcePath, 'python-backend', 'python', 'python.exe');
  } else {
    pythonCmd = 'python';
  }

  pythonProcess = spawn(pythonCmd, [pyPath], {
    cwd: pyDir,
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  pythonProcess.stdout.on('data', d => console.log(`[python] ${d}`));
  pythonProcess.stderr.on('data', d => console.error(`[python] ${d}`));
  pythonProcess.on('exit', () => console.log('Python exited'));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 380,
    minHeight: 600,
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    icon: path.join(__dirname, 'renderer', 'icon.png')
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  startServer();
  startPython();
  setTimeout(createWindow, 1500);
});

app.on('window-all-closed', () => {
  if (serverProcess) serverProcess.kill();
  if (pythonProcess) pythonProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('minimize', () => mainWindow?.minimize());
ipcMain.handle('maximize', () => {
  mainWindow?.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
});
ipcMain.handle('close', () => mainWindow?.close());
ipcMain.handle('isMaximized', () => mainWindow?.isMaximized());

ipcMain.handle('get-ports', () => ({ serverPort, pythonPort }));

ipcMain.handle('select-audio', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'm4a', 'ogg'] }],
    properties: ['openFile']
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('save-file', async (e, { defaultName, buffer }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName,
    filters: [{ name: 'All Files', extensions: ['*'] }]
  });
  if (result.canceled) return null;
  fs.writeFileSync(result.filePath, Buffer.from(buffer));
  return result.filePath;
});
