/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Electron Main Process Entry Point
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    frame: true, // Enable native OS titlebar and controls for standard dragging, closing, and window layout
    transparent: false,
    title: "مدیا سنتر",
    icon: path.join(__dirname, 'public', 'favicon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, // Secure default
      contextIsolation: true // Secure default
    }
  });

  // Load the Vite local server in development or compiled client build in production
  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    // Open DevTools if requested
    // mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC listeners for Custom Window Frame Controls
ipcMain.handle('window-control-minimize', () => {
  if (mainWindow) {
    mainWindow.minimize();
    return true;
  }
  return false;
});

ipcMain.handle('window-control-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return true;
  }
  return false;
});

ipcMain.handle('window-control-close', () => {
  if (mainWindow) {
    mainWindow.close();
    return true;
  }
  return false;
});

// Physics file explorers shell integrations
ipcMain.handle('shell-open-filepath', async (event, filepath) => {
  try {
    if (!filepath) return { success: false, error: 'مسیر فایل تعریف نشده است.' };
    const normalizedPath = path.normalize(filepath);
    shell.showItemInFolder(normalizedPath);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Play back the video file with user's system default player (VLC, KMPlayer, PotPlayer, etc.)
ipcMain.handle('shell-open-file-default', async (event, filepath) => {
  try {
    if (!filepath) return { success: false, error: 'مسیر فایل تعریف نشده است.' };
    const normalizedPath = path.normalize(filepath);
    shell.openPath(normalizedPath);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Simulated SQLite data persistent backups location explorer
ipcMain.handle('shell-open-directory', async (event, dirpath) => {
  try {
    if (!dirpath) return { success: false, error: 'مسیر پوشه نامشخص است.' };
    shell.openPath(path.normalize(dirpath));
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Dialog picker for files (like movie/season video files)
ipcMain.handle('dialog-select-file', async (event, filters) => {
  try {
    const { dialog } = require('electron');
    if (!mainWindow) return null;
    
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'انتخاب فایل رسانه',
      properties: ['openFile'],
      filters: filters || [
        { name: 'Video Files', extensions: ['mp4', 'mkv', 'avi', 'mov', 'flv'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  } catch (error) {
    console.error('Error in dialog-select-file:', error);
    return null;
  }
});

// Dialog picker for images (like posters)
ipcMain.handle('dialog-select-poster', async (event) => {
  try {
    const { dialog } = require('electron');
    if (!mainWindow) return null;
    
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'انتخاب تصویر پوستر فیلم یا سریال',
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }
      ]
    });
    
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  } catch (error) {
    console.error('Error in dialog-select-poster:', error);
    return null;
  }
});

// Dialog picker for folders
ipcMain.handle('dialog-select-directory', async (event) => {
  try {
    const { dialog } = require('electron');
    if (!mainWindow) return null;
    
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'انتخاب پوشه',
      properties: ['openDirectory']
    });
    
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  } catch (error) {
    console.error('Error in dialog-select-directory:', error);
    return null;
  }
});
