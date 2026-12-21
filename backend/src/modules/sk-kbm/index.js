const express = require('express');
const router = express.Router();
const service = require('./service');
const { authenticate, requireRoles } = require('./auth');

const handle = (fn) => (req, res) => {
  Promise.resolve(fn(req, res)).catch((err) => {
    if (err && err.status) {
      return res.status(err.status).json({ error: err.message, details: err.details });
    }
    console.error('[sk-kbm]', err);
    return res.status(500).json({ error: 'Terjadi kesalahan pada modul SK-KBM' });
  });
};

router.use(authenticate);

// --- KONFIGURASI & TEMPLATE ---
router.get('/config', requireRoles('admin', 'kepala_sekolah'), handle(async (req, res) => {
  const config = await service.getConfigRow();
  res.json(config);
}));

router.put('/config', requireRoles('admin'), handle(async (req, res) => {
  const config = await service.updateConfigRow(req.user, req.body || {});
  res.json(config);
}));

router.get('/templates', requireRoles('admin', 'kepala_sekolah'), handle(async (req, res) => {
  res.json(await service.listTemplates(req.user));
}));

router.post('/templates', requireRoles('admin'), handle(async (req, res) => {
  res.status(201).json(await service.createTemplate(req.user, req.body || {}));
}));

router.put('/templates/:templateId', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.updateTemplate(req.user, req.params.templateId, req.body || {}));
}));

router.delete('/templates/:templateId', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.deleteTemplate(req.user, req.params.templateId));
}));

router.get('/audit', requireRoles('admin', 'kepala_sekolah'), handle(async (req, res) => {
  res.json(await service.listAuditLogs(req.user, req.query || {}));
}));

// --- SK-KBM CRUD ---
router.get('/', handle(async (req, res) => {
  res.json(await service.listSkKbm(req.user, req.query || {}));
}));

router.post('/', requireRoles('admin'), handle(async (req, res) => {
  res.status(201).json(await service.createSkKbm(req.user, req.body || {}));
}));

router.get('/:id', handle(async (req, res) => {
  res.json(await service.getSkKbmDetail(req.user, req.params.id));
}));

router.patch('/:id', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.updateSkKbm(req.user, req.params.id, req.body || {}));
}));

router.delete('/:id', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.deleteSkKbm(req.user, req.params.id));
}));

// --- ITEM PENUGASAN ---
router.post('/:id/items', requireRoles('admin'), handle(async (req, res) => {
  res.status(201).json(await service.addItem(req.user, req.params.id, req.body || {}));
}));

router.post('/:id/items/bulk', requireRoles('admin'), handle(async (req, res) => {
  res.status(201).json(await service.addItemsBulk(req.user, req.params.id, req.body || {}));
}));

router.patch('/:id/items/:itemId', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.updateItem(req.user, req.params.id, req.params.itemId, req.body || {}));
}));

router.delete('/:id/items/:itemId', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.deleteItem(req.user, req.params.id, req.params.itemId));
}));

// --- ALUR STATUS ---
router.post('/:id/submit', requireRoles('admin'), handle(async (req, res) => {
  res.json(await service.submitSkKbm(req.user, req.params.id, req.body || {}));
}));

router.post('/:id/approve', requireRoles('admin', 'kepala_sekolah'), handle(async (req, res) => {
  res.json(await service.approveSkKbm(req.user, req.params.id, req.body || {}));
}));

router.post('/:id/reject', requireRoles('admin', 'kepala_sekolah'), handle(async (req, res) => {
  res.json(await service.rejectSkKbm(req.user, req.params.id, req.body || {}));
}));

router.post('/:id/finalize', requireRoles('admin', 'kepala_sekolah'), handle(async (req, res) => {
  res.json(await service.finalizeSkKbm(req.user, req.params.id));
}));

router.post('/:id/revise', requireRoles('admin'), handle(async (req, res) => {
  res.status(201).json(await service.reviseSkKbm(req.user, req.params.id));
}));

router.post('/:id/clone', requireRoles('admin'), handle(async (req, res) => {
  res.status(201).json(await service.cloneSkKbm(req.user, req.params.id, req.body || {}));
}));

// --- PRATINJAU & PDF ---
router.get('/:id/preview', handle(async (req, res) => {
  res.json(await service.previewSkKbm(req.user, req.params.id));
}));

router.get('/:id/pdf', handle(async (req, res) => {
  const result = await service.getPdfPathOrBuffer(req.user, req.params.id);
  const safeNumber = String(result.number || `draft-${req.params.id}`).replace(/[^a-zA-Z0-9._-]+/g, '-');
  const filename = `SK-KBM-${safeNumber}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  if (result.type === 'file') {
    return res.sendFile(result.file);
  }
  return res.send(result.buffer);
}));

module.exports = router;
