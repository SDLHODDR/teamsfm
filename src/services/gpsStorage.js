import * as SQLite from 'expo-sqlite';

let databasePromise;

async function database() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('team-sfm-gps.db').then(async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS gps_samples (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          employee_id TEXT NOT NULL,
          employee_code TEXT,
          device_id TEXT,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          accuracy_meters REAL,
          captured_at TEXT NOT NULL,
          synced_at TEXT
        );
      `);
      return db;
    });
  }
  return databasePromise;
}

export async function saveGpsSample(sample) {
  const db = await database();
  const result = await db.runAsync(
    `INSERT INTO gps_samples
      (employee_id, employee_code, device_id, latitude, longitude, accuracy_meters, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    sample.employee_id,
    sample.employee_code || null,
    sample.device_id || null,
    sample.latitude,
    sample.longitude,
    sample.accuracy_meters ?? null,
    sample.captured_at,
  );
  return { ...sample, local_id: result.lastInsertRowId };
}

export async function getLatestGpsSample(employeeId) {
  const db = await database();
  return db.getFirstAsync(
    `SELECT id AS local_id, employee_id, employee_code, device_id,
            latitude, longitude, accuracy_meters, captured_at
     FROM gps_samples
     WHERE employee_id = ?
     ORDER BY captured_at DESC, id DESC
     LIMIT 1`,
    employeeId,
  );
}

export async function removeSyncedGpsHistory(employeeId, localId) {
  const db = await database();
  await db.runAsync(
    `DELETE FROM gps_samples WHERE employee_id = ? AND id <= ?`,
    employeeId,
    localId,
  );
}
