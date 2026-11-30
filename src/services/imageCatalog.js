const CATALOG_SCHEMA_VERSION = 1;
const SNAPSHOT_STORAGE_KEY = 'arcam:image-catalog:v1';
const SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 5000;
const MAX_ITEMS_PER_COLLECTION = 100;
let inFlightRemoteRequest = null;
const emptyCollection = () => ({ state: 'success', items: [] });

export const EMPTY_CATALOG = {
  schemaVersion: CATALOG_SCHEMA_VERSION,
  catalogVersion: 'empty',
  generatedAt: null,
  collections: {
    carousel: emptyCollection(),
    memorias: emptyCollection(),
  },
};

function isAbsoluteHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch (error) {
    return false;
  }
}

function isAllowedImageUrl(value, allowedHosts, allowRelative = false) {
  if (!isAbsoluteHttpUrl(value)) {
    return allowRelative && !/^[a-z][a-z\d+.-]*:/i.test(value);
  }

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !allowedHosts || allowedHosts.length === 0) return false;
    return allowedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch (error) {
    return false;
  }
}

function sanitizeText(value, fallback, maxLength = 180) {
  if (typeof value !== 'string') return fallback;
  const clean = value.split('').filter((character) => character.charCodeAt(0) >= 32 && character !== '<' && character !== '>').join('').trim().slice(0, maxLength);
  return clean || fallback;
}

function normalizeItem(item, index, collectionName, allowedHosts, options = {}) {
  if (!item || typeof item !== 'object') return null;
  const src = typeof item.src === 'string' ? item.src.trim() : '';
  if (!src || !isAllowedImageUrl(src, allowedHosts, options.allowRelative)) return null;
  if (!Number.isInteger(item.order) || item.order < 0) return null;

  const name = sanitizeText(item.name, `${collectionName}-${index + 1}`);
  return {
    src,
    name,
    version: sanitizeText(item.version, '1', 120),
    order: Number.isFinite(item.order) ? item.order : index,
    alt: sanitizeText(item.alt, name),
  };
}

function normalizeCollection(collection, collectionName, allowedHosts) {
  if (!collection || collection.state !== 'success' || !Array.isArray(collection.items)) {
    return null;
  }

  if (collection.items.length > MAX_ITEMS_PER_COLLECTION) return null;
  const items = collection.items
    .map((item, index) => normalizeItem(item, index, collectionName, allowedHosts));
  if (items.some((item) => !item)) return null;
  items.sort((first, second) => first.order - second.order || first.name.localeCompare(second.name, 'pt-BR'));
  return { state: 'success', items };
}

export function normalizeCatalog(payload, options = {}) {
  const { allowedHosts = [] } = options;
  if (!payload || payload.schemaVersion !== CATALOG_SCHEMA_VERSION || !payload.collections) {
    return null;
  }

  const carousel = normalizeCollection(payload.collections.carousel, 'carousel', allowedHosts);
  const memorias = normalizeCollection(payload.collections.memorias, 'memorias', allowedHosts);
  if (!carousel || !memorias) return null;

  return {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    catalogVersion: sanitizeText(payload.catalogVersion, 'unknown', 120),
    generatedAt: typeof payload.generatedAt === 'string' ? payload.generatedAt : null,
    collections: { carousel, memorias },
  };
}

function toAbsoluteUrl(value) {
  if (isAbsoluteHttpUrl(value)) return value;
  return `${process.env.PUBLIC_URL || ''}/${String(value).replace(/^\//, '')}`;
}

function normalizeLocalCollection(payload, collectionName) {
  if (!Array.isArray(payload)) return emptyCollection();
  return {
    state: 'success',
    items: payload.map((src, index) => normalizeItem({
      src: toAbsoluteUrl(src),
      name: String(src).split('/').pop().split('?')[0],
      version: String(src).split('?v=')[1] || 'local',
      order: index,
      alt: collectionName === 'carousel' ? 'Imagem da ARCAM' : 'Registro histórico da ARCAM',
    }, index, collectionName, [], { allowRelative: true })).filter(Boolean),
  };
}

async function readLocalManifest(collectionName, fetchImpl) {
  const response = await fetchImpl(`${process.env.PUBLIC_URL || ''}/${collectionName === 'carousel' ? 'carousel' : 'fotos'}/config.json`, {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Manifesto local indisponível: ${collectionName}`);
  return normalizeLocalCollection(await response.json(), collectionName);
}

async function fetchWithTimeout(fetchImpl, url, timeoutMs) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, controller ? { signal: controller.signal, cache: 'no-store' } : { cache: 'no-store' });
    if (!response.ok) throw new Error(`Catálogo remoto HTTP ${response.status}`);
    return response.json();
  } finally {
    clearTimeout(timer);
  }
}

function readSnapshot(storage, now, allowedHosts) {
  try {
    const raw = storage?.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const snapshot = JSON.parse(raw);
    if (!Number.isFinite(snapshot.savedAt) || snapshot.savedAt > now || now - snapshot.savedAt > SNAPSHOT_MAX_AGE_MS) return null;
    return normalizeCatalog(snapshot.catalog, { allowedHosts });
  } catch (error) {
    return null;
  }
}

function writeSnapshot(storage, catalog, now) {
  try {
    storage?.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify({ savedAt: now, catalog }));
  } catch (error) {
    // localStorage may be unavailable or full; the current response still works.
  }
}

async function readLocalCatalog(fetchImpl) {
  const results = await Promise.allSettled([
    readLocalManifest('carousel', fetchImpl),
    readLocalManifest('memorias', fetchImpl),
  ]);

  return {
    ...EMPTY_CATALOG,
    catalogVersion: 'local',
    collections: {
      carousel: results[0].status === 'fulfilled' ? results[0].value : emptyCollection(),
      memorias: results[1].status === 'fulfilled' ? results[1].value : emptyCollection(),
    },
  };
}

export async function loadImageCatalog(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const storage = options.storage === undefined && typeof window !== 'undefined' ? window.localStorage : options.storage;
  const now = options.now || Date.now;
  const endpoint = options.endpoint ?? process.env.REACT_APP_IMAGE_CATALOG_URL;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const allowedHosts = options.allowedHosts || (process.env.REACT_APP_IMAGE_CATALOG_ALLOWED_HOSTS || '')
    .split(',').map((host) => host.trim()).filter(Boolean);

  if (endpoint) {
    try {
      if (!inFlightRemoteRequest) {
        inFlightRemoteRequest = fetchWithTimeout(fetchImpl, endpoint, timeoutMs)
          .finally(() => { inFlightRemoteRequest = null; });
      }
      const payload = await inFlightRemoteRequest;
      if (payload?.status === 'error') throw new Error(payload.code || 'Catálogo remoto indisponível');
      const remote = normalizeCatalog(payload, { allowedHosts });
      if (!remote) throw new Error('Catálogo remoto inválido');
      writeSnapshot(storage, remote, now());
      return remote;
    } catch (error) {
      const snapshot = readSnapshot(storage, now(), allowedHosts);
      if (snapshot) return snapshot;
    }
  }

  return readLocalCatalog(fetchImpl);
}

export { CATALOG_SCHEMA_VERSION, SNAPSHOT_MAX_AGE_MS, SNAPSHOT_STORAGE_KEY };
