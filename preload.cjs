/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Electron Safe Preload Script
const { contextBridge, ipcRenderer } = require('electron');

// Expose secure API handles to the window object in React
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls bridge
  minimizeWindow: () => ipcRenderer.invoke('window-control-minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window-control-maximize'),
  closeWindow: () => ipcRenderer.invoke('window-control-close'),

  // Native files system interactions
  openFileInExplorer: (filepath) => ipcRenderer.invoke('shell-open-filepath', filepath),
  playVideoFile: (filepath) => ipcRenderer.invoke('shell-open-file-default', filepath),
  openFolderDirectory: (dirpath) => ipcRenderer.invoke('shell-open-directory', dirpath),
  selectFile: (filters) => ipcRenderer.invoke('dialog-select-file', filters),
  selectPoster: () => ipcRenderer.invoke('dialog-select-poster'),
  selectDirectory: () => ipcRenderer.invoke('dialog-select-directory')
});
