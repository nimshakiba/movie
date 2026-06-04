/**
 * Electron main process
 * - Creates window
 * - Initializes SQLite DB (using better-sqlite3)
 * - Exposes IPC handlers for renderer requests
 */

const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

// Path for DB (in userData)
const dbPath = path.join(app.getPath("userData"), "media_center.db");
let db;

// Ensure DB exists and initialize tables
function initDB() {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  db = new Database(dbPath);

  // movies table
  db.prepare(
    `CREATE TABLE IF NOT EXISTS movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      country TEXT,
      language TEXT,
      genres TEXT,
      filePath TEXT,
      folderPath TEXT,
      description TEXT,
      added_at INTEGER
    )`
  ).run();

  // series table
  db.prepare(
    `CREATE TABLE IF NOT EXISTS series (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      country TEXT,
      language TEXT,
      genres TEXT,
      folderPath TEXT,
      description TEXT,
      added_at INTEGER
    )`
  ).run();

  // seasons table
  db.prepare(
    `CREATE TABLE IF NOT EXISTS seasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      series_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER,
      FOREIGN KEY(series_id) REFERENCES series(id) ON DELETE CASCADE
    )`
  ).run();

  // episodes table
  db.prepare(
    `CREATE TABLE IF NOT EXISTS episodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      series_id INTEGER NOT NULL,
      season_id INTEGER NOT NULL,
      number INTEGER,
      title TEXT,
      filePath TEXT,
      description TEXT,
      added_at INTEGER,
      FOREIGN KEY(series_id) REFERENCES series(id) ON DELETE CASCADE,
      FOREIGN KEY(season_id) REFERENCES seasons(id) ON DELETE CASCADE
    )`
  ).run();
}

// Helper: build filter WHERE clause for movies/series
function buildFilterWhere(params, alias = "") {
  // params: { countries: [], language, genres: [], search, sortBy, sortDir, page, perPage }
  const where = [];
  const values = {};

  const a = alias ? alias + "." : "";

  if (params.search) {
    where.push(`${a}title LIKE '%' || @search || '%'`);
    values.search = params.search;
  }
  if (params.countries && params.countries.length) {
    const placeholders = params.countries.map((c, i) => {
      const key = `country${i}`;
      values[key] = c;
      return `@${key}`;
    });
    where.push(`${a}country IN (${placeholders.join(",")})`);
  }
  if (params.language && params.language !== "") {
    // 'both' is supported as a literal option: treat 'both' as match both languages
    if (params.language === "both") {
      where.push(`(${a}language IS NULL OR ${a}language = 'both' OR ${a}language = '')`);
    } else {
      where.push(`${a}language = @language`);
      values.language = params.language;
    }
  }
  if (params.genres && params.genres.length) {
    // match any genre by LIKE
    const genreClauses = params.genres.map((g, i) => {
      const key = `genre${i}`;
      values[key] = `%${g}%`;
      return `${a}genres LIKE @${key}`;
    });
    where.push("(" + genreClauses.join(" OR ") + ")");
  }

  const whereSQL = where.length ? "WHERE " + where.join(" AND ") : "";
  return { whereSQL, values };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 820,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    },
  });

  win.loadFile(path.join(__dirname, "src", "index.html"));
  // win.webContents.openDevTools(); // Uncomment for debugging
}

// IPC handlers
function registerIpcHandlers() {
  // Generic: get paginated movies
  ipcMain.handle("movies:list", (event, params) => {
    params = params || {};
    const page = params.page || 1;
    const perPage = params.perPage || 20;
    const sortBy = params.sortBy || "added_at";
    const sortDir = params.sortDir && params.sortDir.toUpperCase() === "ASC" ? "ASC" : "DESC";

    const { whereSQL, values } = buildFilterWhere(params, "movies");

    const totalStmt = db.prepare(`SELECT COUNT(*) as c FROM movies ${whereSQL}`);
    const total = totalStmt.get(values).c;

    const offset = (page - 1) * perPage;
    const stmt = db.prepare(
      `SELECT * FROM movies ${whereSQL} ORDER BY ${sortBy} ${sortDir} LIMIT @limit OFFSET @offset`
    );
    const rows = stmt.all({ ...values, limit: perPage, offset });

    return { rows, total, page, perPage };
  });

  ipcMain.handle("movies:add", (event, movie) => {
    const stmt = db.prepare(
      `INSERT INTO movies (title, country, language, genres, filePath, folderPath, description, added_at)
       VALUES (@title, @country, @language, @genres, @filePath, @folderPath, @description, @added_at)`
    );
    const info = stmt.run({
      title: movie.title,
      country: movie.country,
      language: movie.language,
      genres: Array.isArray(movie.genres) ? movie.genres.join(",") : movie.genres || "",
      filePath: movie.filePath || "",
      folderPath: movie.folderPath || "",
      description: movie.description || "",
      added_at: Date.now(),
    });
    return { success: true, id: info.lastInsertRowid };
  });

  ipcMain.handle("movies:edit", (event, movie) => {
    const stmt = db.prepare(
      `UPDATE movies SET title=@title, country=@country, language=@language, genres=@genres, filePath=@filePath, folderPath=@folderPath, description=@description WHERE id=@id`
    );
    const info = stmt.run({
      id: movie.id,
      title: movie.title,
      country: movie.country,
      language: movie.language,
      genres: Array.isArray(movie.genres) ? movie.genres.join(",") : movie.genres || "",
      filePath: movie.filePath || "",
      folderPath: movie.folderPath || "",
      description: movie.description || "",
    });
    return { success: info.changes > 0 };
  });

  ipcMain.handle("movies:delete", (event, id) => {
    const stmt = db.prepare(`DELETE FROM movies WHERE id = ?`);
    const info = stmt.run(id);
    return { success: info.changes > 0 };
  });

  // Series handlers
  ipcMain.handle("series:list", (event, params) => {
    params = params || {};
    const page = params.page || 1;
    const perPage = params.perPage || 20;
    const sortBy = params.sortBy || "added_at";
    const sortDir = params.sortDir && params.sortDir.toUpperCase() === "ASC" ? "ASC" : "DESC";

    const { whereSQL, values } = buildFilterWhere(params, "series");

    const totalStmt = db.prepare(`SELECT COUNT(*) as c FROM series ${whereSQL}`);
    const total = totalStmt.get(values).c;

    const offset = (page - 1) * perPage;
    const stmt = db.prepare(
      `SELECT s.*, (
         SELECT e.title || ' (S' || se.name || ' E' || e.number || ')' FROM episodes e
         JOIN seasons se ON se.id = e.season_id
         WHERE e.series_id = s.id
         ORDER BY e.added_at DESC LIMIT 1
       ) as last_episode
       FROM series s
       ${whereSQL}
       ORDER BY ${sortBy} ${sortDir} LIMIT @limit OFFSET @offset`
    );
    const rows = stmt.all({ ...values, limit: perPage, offset });

    return { rows, total, page, perPage };
  });

  ipcMain.handle("series:add", (event, series) => {
    const stmt = db.prepare(
      `INSERT INTO series (title, country, language, genres, folderPath, description, added_at)
       VALUES (@title, @country, @language, @genres, @folderPath, @description, @added_at)`
    );
    const info = stmt.run({
      title: series.title,
      country: series.country,
      language: series.language,
      genres: Array.isArray(series.genres) ? series.genres.join(",") : series.genres || "",
      folderPath: series.folderPath || "",
      description: series.description || "",
      added_at: Date.now(),
    });
    return { success: true, id: info.lastInsertRowid };
  });

  ipcMain.handle("seasons:add", (event, season) => {
    const stmt = db.prepare(
      `INSERT INTO seasons (series_id, name, created_at) VALUES (@series_id, @name, @created_at)`
    );
    const info = stmt.run({
      series_id: season.series_id,
      name: season.name,
      created_at: Date.now(),
    });
    return { success: true, id: info.lastInsertRowid };
  });

  ipcMain.handle("episodes:add", (event, episode) => {
    const stmt = db.prepare(
      `INSERT INTO episodes (series_id, season_id, number, title, filePath, description, added_at)
       VALUES (@series_id, @season_id, @number, @title, @filePath, @description, @added_at)`
    );
    const info = stmt.run({
      series_id: episode.series_id,
      season_id: episode.season_id,
      number: episode.number,
      title: episode.title,
      filePath: episode.filePath || "",
      description: episode.description || "",
      added_at: Date.now(),
    });
    return { success: true, id: info.lastInsertRowid };
  });

  ipcMain.handle("series:delete", (event, id) => {
    const stmt = db.prepare(`DELETE FROM series WHERE id = ?`);
    const info = stmt.run(id);
    return { success: info.changes > 0 };
  });

  // Open folder or file
  ipcMain.handle("open:folder", async (event, folderPath) => {
    if (!folderPath) return { success: false, error: "no_path" };
    try {
      // showItemInFolder expects file path; for folder use openPath
      await shell.openPath(folderPath);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle("open:file", async (event, filePath) => {
    if (!filePath) return { success: false, error: "no_path" };
    try {
      await shell.openPath(filePath);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Get countries and genres (static)
  ipcMain.handle("meta:countries", () => {
    const countries = [
      "United States","United Kingdom","Canada","Australia","Germany","France","Italy","Spain","Russia","China",
      "Japan","South Korea","India","Iran","Turkey","Brazil","Mexico","Argentina","Sweden","Norway",
      "Denmark","Finland","Poland","Netherlands","Belgium","Switzerland","Austria","Greece","Czech Republic","Portugal",
      "Egypt","South Africa","Nigeria","Kenya","Thailand","Vietnam","Philippines","Indonesia","Malaysia","Singapore",
      "UAE","Israel","Saudi Arabia","Ireland","New Zealand","Colombia"
    ];
    return countries;
  });

  ipcMain.handle("meta:genres", () => {
    const genres = [
      "Action","Adventure","Animation","Biography","Comedy","Crime","Documentary","Drama","Family","Fantasy",
      "History","Horror","Musical","Mystery","Romance","Sci-Fi","Sport","Thriller","War","Western"
    ];
    return genres;
  });
}

app.whenReady().then(() => {
  initDB();
  registerIpcHandlers();
  createWindow();

  app.on("activate", function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", function () {
  if (process.platform !== "darwin") app.quit();
});