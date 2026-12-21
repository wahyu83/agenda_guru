import { API_BASE } from './store';

export const SK_KBM_STATUS = {
  DRAFT: { label: 'Draft', color: 'var(--text-muted)', bg: 'var(--surface-hover)' },
  SUBMITTED: { label: 'Diajukan', color: 'var(--info)', bg: 'rgba(59, 130, 246, 0.12)' },
  REVIEW: { label: 'Review', color: 'var(--info)', bg: 'rgba(59, 130, 246, 0.12)' },
  APPROVED: { label: 'Disetujui', color: 'var(--secondary)', bg: 'rgba(16, 185, 129, 0.12)' },
  REJECTED: { label: 'Ditolak', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.12)' },
  FINAL: { label: 'Final', color: 'var(--primary)', bg: 'var(--primary-light)' },
  SUPERSEDED: { label: 'Digantikan', color: 'var(--warning)', bg: 'rgba(245, 158, 11, 0.12)' },
  CANCELLED: { label: 'Dibatalkan', color: 'var(--text-muted)', bg: 'var(--surface-hover)' }
};

export const SK_KBM_EDITABLE = ['DRAFT', 'REJECTED'];

export const ASSIGNMENT_TYPES = [
  'Mengajar',
  'Tugas Tambahan',
  'Kokurikuler',
  'Ekstrakurikuler',
  'Lainnya'
];

export function authHeaders(extra = {}) {
  const token = localStorage.getItem('token');
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export async function skRequest(path, { method = 'GET', body } = {}) {
  const hasBody = body !== undefined;
  const res = await fetch(`${API_BASE}/sk-kbm${path}`, {
    method,
    headers: authHeaders(hasBody ? { 'Content-Type': 'application/json' } : {}),
    body: hasBody ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Permintaan gagal (${res.status})`);
    err.status = res.status;
    err.details = data && data.details;
    throw err;
  }
  return data;
}

export async function skDownloadPdf(id, filename) {
  const res = await fetch(`${API_BASE}/sk-kbm/${id}/pdf`, { headers: authHeaders() });
  if (!res.ok) {
    let message = 'Gagal mengunduh PDF';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `SK-KBM-${id}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function skPdfUrl(id) {
  const token = localStorage.getItem('token');
  return `${API_BASE}/sk-kbm/${id}/pdf${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

export function formatTanggal(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

export function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
