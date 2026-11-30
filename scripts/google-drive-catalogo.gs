const CONFIG = {
  schemaVersion: 1,
  maxFilesPerCollection: 100,
  maxBytesPerCollection: 30 * 1024 * 1024,
  folders: {
    carousel: '1VQWYdGvs4VsAdTL_NnlpEY_ht3qtVvuY',
    memorias: '1DwMMz5YGAM6ureYFoTSqyrHwGxcDLsSN',
  },
};

function doGet(request) {
  const callback = request && request.parameter && request.parameter.callback;
  let body;

  try {
    body = JSON.stringify(buildCatalog());
  } catch (error) {
    body = JSON.stringify({
      schemaVersion: CONFIG.schemaVersion,
      status: 'error',
      code: 'CATALOG_UNAVAILABLE',
      message: 'Catálogo temporariamente indisponível',
    });
  }

  if (callback && /^[A-Za-z_$][\w$]{0,80}$/.test(callback)) {
    return ContentService.createTextOutput(`${callback}(${body});`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function buildCatalog() {
  const generatedAt = new Date().toISOString();
  const collections = {
    carousel: readFolder(CONFIG.folders.carousel, 'carousel'),
    memorias: readFolder(CONFIG.folders.memorias, 'memorias'),
  };

  return {
    schemaVersion: CONFIG.schemaVersion,
    catalogVersion: generatedAt,
    generatedAt,
    collections,
  };
}

function readFolder(folderId, collectionName) {
  const folder = DriveApp.getFolderById(folderId);
  const files = folder.getFiles();
  const candidates = [];

  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;
    const mimeType = file.getMimeType();
    const size = file.getSize();
    if (!mimeType.startsWith('image/')) continue;
    candidates.push({ file, size, name: sanitize(file.getName(), `${collectionName}-${candidates.length + 1}`) });
  }

  candidates.sort((first, second) => first.name.localeCompare(second.name, 'pt-BR') || first.file.getId().localeCompare(second.file.getId()));

  const items = [];
  let totalBytes = 0;
  candidates.forEach((candidate) => {
    if (items.length >= CONFIG.maxFilesPerCollection || totalBytes + candidate.size > CONFIG.maxBytesPerCollection) return;

    const { file, size, name } = candidate;
    items.push({
      src: `https://lh3.googleusercontent.com/d/${encodeURIComponent(file.getId())}=w1600`,
      name,
      version: `${file.getLastUpdated().getTime()}-${size}`,
      order: items.length,
      alt: collectionName === 'carousel' ? 'Imagem da ARCAM' : `Memória da ARCAM: ${name}`,
    });
    totalBytes += size;
  });

  items.sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
  items.forEach((item, index) => { item.order = index; });
  return { state: 'success', items };
}

function sanitize(value, fallback) {
  const clean = String(value || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 180);
  return clean || fallback;
}
