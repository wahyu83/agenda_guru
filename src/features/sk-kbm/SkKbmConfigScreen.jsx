import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Plus, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { skRequest, formatDateTime } from '../../lib/skKbm';
import Modal from './Modal';

const labelStyle = { display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' };
const emptyTemplate = { name: '', html: '', paper: 'A4', orientation: 'portrait', active: true };

const SkKbmConfigScreen = () => {
  const navigate = useNavigate();
  const [config, setConfig] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState(null);
  const [templateForm, setTemplateForm] = useState(emptyTemplate);
  const [templateError, setTemplateError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cfg, tpls, logs] = await Promise.all([
        skRequest('/config'),
        skRequest('/templates'),
        skRequest('/audit?limit=100')
      ]);
      setConfig(cfg);
      setTemplates(Array.isArray(tpls) ? tpls : []);
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
  }, [loadAll]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await skRequest('/config', {
        method: 'PUT',
        body: {
          numberFormat: config.numberFormat,
          unitCode: config.unitCode,
          maxTeachingHours: Number(config.maxTeachingHours),
          blockOnExceed: config.blockOnExceed,
          requireDifferentApprover: config.requireDifferentApprover,
          defaultSignatoryJabatan: config.defaultSignatoryJabatan,
          defaultSignatoryNama: config.defaultSignatoryNama,
          defaultSignatoryNip: config.defaultSignatoryNip
        }
      });
      setConfig(updated);
      setNotice('Konfigurasi berhasil disimpan.');
      const logs = await skRequest('/audit?limit=100');
      if (Array.isArray(logs)) setAuditLogs(logs);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openTemplateModal = (tpl = null) => {
    setTemplateError('');
    if (tpl) {
      setEditingTemplateId(tpl.id);
      setTemplateForm({
        name: tpl.name || '',
        html: tpl.html || '',
        paper: tpl.pdfConfig?.paper || 'A4',
        orientation: tpl.pdfConfig?.orientation || 'portrait',
        active: Boolean(tpl.active)
      });
    } else {
      setEditingTemplateId(null);
      setTemplateForm(emptyTemplate);
    }
    setShowTemplate(true);
  };

  const saveTemplate = async (e) => {
    e.preventDefault();
    setTemplateError('');
    try {
      const body = {
        name: templateForm.name,
        html: templateForm.html,
        active: templateForm.active,
        pdfConfig: { paper: templateForm.paper, orientation: templateForm.orientation }
      };
      if (editingTemplateId) {
        await skRequest(`/templates/${editingTemplateId}`, { method: 'PUT', body });
      } else {
        await skRequest('/templates', { method: 'POST', body });
      }
      setShowTemplate(false);
      await loadAll();
    } catch (err) {
      setTemplateError(err.message);
    }
  };

  const deleteTemplate = async (tpl) => {
    if (!window.confirm(`Hapus template "${tpl.name}"?`)) return;
    try {
      await skRequest(`/templates/${tpl.id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const auditActions = {
    CONFIG_UPDATE: 'Ubah Konfigurasi',
    TEMPLATE_CREATE: 'Tambah Template',
    TEMPLATE_UPDATE: 'Ubah Template',
    TEMPLATE_DELETE: 'Hapus Template'
  };

  if (loading && !config) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat konfigurasi...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/admin/sk-kbm')}>
            <ArrowLeft size={16} /> Kembali
          </button>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>Konfigurasi SK-KBM</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Format nomor, batas jam, penandatangan default, dan template.</p>
          </div>
        </div>
        <button className="btn btn-secondary" onClick={loadAll} disabled={loading}>
          <RefreshCw size={16} /> Muat Ulang
        </button>
      </div>

      {error && <div className="card" style={{ padding: '0.85rem 1rem', color: 'var(--danger)', borderColor: 'var(--danger)' }}>{error}</div>}
      {notice && <div className="card" style={{ padding: '0.85rem 1rem', color: 'var(--secondary)', borderColor: 'var(--secondary)' }}>{notice}</div>}

      {config && (
        <form className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }} onSubmit={handleSaveConfig}>
          <h2 style={{ fontSize: '1.05rem', fontWeight: '700' }}>Penomoran & Batas Jam</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
            <div>
              <label style={labelStyle}>Format Nomor SK</label>
              <input className="input" value={config.numberFormat} onChange={(e) => setConfig({ ...config, numberFormat: e.target.value })} />
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                Placeholder: {'{seq}'}, {'{kode_unit}'}, {'{semester}'}, {'{tahun}'}
              </div>
            </div>
            <div>
              <label style={labelStyle}>Kode Unit / Sekolah</label>
              <input className="input" value={config.unitCode || ''} onChange={(e) => setConfig({ ...config, unitCode: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Batas Jam Peringatan per Guru</label>
              <input type="number" min={1} className="input" value={config.maxTeachingHours} onChange={(e) => setConfig({ ...config, maxTeachingHours: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Jabatan Penandatangan Default</label>
              <input className="input" value={config.defaultSignatoryJabatan || ''} onChange={(e) => setConfig({ ...config, defaultSignatoryJabatan: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Nama Penandatangan Default</label>
              <input className="input" value={config.defaultSignatoryNama || ''} onChange={(e) => setConfig({ ...config, defaultSignatoryNama: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>NIP Penandatangan Default</label>
              <input className="input" value={config.defaultSignatoryNip || ''} onChange={(e) => setConfig({ ...config, defaultSignatoryNip: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={Boolean(config.blockOnExceed)} onChange={(e) => setConfig({ ...config, blockOnExceed: e.target.checked })} />
              Blokir submit jika ada guru yang melebihi batas jam (default: hanya peringatan)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={Boolean(config.requireDifferentApprover)} onChange={(e) => setConfig({ ...config, requireDifferentApprover: e.target.checked })} />
              Pembuat draft tidak boleh menyetujui SK sendiri
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} /> {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
            </button>
          </div>
        </form>
      )}

      <div className="card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: '700' }}>Template SK</h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Pengaturan kertas dan orientasi PDF yang dipakai saat SK difinalisasi.</p>
          </div>
          <button className="btn btn-primary" onClick={() => openTemplateModal(null)}>
            <Plus size={16} /> Tambah Template
          </button>
        </div>
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Nama</th>
                <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Kertas</th>
                <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Orientasi</th>
                <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Status</th>
                <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {templates.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada template. SK akan memakai pengaturan bawaan (A4 portrait).</td>
                </tr>
              )}
              {templates.map((tpl) => (
                <tr key={tpl.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.6rem 0.75rem', fontWeight: '500' }}>{tpl.name}</td>
                  <td style={{ padding: '0.6rem 0.75rem' }}>{tpl.pdfConfig?.paper || 'A4'}</td>
                  <td style={{ padding: '0.6rem 0.75rem' }}>{tpl.pdfConfig?.orientation === 'landscape' ? 'Landscape' : 'Portrait'}</td>
                  <td style={{ padding: '0.6rem 0.75rem', color: tpl.active ? 'var(--secondary)' : 'var(--text-muted)' }}>{tpl.active ? 'Aktif' : 'Nonaktif'}</td>
                  <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-secondary" style={{ padding: '0.35rem 0.5rem' }} onClick={() => openTemplateModal(tpl)} title="Edit"><Pencil size={15} /></button>{' '}
                    <button className="btn btn-secondary" style={{ padding: '0.35rem 0.5rem', color: 'var(--danger)' }} onClick={() => deleteTemplate(tpl)} title="Hapus"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ padding: '1.25rem' }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: '700', marginBottom: '0.85rem' }}>Audit Log</h2>
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Waktu</th>
                <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Aksi</th>
                <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Pelaku</th>
                <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>SK ID</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada audit log.</td>
                </tr>
              )}
              {auditLogs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.55rem 0.75rem', whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</td>
                  <td style={{ padding: '0.55rem 0.75rem' }}>{auditActions[log.action] || log.action}</td>
                  <td style={{ padding: '0.55rem 0.75rem' }}>{log.actor?.nama || '-'}</td>
                  <td style={{ padding: '0.55rem 0.75rem' }}>{log.skKbmId ?? log.entityId ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showTemplate && (
        <Modal title={editingTemplateId ? 'Edit Template SK' : 'Tambah Template SK'} onClose={() => setShowTemplate(false)} width="520px">
          <form onSubmit={saveTemplate} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label style={labelStyle}>Nama Template</label>
              <input className="input" required value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Ukuran Kertas</label>
                <select className="input" value={templateForm.paper} onChange={(e) => setTemplateForm({ ...templateForm, paper: e.target.value })}>
                  <option value="A4">A4</option>
                  <option value="F4">F4 / Folio</option>
                  <option value="LETTER">Letter</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Orientasi</label>
                <select className="input" value={templateForm.orientation} onChange={(e) => setTemplateForm({ ...templateForm, orientation: e.target.value })}>
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            </div>
            <div>
              <label style={labelStyle}>HTML Template (opsional, untuk arsip konfigurasi)</label>
              <textarea className="input" rows={4} value={templateForm.html} onChange={(e) => setTemplateForm({ ...templateForm, html: e.target.value })} placeholder="<html>...</html>" />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={templateForm.active} onChange={(e) => setTemplateForm({ ...templateForm, active: e.target.checked })} />
              Template aktif (dapat dipilih saat membuat draft)
            </label>
            {templateError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{templateError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowTemplate(false)}>Batal</button>
              <button type="submit" className="btn btn-primary">Simpan</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default SkKbmConfigScreen;
