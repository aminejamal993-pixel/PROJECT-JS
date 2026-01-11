/* ==========================================================
   api.js
   - Fetch données externes (JSONPlaceholder / DummyAPI)
   - Charger les données locales (mock-data.json)
   - Persister en localStorage (simple "mock DB")
   ========================================================== */

window.Api = (() => {
  const LS_KEYS = {
    db: "gb_db_v1",
    dummyApiAppId: "dummyApiAppId" // optional
  };

  const CONFIG = {
    jsonPlaceholderBase: "https://jsonplaceholder.typicode.com",
    // DummyAPI option 1 (dummyapi.io) requires App-ID header.
    dummyApiBase: "https://dummyapi.io/data/v1",
    // Fallback option 2 (no key): dummyjson.com
    dummyJsonBase: "https://dummyjson.com"
  };

  async function fetchJson(url, options = {}) {
    const res = await fetch(url, options);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} — ${url} ${text ? "— " + text : ""}`);
    }
    return res.json();
  }

  async function loadMockData() {
    const data = await fetchJson("./data/mock-data.json");
    return data;
  }

  function getDb() {
    const raw = localStorage.getItem(LS_KEYS.db);
    return raw ? JSON.parse(raw) : null;
  }

  function saveDb(db) {
    localStorage.setItem(LS_KEYS.db, JSON.stringify(db));
  }

  async function ensureDb() {
    let db = getDb();
    if (db) return db;

    const seed = await loadMockData();
    // add simple meta
    seed.__meta = {
      createdAt: new Date().toISOString(),
      version: 1
    };
    saveDb(seed);
    return seed;
  }

  async function resetDb() {
    localStorage.removeItem(LS_KEYS.db);
    return ensureDb();
  }

  // ============ External APIs ============

  async function fetchJsonPlaceholderUsers(limit = 5) {
    const users = await fetchJson(`${CONFIG.jsonPlaceholderBase}/users`);
    return users.slice(0, limit);
  }

  function getDummyApiAppId() {
    return localStorage.getItem(LS_KEYS.dummyApiAppId) || "";
  }

  async function fetchDummyApiPosts(limit = 10) {
    const appId = getDummyApiAppId();

    // If app-id exists -> use dummyapi.io
    if (appId) {
      const url = `${CONFIG.dummyApiBase}/post?limit=${encodeURIComponent(limit)}`;
      return fetchJson(url, { headers: { "app-id": appId } });
    }

    // Else fallback -> dummyjson.com posts
    const url = `${CONFIG.dummyJsonBase}/posts?limit=${encodeURIComponent(limit)}`;
    return fetchJson(url);
  }

  // ============ CRUD store helpers ============
  // All CRUD operations go through here to keep data consistent.

  function genId(prefix = "id") {
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }

  async function list(entity) {
    const db = await ensureDb();
    return _.cloneDeep(db[entity] || []);
  }

  async function get(entity, id) {
    const items = await list(entity);
    return items.find(x => String(x.id) === String(id)) || null;
  }

  async function create(entity, item) {
    const db = await ensureDb();
    db[entity] = db[entity] || [];
    const newItem = { ...item };
    if (!newItem.id) newItem.id = genId(entity);
    newItem.createdAt = new Date().toISOString();
    db[entity].push(newItem);
    saveDb(db);
    return _.cloneDeep(newItem);
  }

  async function update(entity, id, patch) {
    const db = await ensureDb();
    db[entity] = db[entity] || [];
    const idx = db[entity].findIndex(x => String(x.id) === String(id));
    if (idx < 0) throw new Error(`Item not found: ${entity}/${id}`);
    db[entity][idx] = { ...db[entity][idx], ...patch, updatedAt: new Date().toISOString() };
    saveDb(db);
    return _.cloneDeep(db[entity][idx]);
  }

  async function remove(entity, id) {
    const db = await ensureDb();
    db[entity] = db[entity] || [];
    const before = db[entity].length;
    db[entity] = db[entity].filter(x => String(x.id) !== String(id));
    saveDb(db);
    return before !== db[entity].length;
  }

  return {
    CONFIG,
    LS_KEYS,
    fetchJsonPlaceholderUsers,
    fetchDummyApiPosts,
    ensureDb,
    resetDb,
    list,
    get,
    create,
    update,
    remove
  };
})();
