const mongoose = require('mongoose');
const fs = require('fs-extra');
const path = require('path');
const config = require('../config');
const { caches } = require('./cache');

const LOCAL_DB_DIR = path.join(process.cwd(), 'local_db');
const LOCAL_SESSIONS_FILE = path.join(LOCAL_DB_DIR, 'sessions.json');

const SessionSchema = new mongoose.Schema({
  number: { type: String, unique: true, required: true, index: true },
  creds: { type: mongoose.Schema.Types.Mixed, required: true },
  settings: { type: mongoose.Schema.Types.Mixed, default: () => ({ ...config.DEFAULTS }) },
  active: { type: Boolean, default: true },
  connectedAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const SessionModel = mongoose.models.Session || mongoose.model('Session', SessionSchema);

let mongoReady = false;

async function ensureLocalFile() {
  await fs.ensureDir(LOCAL_DB_DIR);
  if (!(await fs.pathExists(LOCAL_SESSIONS_FILE))) {
    await fs.writeJson(LOCAL_SESSIONS_FILE, {});
  }
}

async function initDB() {
  if (!config.MONGO_URI) {
    console.warn('[DB] MONGO_URI missing — running in LOCAL fallback mode (add MONGO_URI for permanent Heroku sessions).');
    await ensureLocalFile();
    mongoReady = false;
    return false;
  }

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(config.MONGO_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000
    });
    mongoReady = true;
    console.log('[DB] Connected to MongoDB Atlas successfully.');
    return true;
  } catch (err) {
    console.error('[DB] MongoDB error:', err.message);
    await ensureLocalFile();
    mongoReady = false;
    return false;
  }
}

async function readLocalStore() {
  return fs.readJson(LOCAL_SESSIONS_FILE).catch(() => ({}));
}

async function writeLocalStore(data) {
  await ensureLocalFile();
  await fs.writeJson(LOCAL_SESSIONS_FILE, data, { spaces: 2 });
}

async function saveSessionCreds(number, creds) {
  const num = String(number).replace(/[^0-9]/g, '');
  if (!num || !creds) return;

  if (mongoReady) {
    await SessionModel.findOneAndUpdate(
      { number: num },
      {
        $set: { creds, active: true, updatedAt: new Date() },
        $setOnInsert: { settings: { ...config.DEFAULTS }, connectedAt: new Date() }
      },
      { upsert: true }
    );
  } else {
    const db = await readLocalStore();
    db[num] = {
      number: num,
      creds,
      settings: db[num]?.settings || { ...config.DEFAULTS },
      active: true,
      connectedAt: db[num]?.connectedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await writeLocalStore(db);
  }
}

async function getSession(number) {
  const num = String(number).replace(/[^0-9]/g, '');
  if (mongoReady) return SessionModel.findOne({ number: num }).lean();
  const db = await readLocalStore();
  return db[num] || null;
}

async function getAllActiveSessions() {
  if (mongoReady) return SessionModel.find({ active: true }).lean();
  const db = await readLocalStore();
  return Object.values(db).filter((s) => s && s.active !== false && s.creds);
}

async function deleteSession(number) {
  const num = String(number).replace(/[^0-9]/g, '');
  caches.userSettings.del(num);
  if (mongoReady) {
    await SessionModel.deleteOne({ number: num });
  } else {
    const db = await readLocalStore();
    delete db[num];
    await writeLocalStore(db);
  }
}

async function getUserSettings(number) {
  const num = String(number).replace(/[^0-9]/g, '');
  const cached = caches.userSettings.get(num);
  if (cached) return cached;
  const doc = await getSession(num);
  const merged = { ...config.DEFAULTS, ...(doc?.settings || {}) };
  caches.userSettings.set(num, merged);
  return merged;
}

async function updateUserSettings(number, patch) {
  const num = String(number).replace(/[^0-9]/g, '');
  const updated = { ...(await getUserSettings(num)), ...patch };
  caches.userSettings.set(num, updated);

  if (mongoReady) {
    await SessionModel.updateOne({ number: num }, { $set: { settings: updated, updatedAt: new Date() } });
  } else {
    const db = await readLocalStore();
    if (db[num]) {
      db[num].settings = updated;
      db[num].updatedAt = new Date().toISOString();
      await writeLocalStore(db);
    }
  }
  return updated;
}

module.exports = {
  initDB,
  saveSessionCreds,
  getSession,
  getAllActiveSessions,
  deleteSession,
  getUserSettings,
  updateUserSettings,
  isMongoConnected: () => mongoReady
};
