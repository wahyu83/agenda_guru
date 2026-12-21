import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Download, Eye, ExternalLink } from 'lucide-react';
import { skRequest, skDownloadPdf, skPdfUrl, formatDateTime, formatTanggal } from '../../lib/skKbm';
import SkKbmStatusBadge from './SkKbmStatusBadge';

const SkKbmArsipScreen = () => {
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [tahunPelajaran, setTahunPelajaran] = useState([]);
  const [filters, setFilters] = useState({ tahunPelajaranId: '', search: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (f) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ status: 'FINAL,SUPERSEDED' });
      if (f.tahunPelajaranId) params.set('tahunPelajaranId', f.tahunPelajaranId);
      if (f.search) params.set('search', f.search);
      const data = await skRequest(`?${params.toString()}`);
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
    load(filters);
  }, [load, filters]);

  useEffect(() => {
    fetch('/api/admin/tahun-pelajaran')
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setTahunPelajaran(data); })
      .catch(() => {});
  }, []);

  const handleDownload = async (sk) => {
    try {
      const safe = String(sk.number || sk.id).replace(/[^a-zA-Z0-9._-]+/g, '-');
      await skDownloadPdf(sk.id, `SK-KBM-${safe}.pdf`);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/admin/sk-kbm')}>
            <ArrowLeft size={16} /> Kembali
          </button>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>Arsip SK-KBM</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Daftar SK final dan SK yang telah digantikan oleh revisi.</p>
          </div>
        </div>
        <button className="btn btn-secondary" onClick={() => load(filters)} disabled={loading}>
          <RefreshCw size={16} /> Muat Ulang
        </button>
      </div>

      <div className="card" style={{ padding: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Tahun Pelajaran</label>
          <select className="input" value={filters.tahunPelajaranId} onChange={(e) => setFilters({ ...filters, tahunPelajaranId: e.target.value })}>
            <option value="">Semua</option>
            {tahunPelajaran.map((tp) => <option key={tp.id} value={tp.id}>{tp.nama}</option>)}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: '500' }}>Pencarian</label>
          <input className="input" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Nomor, guru, mapel..." />
        </div>
      </div>

      {error && <div className="card" style={{ padding: '1rem', color: 'var(--danger)', borderColor: 'var(--danger)' }}>{error}</div>}

      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Nomor SK</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Tahun & Semester</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Status</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Versi</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600' }}>Finalisasi</th>
                <th style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat arsip...</td>
                </tr>
              )}
              {!loading && list.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada SK final yang diarsipkan.</td>
                </tr>
              )}
              {!loading && list.map((sk) => (
                <tr key={sk.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <button
                      onClick={() => navigate(`/admin/sk-kbm/${sk.id}`)}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--primary)', fontWeight: '600', textAlign: 'left' }}
                    >
                      {sk.number || '-'}
                    </button>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Tanggal SK: {formatTanggal(sk.decreeDate)}</div>
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <div>{sk.academicYear || sk.tahunPelajaran?.nama || '-'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Semester {sk.semester || '-'}</div>
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}><SkKbmStatusBadge status={sk.status} /></td>
                  <td style={{ padding: '0.85rem 1rem' }}>v{sk.version}</td>
                  <td style={{ padding: '0.85rem 1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{formatDateTime(sk.finalizedAt)}</td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem' }} title="Buka detail" onClick={() => navigate(`/admin/sk-kbm/${sk.id}`)}>
                        <Eye size={16} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem' }} title="Buka PDF" onClick={() => window.open(skPdfUrl(sk.id), '_blank', 'noopener,noreferrer')}>
                        <ExternalLink size={16} />
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '0.4rem 0.55rem' }} title="Unduh PDF" onClick={() => handleDownload(sk)}>
                        <Download size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SkKbmArsipScreen;
