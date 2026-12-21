import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Send, CheckCircle2, XCircle, Lock, FileText, Download, Printer,
  ExternalLink, Pencil, Trash2, Plus, RefreshCw, Copy, RotateCcw, Save, X,
  AlertTriangle
} from 'lucide-react';
import {
  skRequest, skDownloadPdf, skPdfUrl, formatDateTime, formatTanggal,
  toDateInput, ASSIGNMENT_TYPES, SK_KBM_EDITABLE, authHeaders
} from '../../lib/skKbm';
import SkKbmStatusBadge from './SkKbmStatusBadge';
import SkKbmDocument from './SkKbmDocument';
import Modal from './Modal';

const emptyItemForm = {
  teacherId: '', subjectId: '', rombelId: '',
  teachingHours: 2, assignmentType: 'Mengajar', notes: ''
};

const labelStyle = { display: 'block', marginBottom: '0.35rem', fontSize: '0.78rem', fontWeight: '500', color: 'var(--text-muted)' };
const sectionTitleStyle = { fontSize: '1rem', fontWeight: '700', marginBottom: '0.75rem' };

const SkKbmDetailScreen = () => {
  const navigate = useNavigate();
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('items');
  const [busy, setBusy] = useState(false);

  const [guruList, setGuruList] = useState([]);
  const [mapelList, setMapelList] = useState([]);
  const [kelasList, setKelasList] = useState([]);
  const [tahunPelajaran, setTahunPelajaran] = useState([]);
  const [templates, setTemplates] = useState([]);

  const [addForm, setAddForm] = useState(emptyItemForm);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    teacherId: '', subjectIds: [], rombelIds: [],
    teachingHours: 2, assignmentType: 'Mengajar', notes: ''
  });
  const [editingItem, setEditingItem] = useState(null);
  const [itemBusy, setItemBusy] = useState(false);

  const [showEditInfo, setShowEditInfo] = useState(false);
  const [infoForm, setInfoForm] = useState(null);
  const [infoError, setInfoError] = useState('');
  const [showApprove, setShowApprove] = useState(false);
  const [approveComment, setApproveComment] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [rejectComment, setRejectComment] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await skRequest(`/${id}/preview`);
      setData(res);
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/guru', { headers: authHeaders() }).then((r) => r.json()),
      fetch('/api/admin/mapel', { headers: authHeaders() }).then((r) => r.json()),
      fetch('/api/admin/kelas', { headers: authHeaders() }).then((r) => r.json()),
      fetch('/api/admin/tahun-pelajaran', { headers: authHeaders() }).then((r) => r.json())
    ])
      .then(([guru, mapel, kelas, tp]) => {
        if (Array.isArray(guru)) setGuruList(guru);
        if (Array.isArray(mapel)) setMapelList(mapel);
        if (Array.isArray(kelas)) setKelasList(kelas);
        if (Array.isArray(tp)) setTahunPelajaran(tp);
      })
      .catch(() => {});
    skRequest('/templates')
      .then((rows) => { if (Array.isArray(rows)) setTemplates(rows); })
      .catch(() => {});
  }, []);

  const kelasOptions = [...kelasList].sort((a, b) => {
    const aSame = data?.tahunPelajaranId && a.tahunPelajaranId === data.tahunPelajaranId ? 0 : 1;
    const bSame = data?.tahunPelajaranId && b.tahunPelajaranId === data.tahunPelajaranId ? 0 : 1;
    if (aSame !== bSame) return aSame - bSame;
    return String(a.nama || '').localeCompare(String(b.nama || ''), 'id', { sensitivity: 'base' });
  });

  const kelasLabel = (k) => {
    const bedaTp = data?.tahunPelajaranId && k.tahunPelajaranId !== data.tahunPelajaranId;
    const tpNama = k.tahunPelajaran?.nama;
    return bedaTp && tpNama ? `${k.nama} — ${tpNama}` : k.nama;
  };

  const runAction = async (fn) => {
    setBusy(true);
    setActionError('');
    try {
      return await fn();
    } catch (err) {
      setActionError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const reloadAfter = async (fn) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
      await load();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    setItemBusy(true);
    setActionError('');
    try {
      await skRequest(`/${id}/items`, {
        method: 'POST',
        body: {
          teacherId: Number(addForm.teacherId),
          subjectId: Number(addForm.subjectId),
          rombelId: Number(addForm.rombelId),
          teachingHours: Number(addForm.teachingHours),
          assignmentType: addForm.assignmentType,
          notes: addForm.notes
        }
      });
      setAddForm({ ...emptyItemForm, teacherId: addForm.teacherId, assignmentType: addForm.assignmentType, teachingHours: addForm.teachingHours });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setItemBusy(false);
    }
  };

  const handleBulkAdd = async (e) => {
    e.preventDefault();
    if (!bulkForm.teacherId || bulkForm.subjectIds.length === 0 || bulkForm.rombelIds.length === 0) {
      setActionError('Pilih guru, minimal satu mata pelajaran, dan minimal satu kelas.');
      return;
    }
    setItemBusy(true);
    setActionError('');
    try {
      const items = [];
      for (const subjectId of bulkForm.subjectIds) {
        for (const rombelId of bulkForm.rombelIds) {
          items.push({
            teacherId: Number(bulkForm.teacherId),
            subjectId: Number(subjectId),
            rombelId: Number(rombelId),
            teachingHours: Number(bulkForm.teachingHours),
            assignmentType: bulkForm.assignmentType,
            notes: bulkForm.notes
          });
        }
      }
      const res = await skRequest(`/${id}/items/bulk`, { method: 'POST', body: { items } });
      setBulkForm({ teacherId: bulkForm.teacherId, subjectIds: [], rombelIds: [], teachingHours: bulkForm.teachingHours, assignmentType: bulkForm.assignmentType, notes: '' });
      setShowBulk(false);
      await load();
      alert(`${res.count} item penugasan berhasil ditambahkan.`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setItemBusy(false);
    }
  };

  const toggleId = (list, value) => (
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
  );

  const startEditItem = (item) => {
    setEditingItem({
      id: item.id,
      teacherId: item.teacherId ?? '',
      subjectId: item.subjectId ?? '',
      rombelId: item.rombelId ?? '',
      teachingHours: item.teachingHours ?? 0,
      assignmentType: item.assignmentType || 'Mengajar',
      notes: item.notes || ''
    });
  };

  const saveEditItem = async () => {
    setItemBusy(true);
    setActionError('');
    try {
      await skRequest(`/${id}/items/${editingItem.id}`, {
        method: 'PATCH',
        body: {
          teacherId: Number(editingItem.teacherId),
          subjectId: Number(editingItem.subjectId),
          rombelId: Number(editingItem.rombelId),
          teachingHours: Number(editingItem.teachingHours),
          assignmentType: editingItem.assignmentType,
          notes: editingItem.notes
        }
      });
      setEditingItem(null);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setItemBusy(false);
    }
  };

  const deleteItem = async (item) => {
    if (!window.confirm(`Hapus penugasan ${item.teacherSnapshot?.nama || ''} - ${item.subjectSnapshot?.nama || ''} - ${item.rombelSnapshot?.nama || ''}?`)) return;
    setItemBusy(true);
    setActionError('');
    try {
      await skRequest(`/${id}/items/${item.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setItemBusy(false);
    }
  };

  const openEditInfo = () => {
    setInfoError('');
    setInfoForm({
      tahunPelajaranId: data.tahunPelajaranId ? String(data.tahunPelajaranId) : '',
      semester: data.semester || '',
      decreeDate: toDateInput(data.decreeDate),
      effectiveDate: toDateInput(data.effectiveDate),
      notes: data.notes || '',
      templateId: data.templateId ? String(data.templateId) : '',
      signatory: {
        jabatan: data.signatorySnapshot?.jabatan || 'Kepala Sekolah',
        nama: data.signatorySnapshot?.nama || '',
        nip: data.signatorySnapshot?.nip || '',
        tempat: data.signatorySnapshot?.tempat || ''
      }
    });
    setShowEditInfo(true);
  };

  const saveInfo = async (e) => {
    e.preventDefault();
    setInfoError('');
    setBusy(true);
    try {
      await skRequest(`/${id}`, {
        method: 'PATCH',
        body: {
          tahunPelajaranId: infoForm.tahunPelajaranId ? Number(infoForm.tahunPelajaranId) : undefined,
          semester: infoForm.semester,
          decreeDate: infoForm.decreeDate || null,
          effectiveDate: infoForm.effectiveDate || null,
          notes: infoForm.notes,
          templateId: infoForm.templateId ? Number(infoForm.templateId) : null,
          signatory: infoForm.signatory
        }
      });
      setShowEditInfo(false);
      await load();
    } catch (err) {
      setInfoError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = () => {
    if (!window.confirm('Submit draft SK-KBM ini untuk review?')) return;
    reloadAfter(() => skRequest(`/${id}/submit`, { method: 'POST', body: {} }));
  };

  const handleApprove = async () => {
    const ok = await runAction(() => skRequest(`/${id}/approve`, { method: 'POST', body: { comment: approveComment } }));
    if (ok) {
      setShowApprove(false);
      setApproveComment('');
      await load();
    }
  };

  const handleReject = async () => {
    if (!rejectComment.trim()) {
      setActionError('Catatan penolakan wajib diisi');
      return;
    }
    const ok = await runAction(() => skRequest(`/${id}/reject`, { method: 'POST', body: { comment: rejectComment } }));
    if (ok) {
      setShowReject(false);
      setRejectComment('');
      await load();
    }
  };

  const handleFinalize = () => {
    if (!window.confirm('Finalisasi SK-KBM? Nomor final akan ditetapkan, data dikunci, dan PDF dibuat.')) return;
    reloadAfter(() => skRequest(`/${id}/finalize`, { method: 'POST', body: {} }));
  };

  const handleRevise = async () => {
    if (!window.confirm('Buat revisi? Sistem akan membuat draft versi baru dari SK final ini.')) return;
    setBusy(true);
    setActionError('');
    try {
      const created = await skRequest(`/${id}/revise`, { method: 'POST', body: {} });
      navigate(`/admin/sk-kbm/${created.id}`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Hapus draft SK-KBM ini?')) return;
    setBusy(true);
    try {
      await skRequest(`/${id}`, { method: 'DELETE' });
      navigate('/admin/sk-kbm');
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    try {
      const safe = String(data.number || data.previewNumber || id).replace(/[^a-zA-Z0-9._-]+/g, '-');
      await skDownloadPdf(id, `SK-KBM-${safe}.pdf`);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleOpenPdf = () => {
    window.open(skPdfUrl(id), '_blank', 'noopener,noreferrer');
  };

  if (loading && !data) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat SK-KBM...</div>;
  }

  if (error || !data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <button className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('/admin/sk-kbm')}>
          <ArrowLeft size={16} /> Kembali
        </button>
        <div className="card" style={{ padding: '1.5rem', color: 'var(--danger)' }}>{error || 'SK-KBM tidak ditemukan'}</div>
      </div>
    );
  }

  const items = data.items || [];
  const isFinal = ['FINAL', 'SUPERSEDED'].includes(data.status);
  const isLocked = !SK_KBM_EDITABLE.includes(data.status);
  const editable = data.canEdit;

  const teacherSummary = data.teacherSummary || [];
  const classSummary = data.classSummary || [];
  const subjectSummary = data.subjectSummary || [];
  const assignmentSummary = data.assignmentSummary || [];
  const totalHours = data.recap?.totalHours ?? items.reduce((sum, it) => sum + (it.teachingHours || 0), 0);
  const mengajarHours = data.recap?.mengajarHours ?? items
    .filter((it) => String(it.assignmentType || 'Mengajar').toLowerCase() === 'mengajar')
    .reduce((sum, it) => sum + (it.teachingHours || 0), 0);
  const recap = {
    totalItems: data.recap?.totalItems ?? items.length,
    totalHours,
    mengajarHours,
    nonTeachingHours: data.recap?.nonTeachingHours ?? (totalHours - mengajarHours),
    teacherCount: data.recap?.teacherCount ?? teacherSummary.length,
    classCount: data.recap?.classCount ?? classSummary.length,
    subjectCount: data.recap?.subjectCount ?? subjectSummary.length
  };

  const kelasTpSk = data.tahunPelajaranId
    ? kelasList.filter((k) => k.tahunPelajaranId === data.tahunPelajaranId)
    : kelasList;
  const assignedClassIds = new Set(classSummary.map((c) => c.rombelId).filter((v) => v != null));
  const assignedClassNames = new Set(classSummary.map((c) => c.nama));
  const unassignedClasses = kelasTpSk.filter((k) => !(assignedClassIds.has(k.id) || assignedClassNames.has(k.nama)));
  const assignedTeacherIds = new Set(teacherSummary.map((t) => t.teacherId).filter((v) => v != null));
  const assignedTeacherNames = new Set(teacherSummary.map((t) => t.nama));
  const unassignedTeachers = guruList.filter((g) => !(assignedTeacherIds.has(g.id) || assignedTeacherNames.has(g.nama)));

  const tabButton = (key, label) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      style={{
        padding: '0.6rem 1rem',
        border: 'none',
        borderBottom: tab === key ? '2px solid var(--primary)' : '2px solid transparent',
        background: 'none',
        cursor: 'pointer',
        fontWeight: tab === key ? '700' : '500',
        color: tab === key ? 'var(--primary)' : 'var(--text-muted)'
      }}
    >
      {label}
    </button>
  );

  const actionLabels = {
    CREATE: 'Buat Draft', UPDATE: 'Ubah Info', DELETE: 'Hapus', SUBMIT: 'Submit',
    APPROVE: 'Setujui', REJECT: 'Tolak', FINALIZE: 'Finalisasi', REVISE: 'Revisi',
    CLONE: 'Salin', ITEM_CREATE: 'Tambah Item', ITEM_BULK_CREATE: 'Tambah Item Massal',
    ITEM_UPDATE: 'Ubah Item', ITEM_DELETE: 'Hapus Item'
  };

  const renderField = (label, control) => (
    <div>
      <label style={labelStyle}>{label}</label>
      {control}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/admin/sk-kbm')}>
            <ArrowLeft size={16} /> Kembali
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.35rem', fontWeight: 'bold' }}>
                {data.number || `Pratinjau: ${data.previewNumber}`}
              </h1>
              <SkKbmStatusBadge status={data.status} />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>v{data.version}</span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {data.academicYear || data.tahunPelajaran?.nama || '-'} · Semester {data.semester || '-'}
              {data.parentId ? ` · Revisi dari SK #${data.parentId}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {editable && (
            <button className="btn btn-secondary" onClick={openEditInfo} disabled={busy}>
              <Pencil size={16} /> Edit Info
            </button>
          )}
          {data.canSubmit && (
            <button className="btn btn-primary" onClick={handleSubmit} disabled={busy || items.length === 0} title={items.length === 0 ? 'Tambahkan item penugasan terlebih dahulu' : ''}>
              <Send size={16} /> Submit
            </button>
          )}
          {data.canApprove && (
            <button className="btn btn-primary" onClick={() => { setActionError(''); setShowApprove(true); }} disabled={busy}>
              <CheckCircle2 size={16} /> Setujui
            </button>
          )}
          {data.canReject && (
            <button className="btn btn-secondary" style={{ color: 'var(--danger)' }} onClick={() => { setActionError(''); setShowReject(true); }} disabled={busy}>
              <XCircle size={16} /> Tolak
            </button>
          )}
          {data.canFinalize && (
            <button className="btn btn-primary" onClick={handleFinalize} disabled={busy}>
              <Lock size={16} /> Finalisasi
            </button>
          )}
          {data.canRevise && (
            <button className="btn btn-secondary" onClick={handleRevise} disabled={busy}>
              <RotateCcw size={16} /> Revisi
            </button>
          )}
          <button className="btn btn-secondary" onClick={handleOpenPdf} title="Buka PDF di tab baru">
            <ExternalLink size={16} /> Buka PDF
          </button>
          <button className="btn btn-secondary" onClick={handleDownload}>
            <Download size={16} /> {isFinal ? 'Unduh PDF' : 'Unduh Pratinjau'}
          </button>
          {data.canDelete && (
            <button className="btn btn-secondary" style={{ color: 'var(--danger)' }} onClick={handleDelete} disabled={busy}>
              <Trash2 size={16} /> Hapus
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="card" style={{ padding: '0.85rem 1rem', color: 'var(--danger)', borderColor: 'var(--danger)', backgroundColor: 'rgba(239, 68, 68, 0.05)' }}>
          {actionError}
        </div>
      )}

      {data.warnings && data.warnings.length > 0 && (
        <div className="card" style={{ padding: '0.85rem 1rem', color: 'var(--warning)', borderColor: 'var(--warning)', backgroundColor: 'rgba(245, 158, 11, 0.08)' }}>
          <b>Peringatan beban jam:</b>
          <ul style={{ margin: '0.35rem 0 0 1.1rem' }}>
            {data.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
          </ul>
        </div>
      )}

      {data.status === 'REJECTED' && data.approvalLogs?.length > 0 && (
        <div className="card" style={{ padding: '0.85rem 1rem', color: 'var(--danger)', borderColor: 'var(--danger)' }}>
          <b>Ditolak:</b> {data.approvalLogs.find((l) => l.action === 'REJECT')?.comment || '-'}
        </div>
      )}

      <div className="card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem', fontSize: '0.875rem' }}>
          <div>
            <div style={labelStyle}>Tanggal SK</div>
            <div>{formatTanggal(data.decreeDate)}</div>
          </div>
          <div>
            <div style={labelStyle}>Tanggal Berlaku</div>
            <div>{formatTanggal(data.effectiveDate)}</div>
          </div>
          <div>
            <div style={labelStyle}>Penandatangan</div>
            <div>{data.signatorySnapshot?.jabatan || '-'}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {data.signatorySnapshot?.nama || '-'}{data.signatorySnapshot?.nip ? ` · NIP. ${data.signatorySnapshot.nip}` : ''}
            </div>
          </div>
          <div>
            <div style={labelStyle}>Dibuat Oleh</div>
            <div>{data.createdBy?.nama || '-'}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{formatDateTime(data.createdAt)}</div>
          </div>
          <div>
            <div style={labelStyle}>Disetujui Oleh</div>
            <div>{data.approvedBy?.nama || '-'}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{formatDateTime(data.approvedAt)}</div>
          </div>
          <div>
            <div style={labelStyle}>Finalisasi</div>
            <div>{formatDateTime(data.finalizedAt)}</div>
            {data.status === 'SUPERSEDED' && <div style={{ fontSize: '0.8rem', color: 'var(--warning)' }}>Digantikan SK #{data.supersededById}</div>}
          </div>
          {data.notes && (
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={labelStyle}>Catatan</div>
              <div>{data.notes}</div>
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: '0 1rem' }}>
        <div style={{ display: 'flex', gap: '0.25rem', borderBottom: '1px solid var(--border-color)', marginBottom: '1rem', flexWrap: 'wrap' }}>
          {tabButton('items', `Rincian Penugasan (${items.length})`)}
          {tabButton('recap', 'Rekap & Ringkasan')}
          {tabButton('preview', 'Pratinjau Dokumen')}
          {tabButton('history', 'Riwayat & Log')}
        </div>

        {tab === 'items' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '1.25rem' }}>
            {teacherSummary.length > 0 && (
              <div>
                <h3 style={sectionTitleStyle}>Total Jam per Guru</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.6rem' }}>
                  {teacherSummary.map((t) => (
                    <div key={t.teacherId ?? t.nama} style={{
                      padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-md)',
                      border: `1px solid ${t.exceeds ? 'var(--warning)' : 'var(--border-color)'}`,
                      backgroundColor: t.exceeds ? 'rgba(245, 158, 11, 0.08)' : 'var(--surface-color)'
                    }}>
                      <div style={{ fontWeight: '600', fontSize: '0.875rem' }}>{t.nama}</div>
                      <div style={{ fontSize: '0.78rem', color: t.exceeds ? 'var(--warning)' : 'var(--text-muted)' }}>
                        {t.nip ? `NIP. ${t.nip} · ` : ''}<b>{t.totalHours} JP</b>
                        {t.exceeds ? ` (batas ${data.maxTeachingHours} JP)` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {classSummary.length > 0 && (
              <div>
                <h3 style={sectionTitleStyle}>Total Jam per Kelas</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.6rem' }}>
                  {classSummary.map((c) => (
                    <div key={c.rombelId ?? c.nama} style={{
                      padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'var(--surface-color)'
                    }}>
                      <div style={{ fontWeight: '600', fontSize: '0.875rem' }}>{c.nama}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        <b>{c.totalHours} JP</b> · {c.subjectCount} mapel · {c.teacherCount} guru
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {editable && (
              <div style={{ padding: '1rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h3 style={{ ...sectionTitleStyle, marginBottom: 0 }}>Tambah Item Penugasan</h3>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowBulk((v) => !v)}>
                    <Copy size={16} /> {showBulk ? 'Tutup Input Massal' : 'Input Massal'}
                  </button>
                </div>

                <form onSubmit={handleAddItem} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
                  {renderField('Guru', (
                    <select className="input" required value={addForm.teacherId} onChange={(e) => setAddForm({ ...addForm, teacherId: e.target.value })}>
                      <option value="">Pilih guru</option>
                      {guruList.map((g) => <option key={g.id} value={g.id}>{g.nama}{g.nip && g.nip !== '-' ? ` (${g.nip})` : ''}</option>)}
                    </select>
                  ))}
                  {renderField('Mata Pelajaran', (
                    <select className="input" required value={addForm.subjectId} onChange={(e) => setAddForm({ ...addForm, subjectId: e.target.value })}>
                      <option value="">Pilih mapel</option>
                      {mapelList.map((m) => <option key={m.id} value={m.id}>{m.nama}</option>)}
                    </select>
                  ))}
                  {renderField('Rombel / Kelas', (
                    <select className="input" required value={addForm.rombelId} onChange={(e) => setAddForm({ ...addForm, rombelId: e.target.value })}>
                      <option value="">Pilih kelas</option>
                      {kelasOptions.map((k) => <option key={k.id} value={k.id}>{kelasLabel(k)}</option>)}
                    </select>
                  ))}
                  {renderField('Jumlah Jam', (
                    <input type="number" min={0} className="input" required value={addForm.teachingHours} onChange={(e) => setAddForm({ ...addForm, teachingHours: e.target.value })} />
                  ))}
                  {renderField('Jenis Penugasan', (
                    <select className="input" value={addForm.assignmentType} onChange={(e) => setAddForm({ ...addForm, assignmentType: e.target.value })}>
                      {ASSIGNMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  ))}
                  {renderField('Keterangan', (
                    <input className="input" value={addForm.notes} onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })} placeholder="Opsional" />
                  ))}
                  <div>
                    <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={itemBusy}>
                      <Plus size={16} /> Tambah
                    </button>
                  </div>
                </form>

                {showBulk && (
                  <form onSubmit={handleBulkAdd} style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Menambahkan beberapa mata pelajaran dan/atau kelas untuk satu guru sekaligus.
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                      {renderField('Guru', (
                        <select className="input" required value={bulkForm.teacherId} onChange={(e) => setBulkForm({ ...bulkForm, teacherId: e.target.value })}>
                          <option value="">Pilih guru</option>
                          {guruList.map((g) => <option key={g.id} value={g.id}>{g.nama}</option>)}
                        </select>
                      ))}
                      {renderField('Jumlah Jam per Item', (
                        <input type="number" min={0} className="input" value={bulkForm.teachingHours} onChange={(e) => setBulkForm({ ...bulkForm, teachingHours: e.target.value })} />
                      ))}
                      {renderField('Jenis Penugasan', (
                        <select className="input" value={bulkForm.assignmentType} onChange={(e) => setBulkForm({ ...bulkForm, assignmentType: e.target.value })}>
                          {ASSIGNMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      ))}
                      {renderField('Keterangan', (
                        <input className="input" value={bulkForm.notes} onChange={(e) => setBulkForm({ ...bulkForm, notes: e.target.value })} placeholder="Opsional" />
                      ))}
                    </div>
                    <div>
                      <div style={labelStyle}>Mata Pelajaran (pilih satu atau lebih)</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {mapelList.map((m) => (
                          <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.6rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', cursor: 'pointer' }}>
                            <input type="checkbox" checked={bulkForm.subjectIds.includes(m.id)} onChange={() => setBulkForm({ ...bulkForm, subjectIds: toggleId(bulkForm.subjectIds, m.id) })} />
                            {m.nama}
                          </label>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div style={labelStyle}>Rombel / Kelas (pilih satu atau lebih)</div>
                      {kelasOptions.length === 0 ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--warning)' }}>
                          Belum ada data kelas. Tambahkan kelas di menu Data Kelas terlebih dahulu.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                          {kelasOptions.map((k) => (
                            <label key={k.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.6rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', cursor: 'pointer' }}>
                              <input type="checkbox" checked={bulkForm.rombelIds.includes(k.id)} onChange={() => setBulkForm({ ...bulkForm, rombelIds: toggleId(bulkForm.rombelIds, k.id) })} />
                              {kelasLabel(k)}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn btn-primary" disabled={itemBusy}>
                        <Plus size={16} /> Tambah {bulkForm.subjectIds.length * bulkForm.rombelIds.length || ''} Penugasan
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div>
              <h3 style={sectionTitleStyle}>Daftar Penugasan</h3>
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>No</th>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>Guru</th>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>Mapel</th>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>Kelas</th>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>JP</th>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>Jenis</th>
                      <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>Keterangan</th>
                      {editable && <th style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={editable ? 8 : 7} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                          Belum ada item penugasan.
                        </td>
                      </tr>
                    )}
                    {items.map((item, idx) => {
                      const isEditing = editingItem && editingItem.id === item.id;
                      if (isEditing) {
                        return (
                          <tr key={item.id} style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--primary-light)' }}>
                            <td style={{ padding: '0.5rem' }}>{idx + 1}</td>
                            <td style={{ padding: '0.5rem' }}>
                              <select className="input" value={editingItem.teacherId} onChange={(e) => setEditingItem({ ...editingItem, teacherId: e.target.value })}>
                                {guruList.map((g) => <option key={g.id} value={g.id}>{g.nama}</option>)}
                              </select>
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <select className="input" value={editingItem.subjectId} onChange={(e) => setEditingItem({ ...editingItem, subjectId: e.target.value })}>
                                {mapelList.map((m) => <option key={m.id} value={m.id}>{m.nama}</option>)}
                              </select>
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <select className="input" value={editingItem.rombelId} onChange={(e) => setEditingItem({ ...editingItem, rombelId: e.target.value })}>
                                {kelasOptions.map((k) => <option key={k.id} value={k.id}>{kelasLabel(k)}</option>)}
                              </select>
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <input type="number" min={0} className="input" style={{ width: '64px' }} value={editingItem.teachingHours} onChange={(e) => setEditingItem({ ...editingItem, teachingHours: e.target.value })} />
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <select className="input" value={editingItem.assignmentType} onChange={(e) => setEditingItem({ ...editingItem, assignmentType: e.target.value })}>
                                {ASSIGNMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                              </select>
                            </td>
                            <td style={{ padding: '0.5rem' }}>
                              <input className="input" value={editingItem.notes} onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })} />
                            </td>
                            <td style={{ padding: '0.5rem', whiteSpace: 'nowrap' }}>
                              <button className="btn btn-primary" style={{ padding: '0.35rem 0.5rem' }} onClick={saveEditItem} disabled={itemBusy} title="Simpan"><Save size={15} /></button>{' '}
                              <button className="btn btn-secondary" style={{ padding: '0.35rem 0.5rem' }} onClick={() => setEditingItem(null)} title="Batal"><X size={15} /></button>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={item.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.65rem 0.75rem' }}>{idx + 1}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <div style={{ fontWeight: '500' }}>{item.teacherSnapshot?.nama || item.teacher?.nama || '-'}</div>
                            {(item.teacherSnapshot?.nip || item.teacher?.nip) && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>NIP. {item.teacherSnapshot?.nip || item.teacher?.nip}</div>
                            )}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>{item.subjectSnapshot?.nama || item.subject?.nama || '-'}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>{item.rombelSnapshot?.nama || item.rombel?.nama || '-'}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>{item.teachingHours} JP</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>{item.assignmentType}</td>
                          <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)' }}>{item.notes || '-'}</td>
                          {editable && (
                            <td style={{ padding: '0.65rem 0.75rem', whiteSpace: 'nowrap', textAlign: 'right' }}>
                              <button className="btn btn-secondary" style={{ padding: '0.35rem 0.5rem' }} onClick={() => startEditItem(item)} title="Edit"><Pencil size={15} /></button>{' '}
                              <button className="btn btn-secondary" style={{ padding: '0.35rem 0.5rem', color: 'var(--danger)' }} onClick={() => deleteItem(item)} title="Hapus"><Trash2 size={15} /></button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {isLocked && (
                <div style={{ marginTop: '0.6rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {isFinal
                    ? 'SK ini sudah final dan dikunci. Gunakan tombol Revisi untuk membuat versi baru.'
                    : 'Item penugasan tidak dapat diubah pada status ini.'}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'recap' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '1.25rem' }}>
            {items.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                Belum ada item penugasan untuk direkap.
              </div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                  {[
                    { label: 'Total Penugasan', value: recap.totalItems, sub: 'item' },
                    { label: 'Total Jam', value: `${recap.totalHours} JP`, sub: `Mengajar ${recap.mengajarHours} JP · Non-mengajar ${recap.nonTeachingHours} JP` },
                    { label: 'Guru Mengajar', value: recap.teacherCount, sub: 'guru terlibat' },
                    { label: 'Kelas', value: recap.classCount, sub: 'kelas terlibat' },
                    { label: 'Mata Pelajaran', value: recap.subjectCount, sub: 'mapel terlibat' }
                  ].map((s) => (
                    <div key={s.label} className="card" style={{ padding: '0.9rem 1rem' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500' }}>{s.label}</div>
                      <div style={{ fontSize: '1.35rem', fontWeight: '700', color: 'var(--text-main)', margin: '0.15rem 0' }}>{s.value}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.sub}</div>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 style={sectionTitleStyle}>Rekap Jumlah Jam per Kelas</h3>
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Kelas</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Mapel</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Guru Pengajar</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Total JP</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Rincian Mapel (JP)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classSummary.map((c) => (
                          <tr key={c.rombelId ?? c.nama} style={{ borderBottom: '1px solid var(--border-color)', verticalAlign: 'top' }}>
                            <td style={{ padding: '0.6rem 0.75rem', fontWeight: '600' }}>{c.nama}</td>
                            <td style={{ padding: '0.6rem 0.75rem' }}>
                              {c.subjectCount}
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {c.subjects.map((s) => s.nama).join(', ')}
                              </div>
                            </td>
                            <td style={{ padding: '0.6rem 0.75rem' }}>
                              {c.teacherCount}
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {c.teachers.map((t) => t.nama).join(', ')}
                              </div>
                            </td>
                            <td style={{ padding: '0.6rem 0.75rem', fontWeight: '600' }}>{c.totalHours} JP</td>
                            <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {c.subjects.map((s) => `${s.nama}: ${s.totalHours} JP`).join(' · ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 style={sectionTitleStyle}>Rekap Beban Mengajar Guru</h3>
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Guru</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Mapel</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Kelas</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Jumlah Penugasan</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Total JP</th>
                          <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teacherSummary.map((t) => {
                          const mapelSet = new Set((t.items || []).map((i) => i.subject).filter(Boolean));
                          const kelasSet = new Set((t.items || []).map((i) => i.rombel).filter(Boolean));
                          return (
                            <tr key={t.teacherId ?? t.nama} style={{ borderBottom: '1px solid var(--border-color)', verticalAlign: 'top', backgroundColor: t.exceeds ? 'rgba(245, 158, 11, 0.06)' : 'transparent' }}>
                              <td style={{ padding: '0.6rem 0.75rem' }}>
                                <div style={{ fontWeight: '600' }}>{t.nama}</div>
                                {t.nip && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>NIP. {t.nip}</div>}
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>{mapelSet.size}</td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>{kelasSet.size}</td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>{(t.items || []).length}</td>
                              <td style={{ padding: '0.6rem 0.75rem', fontWeight: '600' }}>{t.totalHours} JP</td>
                              <td style={{ padding: '0.6rem 0.75rem', color: t.exceeds ? 'var(--warning)' : 'var(--success)' }}>
                                {t.exceeds ? `Melebihi batas ${data.maxTeachingHours} JP` : 'Normal'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                  <div>
                    <h3 style={sectionTitleStyle}>Rekap per Mata Pelajaran</h3>
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Mapel</th>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Guru</th>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Kelas</th>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Total JP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {subjectSummary.map((m) => (
                            <tr key={m.subjectId ?? m.nama} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '0.6rem 0.75rem', fontWeight: '500' }}>{m.nama}</td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>{m.teacherCount}</td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>{m.classCount}</td>
                              <td style={{ padding: '0.6rem 0.75rem', fontWeight: '600' }}>{m.totalHours} JP</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h3 style={sectionTitleStyle}>Rekap per Jenis Penugasan</h3>
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Jenis</th>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Jumlah Item</th>
                            <th style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>Total JP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {assignmentSummary.map((a) => (
                            <tr key={a.type} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '0.6rem 0.75rem', fontWeight: '500' }}>{a.type}</td>
                              <td style={{ padding: '0.6rem 0.75rem' }}>{a.count}</td>
                              <td style={{ padding: '0.6rem 0.75rem', fontWeight: '600' }}>{a.totalHours} JP</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {(data.warnings?.length > 0 || unassignedClasses.length > 0 || unassignedTeachers.length > 0) && (
                  <div className="card" style={{ padding: '1rem', borderColor: 'var(--warning)', backgroundColor: 'rgba(245, 158, 11, 0.06)' }}>
                    <h3 style={{ ...sectionTitleStyle, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <AlertTriangle size={17} style={{ color: 'var(--warning)' }} /> Perlu Diperhatikan
                    </h3>
                    <ul style={{ margin: '0 0 0 1.1rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.83rem' }}>
                      {(data.warnings || []).map((w, idx) => (
                        <li key={`w-${idx}`}>{w}</li>
                      ))}
                      {unassignedClasses.length > 0 && (
                        <li>Kelas pada tahun pelajaran ini belum memiliki penugasan: {unassignedClasses.map((k) => k.nama).join(', ')}</li>
                      )}
                      {unassignedTeachers.length > 0 && (
                        <li>Guru/staf belum memiliki penugasan di SK ini: {unassignedTeachers.map((g) => g.nama).join(', ')}</li>
                      )}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'preview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '1.25rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button className="btn btn-secondary" onClick={() => window.print()}>
                <Printer size={16} /> Cetak
              </button>
              <button className="btn btn-secondary" onClick={handleOpenPdf}>
                <ExternalLink size={16} /> Buka PDF
              </button>
              <button className="btn btn-secondary" onClick={handleDownload}>
                <Download size={16} /> {isFinal ? 'Unduh PDF' : 'Unduh Pratinjau'}
              </button>
              {data.status === 'FINAL' && (
                <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <FileText size={15} style={{ marginRight: '0.3rem' }} /> Pratinjau ini menggunakan snapshot data final.
                </span>
              )}
            </div>
            <div style={{ overflowX: 'auto', padding: '0.5rem 0' }}>
              <SkKbmDocument doc={data.document} isFinal={data.isFinalDocument} />
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '1.25rem' }}>
            <div>
              <h3 style={sectionTitleStyle}>Riwayat Approval</h3>
              {(!data.approvalLogs || data.approvalLogs.length === 0) ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Belum ada riwayat.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {data.approvalLogs.map((log) => (
                    <div key={log.id} style={{ padding: '0.65rem 0.85rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--surface-color)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <div style={{ fontWeight: '600' }}>{actionLabels[log.action] || log.action}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatDateTime(log.createdAt)}</div>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Oleh: {log.actor?.nama || '-'}</div>
                      {log.comment && <div style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>“{log.comment}”</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 style={sectionTitleStyle}>Audit Log</h3>
              {(!data.auditLogs || data.auditLogs.length === 0) ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Belum ada audit log.</div>
              ) : (
                <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ backgroundColor: 'var(--surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Waktu</th>
                        <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Aksi</th>
                        <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Pelaku</th>
                        <th style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)' }}>Data</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.auditLogs.map((log) => (
                        <tr key={log.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.55rem 0.75rem', whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</td>
                          <td style={{ padding: '0.55rem 0.75rem' }}>{actionLabels[log.action] || log.action}</td>
                          <td style={{ padding: '0.55rem 0.75rem' }}>{log.actor?.nama || '-'}</td>
                          <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-muted)', wordBreak: 'break-word', maxWidth: '360px' }}>
                            {log.afterData ? JSON.stringify(log.afterData).slice(0, 180) : (log.beforeData ? JSON.stringify(log.beforeData).slice(0, 180) : '-')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showEditInfo && infoForm && (
        <Modal title="Edit Informasi SK-KBM" onClose={() => setShowEditInfo(false)} width="620px">
          <form onSubmit={saveInfo} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              {renderField('Tahun Pelajaran', (
                <select
                  className="input"
                  value={infoForm.tahunPelajaranId}
                  onChange={(e) => {
                    const tp = tahunPelajaran.find((t) => String(t.id) === e.target.value);
                    setInfoForm({ ...infoForm, tahunPelajaranId: e.target.value, semester: tp?.semester || infoForm.semester });
                  }}
                >
                  <option value="">-</option>
                  {tahunPelajaran.map((tp) => <option key={tp.id} value={tp.id}>{tp.nama}</option>)}
                </select>
              ))}
              {renderField('Semester', (
                <select className="input" value={infoForm.semester} onChange={(e) => setInfoForm({ ...infoForm, semester: e.target.value })}>
                  <option value="">-</option>
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              ))}
              {renderField('Tanggal SK', (
                <input type="date" className="input" value={infoForm.decreeDate} onChange={(e) => setInfoForm({ ...infoForm, decreeDate: e.target.value })} />
              ))}
              {renderField('Tanggal Berlaku', (
                <input type="date" className="input" value={infoForm.effectiveDate} onChange={(e) => setInfoForm({ ...infoForm, effectiveDate: e.target.value })} />
              ))}
              {renderField('Jabatan Penandatangan', (
                <input className="input" value={infoForm.signatory.jabatan} onChange={(e) => setInfoForm({ ...infoForm, signatory: { ...infoForm.signatory, jabatan: e.target.value } })} />
              ))}
              {renderField('Nama Penandatangan', (
                <input className="input" value={infoForm.signatory.nama} onChange={(e) => setInfoForm({ ...infoForm, signatory: { ...infoForm.signatory, nama: e.target.value } })} />
              ))}
              {renderField('NIP Penandatangan', (
                <input className="input" value={infoForm.signatory.nip} onChange={(e) => setInfoForm({ ...infoForm, signatory: { ...infoForm.signatory, nip: e.target.value } })} />
              ))}
              {renderField('Tempat Penetapan', (
                <input className="input" value={infoForm.signatory.tempat} onChange={(e) => setInfoForm({ ...infoForm, signatory: { ...infoForm.signatory, tempat: e.target.value } })} />
              ))}
            </div>
            {templates.length > 0 && renderField('Template', (
              <select className="input" value={infoForm.templateId} onChange={(e) => setInfoForm({ ...infoForm, templateId: e.target.value })}>
                <option value="">Template bawaan</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.active ? '' : ' (nonaktif)'}</option>)}
              </select>
            ))}
            {renderField('Catatan', (
              <textarea className="input" rows={2} value={infoForm.notes} onChange={(e) => setInfoForm({ ...infoForm, notes: e.target.value })} />
            ))}
            {infoError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{infoError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowEditInfo(false)}>Batal</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </form>
        </Modal>
      )}

      {showApprove && (
        <Modal title="Setujui SK-KBM" onClose={() => setShowApprove(false)} width="440px">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label style={labelStyle}>Catatan (opsional)</label>
              <textarea className="input" rows={3} value={approveComment} onChange={(e) => setApproveComment(e.target.value)} placeholder="Catatan persetujuan" />
            </div>
            {actionError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{actionError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowApprove(false)}>Batal</button>
              <button type="button" className="btn btn-primary" onClick={handleApprove} disabled={busy}>{busy ? 'Memproses...' : 'Setujui'}</button>
            </div>
          </div>
        </Modal>
      )}

      {showReject && (
        <Modal title="Tolak SK-KBM" onClose={() => setShowReject(false)} width="440px">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label style={labelStyle}>Catatan penolakan (wajib)</label>
              <textarea className="input" rows={3} value={rejectComment} onChange={(e) => setRejectComment(e.target.value)} placeholder="Alasan penolakan" />
            </div>
            {actionError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{actionError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowReject(false)}>Batal</button>
              <button type="button" className="btn btn-primary" style={{ backgroundColor: 'var(--danger)' }} onClick={handleReject} disabled={busy}>{busy ? 'Memproses...' : 'Tolak'}</button>
            </div>
          </div>
        </Modal>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-secondary" onClick={load} disabled={loading || busy}>
          <RefreshCw size={15} /> Muat Ulang
        </button>
      </div>
    </div>
  );
};

export default SkKbmDetailScreen;
