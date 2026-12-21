import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Archive, Settings, Copy, Trash2, Download, Eye } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { skRequest, skDownloadPdf, formatDateTime, formatTanggal, toDateInput } from '../../lib/skKbm';
import SkKbmStatusBadge from './SkKbmStatusBadge';
import Modal from './Modal';

const emptyFilters = { tahunPelajaranId: '', semester: '', status: '', search: '' };

const SkKbmListScreen = () => {
  const navigate = useNavigate();
  const user = useAppStore((state) => state.user);
  const isAdmin = user?.role === 'admin';
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [tahunPelajaran, setTahunPelajaran] = useState([]);
  const [config, setConfig] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    tahunPelajaranId: '',
    semester: '',
    decreeDate: toDateInput(new Date()),
    effectiveDate: '',
    notes: '',
    templateId: '',
    signatory: { jabatan: 'Kepala Sekolah', nama: '', nip: '', tempat: '' }
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [cloneSource, setCloneSource] = useState(null);
  const [cloneForm, setCloneForm] = useState({ tahunPelajaranId: '', semester: '' });
  const [actionBusy, setActionBusy] = useState(false);

  const loadList = useCallback(async (f) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (f.tahunPelajaranId) params.set('tahunPelajaranId', f.tahunPelajaranId);
      if (f.semester) params.set('semester', f.semester);
      if (f.status) params.set('status', f.status);
      if (f.search) params.set('search', f.search);
      const qs = params.toString();
      const data = await skRequest(qs ? `?${qs}` : '');
      setList(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
      setList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadList(filters);
  }, [loadList, filters]);

  useEffect(() => {
    fetch('/api/admin/tahun-pelajaran')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setTahunPelajaran(data);
          const active = data.find((t) => t.isActive) || data[0];
          if (active) {
            setForm((prev) => {
              if (prev.tahunPelajaranId) return prev;
              return { ...prev, tahunPelajaranId: String(active.id), semester: active.semester || '' };
            });
          }
        }
      })
      .catch(() => {});
    skRequest('/config').then((cfg) => {
      if (cfg) {
        setConfig(cfg);
        setForm((prev) => ({
          ...prev,
          signatory: {
            ...prev.signatory,
            jabatan: cfg.defaultSignatoryJabatan || 'Kepala Sekolah',
            nama: prev.signatory.nama || cfg.defaultSignatoryNama || '',
            nip: prev.signatory.nip || cfg.defaultSignatoryNip || ''
          }
        }));
      }
    }).catch(() => {});
    skRequest('/templates').then((rows) => {
      if (Array.isArray(rows)) setTemplates(rows);
    }).catch(() => {});
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        tahunPelajaranId: Number(form.tahunPelajaranId),
        semester: form.semester,
        decreeDate: form.decreeDate || null,
        effectiveDate: form.effectiveDate || null,
        notes: form.notes,
        templateId: form.templateId ? Number(form.templateId) : null,
        signatory: form.signatory
      };
      const created = await skRequest('', { method: 'POST', body: payload });
      setShowCreate(false);
      navigate(`/admin/sk-kbm/${created.id}`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (sk) => {
    if (!window.confirm(`Hapus draft SK-KBM ${sk.previewNumber || ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
    try {
      await skRequest(`/${sk.id}`, { method: 'DELETE' });
      loadList(filters);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleClone = async (e) => {
    e.preventDefault();
    setActionBusy(true);
    try {
      const payload = {};
      if (cloneForm.tahunPelajaranId) payload.tahunPelajaranId = Number(cloneForm.tahunPelajaranId);
      if (cloneForm.semester) payload.semester = cloneForm.semester;
      const created = await skRequest(`/${cloneSource.id}/clone`, { method: 'POST', body: payload });
      setCloneSource(null);
      navigate(`/admin/sk-kbm/${created.id}`);
    } catch (err) {
      alert(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const openClone = (sk) => {
    setCloneSource(sk);
    setCloneForm({
      tahunPelajaranId: sk.tahunPelajaranId ? String(sk.tahunPelajaranId) : '',
      semester: sk.semester || ''
    });
  };

  const handleDownload = async (sk) => {
    try {
      await skDownloadPdf(sk.id, `SK-KBM-${String(sk.number || sk.id).replace(/[^a-zA-Z0-9._-]+/g, '-')}.pdf`);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '0.25rem' }}>SK-KBM</h1>
          <p style={{ color: 'var(--text-muted)' }}>
            Surat Keputusan Kegiatan Belajar Mengajar / Pembagian Tugas Mengajar.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/admin/sk-kbm/arsip')}>
            <Archive size={18} /> Arsip SK
          </button>
          {isAdmin && (
            <button className="btn btn-secondary" onClick={() => navigate('/admin/sk-kbm/config')}>
              <Settings size={18} /> Konfigurasi
            </button>
          )}
          {isAdmin && (
            <button className="btn btn-primary" onClick={() => { setFormError(''); setShowCreate(true); }}>
              <Plus size={18} /> Buat Draft
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tahun Pelajaran</label>
          <select
            className="input"
            value={filters.tahunPelajaranId}
            onChange={(e) => setFilters((prev) => ({ ...prev, tahunPelajaranId: e.target.value }))}
          >
            <option value="">Semua</option>
            {tahunPelajaran.map((tp) => (
              <option key={tp.id} value={tp.id}>{tp.nama}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Semester</label>
          <select
            className="input"
            value={filters.semester}
            onChange={(e) => setFilters((prev) => ({ ...prev, semester: e.target.value }))}
          >
            <option value="">Semua</option>
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
          </select>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Status</label>
          <select
            className="input"
            value={filters.status}
            onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
          >
            <option value="">Semua</option>
            <option value="DRAFT">Draft</option>
            <option value="REJECTED">Ditolak</option>
            <option value="SUBMITTED">Diajukan</option>
            <option value="APPROVED">Disetujui</option>
            <option value="FINAL">Final</option>
            <option value="SUPERSEDED">Digantikan</option>
          </select>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Pencarian</label>
          <input
            className="input"
            value={filters.search}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Nomor, guru, mapel..."
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => loadList(filters)}>
            <RefreshCw size={16} /> Muat Ulang
          </button>
          <button className="btn btn-secondary" onClick={() => setFilters(emptyFilters)}>
            Reset
          </button>
        </div>
      </div>

      {error && (
        <div className="card" style={{ padding: '1rem', color: 'var(--danger)', borderColor: 'var(--danger)' }}>
          {error}
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--surface-hover)' }}>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Nomor / Pratinjau</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Tahun & Semester</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Status</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Versi</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Item</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Diperbarui</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat data...</td>
                </tr>
              )}
              {!loading && list.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Belum ada SK-KBM yang sesuai filter.
                  </td>
                </tr>
              )}
              {!loading && list.map((sk) => (
                <tr key={sk.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <button
                      onClick={() => navigate(`/admin/sk-kbm/${sk.id}`)}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--primary)', fontWeight: '600', textAlign: 'left' }}
                    >
                      {sk.number || `Pratinjau: ${sk.previewNumber}`}
                    </button>
                    {sk.parentId && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Revisi dari SK #{sk.parentId}</div>
                    )}
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <div>{sk.academicYear || sk.tahunPelajaran?.nama || '-'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Semester {sk.semester || '-'} · SK {formatTanggal(sk.decreeDate)}
                    </div>
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}><SkKbmStatusBadge status={sk.status} /></td>
                  <td style={{ padding: '0.85rem 1rem' }}>v{sk.version}</td>
                  <td style={{ padding: '0.85rem 1rem' }}>{sk._count?.items ?? 0} item</td>
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{formatDateTime(sk.updatedAt)}</td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem' }} title="Buka" onClick={() => navigate(`/admin/sk-kbm/${sk.id}`)}>
                        <Eye size={16} />
                      </button>
                      {['FINAL', 'SUPERSEDED'].includes(sk.status) && (
                        <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem' }} title="Unduh PDF" onClick={() => handleDownload(sk)}>
                          <Download size={16} />
                        </button>
                      )}
                      {isAdmin && (
                        <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem' }} title="Salin sebagai draft" onClick={() => openClone(sk)}>
                          <Copy size={16} />
                        </button>
                      )}
                      {isAdmin && sk.status === 'DRAFT' && (
                        <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem', color: 'var(--danger)' }} title="Hapus draft" onClick={() => handleDelete(sk)}>
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <Modal title="Buat Draft SK-KBM" onClose={() => setShowCreate(false)} width="620px">
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tahun Pelajaran</label>
                <select
                  className="input"
                  required
                  value={form.tahunPelajaranId}
                  onChange={(e) => {
                    const tp = tahunPelajaran.find((t) => String(t.id) === e.target.value);
                    setForm({ ...form, tahunPelajaranId: e.target.value, semester: tp?.semester || form.semester });
                  }}
                >
                  <option value="">Pilih tahun pelajaran</option>
                  {tahunPelajaran.map((tp) => (
                    <option key={tp.id} value={tp.id}>{tp.nama}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Semester</label>
                <select
                  className="input"
                  required
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
                >
                  <option value="">Pilih semester</option>
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tanggal SK</label>
                <input type="date" className="input" value={form.decreeDate} onChange={(e) => setForm({ ...form, decreeDate: e.target.value })} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tanggal Berlaku</label>
                <input type="date" className="input" value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Jabatan Penandatangan</label>
                <input className="input" value={form.signatory.jabatan} onChange={(e) => setForm({ ...form, signatory: { ...form.signatory, jabatan: e.target.value } })} placeholder="Kepala Sekolah" />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Nama Penandatangan</label>
                <input className="input" value={form.signatory.nama} onChange={(e) => setForm({ ...form, signatory: { ...form.signatory, nama: e.target.value } })} placeholder="Nama kepala sekolah" />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>NIP Penandatangan</label>
                <input className="input" value={form.signatory.nip} onChange={(e) => setForm({ ...form, signatory: { ...form.signatory, nip: e.target.value } })} placeholder="NIP" />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tempat Penetapan</label>
                <input className="input" value={form.signatory.tempat} onChange={(e) => setForm({ ...form, signatory: { ...form.signatory, tempat: e.target.value } })} placeholder="Contoh: Indramayu" />
              </div>
            </div>
            {templates.length > 0 && (
              <div>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Template (opsional)</label>
                <select className="input" value={form.templateId} onChange={(e) => setForm({ ...form, templateId: e.target.value })}>
                  <option value="">Template bawaan</option>
                  {templates.filter((t) => t.active).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Catatan</label>
              <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Catatan tambahan (opsional)" />
            </div>
            {config && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Format nomor: <b>{config.numberFormat}</b> · Batas jam peringatan: <b>{config.maxTeachingHours} JP</b>
              </div>
            )}
            {formError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{formError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Batal</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Draft'}</button>
            </div>
          </form>
        </Modal>
      )}

      {cloneSource && (
        <Modal title="Salin SK-KBM sebagai Draft" onClose={() => setCloneSource(null)} width="440px">
          <form onSubmit={handleClone} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Item penugasan yang kelasnya sesuai dengan tahun pelajaran tujuan akan ikut disalin.
            </p>
            <div>
              <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tahun Pelajaran Tujuan</label>
              <select
                className="input"
                value={cloneForm.tahunPelajaranId}
                onChange={(e) => {
                  const tp = tahunPelajaran.find((t) => String(t.id) === e.target.value);
                  setCloneForm({ ...cloneForm, tahunPelajaranId: e.target.value, semester: tp?.semester || cloneForm.semester });
                }}
              >
                <option value="">Sama dengan sumber</option>
                {tahunPelajaran.map((tp) => (
                  <option key={tp.id} value={tp.id}>{tp.nama}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Semester Tujuan</label>
              <select className="input" value={cloneForm.semester} onChange={(e) => setCloneForm({ ...cloneForm, semester: e.target.value })}>
                <option value="">Sama dengan sumber</option>
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setCloneSource(null)}>Batal</button>
              <button type="submit" className="btn btn-primary" disabled={actionBusy}>{actionBusy ? 'Menyalin...' : 'Salin'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default SkKbmListScreen;
