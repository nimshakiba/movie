/**
 * Preload script
 * Exposes safe APIs to renderer via contextBridge
 */

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // Movies
  listMovies: (params) => ipcRenderer.invoke("movies:list", params),
  addMovie: (movie) => ipcRenderer.invoke("movies:add", movie),
  editMovie: (movie) => ipcRenderer.invoke("movies:edit", movie),
  deleteMovie: (id) => ipcRenderer.invoke("movies:delete", id),
  // Series
  listSeries: (params) => ipcRenderer.invoke("series:list", params),
  addSeries: (series) => ipcRenderer.invoke("series:add", series),
  addSeason: (season) => ipcRenderer.invoke("seasons:add", season),
  addEpisode: (episode) => ipcRenderer.invoke("episodes:add", episode),
  deleteSeries: (id) => ipcRenderer.invoke("series:delete", id),
  // open
  openFolder: (folderPath) => ipcRenderer.invoke("open:folder", folderPath),
  openFile: (filePath) => ipcRenderer.invoke("open:file", filePath),
  // meta
  getCountries: () => ipcRenderer.invoke("meta:countries"),
  getGenres: () => ipcRenderer.invoke("meta:genres"),
});