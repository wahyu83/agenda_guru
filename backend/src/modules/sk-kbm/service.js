const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const prisma = require('../../db');
const { buildPdfBuffer } = require('./pdf');

const UPLOAD_DIR = path.join(__dirname, '..', '..', '..', 'uploads');
const PDF_DIR = path.join(UPLOAD_DIR, 'sk-kbm');

const STATUSES = ['DRAFT', 'SUBMITTED', 'REVIEW', 'APPROVED', 'REJECTED', 'FINAL', 'SUPERSEDED', 'CANCELLED'];
const EDITABLE_STATUSES = ['DRAFT', 'REJECTED'];
const TEACHER_ROLES = ['guru', 'guru_piket', 'guru_bk', 'petugas_absensi', 'kepala_sekolah'];
const ADMIN_ROLES = ['admin'];
const APPROVER_ROLES = ['admin', 'kepala_sekolah'];

class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function isAdmin(user) {
  return user && ADMIN_ROLES.includes(user.role);
}

function isApprover(user) {
  return user && APPROVER_ROLES.includes(user.role);
}

function isGuru(user) {
  return user && user.role === 'guru';
}

function isEditable(sk) {
  return EDITABLE_STATUSES.includes(sk.status);
}

function extractAcademicYear(nama) {
  const m = String(nama || '').match(/(\d{4})\s*\/\s*(\d{4})/);
  return m ? `${m[1]}/${m[2]}` : String(nama || '');
}

function parseDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new AppError(400, 'Format tanggal tidak valid');
  return d;
}

function parseId(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new AppError(400, `${label} tidak valid`);
  return n;
}

function normalizeSignatory(input, config, existing) {
  const src = input && typeof input === 'object' ? input : {};
  const pick = (...values) => {
    for (const v of values) {
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    }
    return '';
  };
  return {
    jabatan: pick(src.jabatan, existing?.jabatan, config?.defaultSignatoryJabatan, 'Kepala Sekolah'),
    nama: pick(src.nama, existing?.nama, config?.defaultSignatoryNama),
    nip: pick(src.nip, existing?.nip, config?.defaultSignatoryNip),
    tempat: pick(src.tempat, existing?.tempat)
  };
}

async function getConfig() {
  let config = await prisma.skKbmConfig.findUnique({ where: { id: 1 } });
  if (!config) {
    config = await prisma.skKbmConfig.create({ data: { id: 1 } });
  }
  return config;
}

async function audit(client, { skKbmId, entityId, actorId, action, beforeData, afterData }) {
  const data = { skKbmId: skKbmId ?? null, entityId: entityId ?? null, actorId: actorId ?? null, action };
  if (beforeData !== undefined && beforeData !== null) data.beforeData = beforeData;
  if (afterData !== undefined && afterData !== null) data.afterData = afterData;
  return client.skKbmAuditLog.create({ data });
}

function scopeKeyFor(sk) {
  return `${sk.schoolId || 'default'}:${sk.tahunPelajaranId ?? 0}:${sk.semester || '-'}`;
}

function formatNumber(seq, sk, config) {
  const fmt = config?.numberFormat || '{seq}/{kode_unit}/SK-KBM/{semester}/{tahun}';
  return fmt
    .replace(/\{seq\}/g, String(seq).padStart(3, '0'))
    .replace(/\{kode_unit\}/g, config?.unitCode || '')
    .replace(/\{semester\}/g, sk.semester || '')
    .replace(/\{tahun_ajaran\}/g, sk.academicYear || '')
    .replace(/\{tahun\}/g, sk.academicYear || '');
}

async function previewNumber(sk, config) {
  if (sk.number) return sk.number;
  const seq = await prisma.skKbmNumberSequence.findUnique({ where: { scopeKey: scopeKeyFor(sk) } });
  return formatNumber((seq?.lastNumber || 0) + 1, sk, config);
}

function buildTeacherSummary(items, maxHours) {
  const map = new Map();
  for (const item of items || []) {
    const teacher = item.teacherSnapshot || {};
    const key = item.teacherId != null ? `id-${item.teacherId}` : `snap-${teacher.nama || item.id}`;
    if (!map.has(key)) {
      map.set(key, {
        teacherId: item.teacherId ?? null,
        nama: teacher.nama || '-',
        nip: teacher.nip || '',
        totalHours: 0,
        items: []
      });
    }
    const group = map.get(key);
    group.totalHours += item.teachingHours || 0;
    group.items.push({
      id: item.id,
      subject: item.subjectSnapshot?.nama || '',
      rombel: item.rombelSnapshot?.nama || '',
      teachingHours: item.teachingHours || 0,
      assignmentType: item.assignmentType || 'Mengajar',
      notes: item.notes || ''
    });
  }
  return [...map.values()]
    .map((g) => ({ ...g, exceeds: maxHours > 0 && g.totalHours > maxHours }))
    .sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'id', { sensitivity: 'base' }));
}

function sortByNama(a, b) {
  return String(a.nama).localeCompare(String(b.nama), 'id', { sensitivity: 'base' });
}

function buildClassSummary(items) {
  const map = new Map();
  for (const item of items || []) {
    const rombel = item.rombelSnapshot || {};
    const key = item.rombelId != null ? `id-${item.rombelId}` : `snap-${rombel.nama || item.id}`;
    if (!map.has(key)) {
      map.set(key, {
        rombelId: item.rombelId ?? null,
        nama: rombel.nama || '-',
        totalHours: 0,
        subjects: new Map(),
        teachers: new Map()
      });
    }
    const group = map.get(key);
    const hours = item.teachingHours || 0;
    group.totalHours += hours;
    const subjectName = item.subjectSnapshot?.nama || '-';
    group.subjects.set(subjectName, (group.subjects.get(subjectName) || 0) + hours);
    const teacherName = item.teacherSnapshot?.nama || '-';
    group.teachers.set(teacherName, (group.teachers.get(teacherName) || 0) + hours);
  }
  return [...map.values()].map((g) => ({
    rombelId: g.rombelId,
    nama: g.nama,
    totalHours: g.totalHours,
    subjectCount: g.subjects.size,
    teacherCount: g.teachers.size,
    subjects: [...g.subjects.entries()]
      .map(([nama, totalHours]) => ({ nama, totalHours }))
      .sort(sortByNama),
    teachers: [...g.teachers.entries()]
      .map(([nama, totalHours]) => ({ nama, totalHours }))
      .sort(sortByNama)
  })).sort(sortByNama);
}

function buildSubjectSummary(items) {
  const map = new Map();
  for (const item of items || []) {
    const subject = item.subjectSnapshot || {};
    const key = item.subjectId != null ? `id-${item.subjectId}` : `snap-${subject.nama || item.id}`;
    if (!map.has(key)) {
      map.set(key, {
        subjectId: item.subjectId ?? null,
        nama: subject.nama || '-',
        totalHours: 0,
        classes: new Set(),
        teachers: new Set(),
        items: 0
      });
    }
    const group = map.get(key);
    group.totalHours += item.teachingHours || 0;
    group.classes.add(item.rombelSnapshot?.nama || '-');
    group.teachers.add(item.teacherSnapshot?.nama || '-');
    group.items += 1;
  }
  return [...map.values()].map((g) => ({
    subjectId: g.subjectId,
    nama: g.nama,
    totalHours: g.totalHours,
    classCount: g.classes.size,
    teacherCount: g.teachers.size,
    itemCount: g.items
  })).sort(sortByNama);
}

function buildAssignmentSummary(items) {
  const map = new Map();
  for (const item of items || []) {
    const type = item.assignmentType || 'Mengajar';
    if (!map.has(type)) map.set(type, { type, count: 0, totalHours: 0 });
    const group = map.get(type);
    group.count += 1;
    group.totalHours += item.teachingHours || 0;
  }
  return [...map.values()].sort((a, b) => b.totalHours - a.totalHours || a.type.localeCompare(b.type, 'id', { sensitivity: 'base' }));
}

function buildRecap(items, teacherSummary, classSummary, subjectSummary, assignmentSummary) {
  const totalHours = (items || []).reduce((sum, it) => sum + (it.teachingHours || 0), 0);
  const mengajarHours = (items || [])
    .filter((it) => String(it.assignmentType || 'Mengajar').toLowerCase() === 'mengajar')
    .reduce((sum, it) => sum + (it.teachingHours || 0), 0);
  return {
    totalItems: (items || []).length,
    totalHours,
    mengajarHours,
    nonTeachingHours: totalHours - mengajarHours,
    teacherCount: teacherSummary.length,
    classCount: classSummary.length,
    subjectCount: subjectSummary.length,
    assignmentTypeCount: assignmentSummary.length
  };
}

function buildWarnings(teacherSummary) {
  return teacherSummary
    .filter((t) => t.exceeds)
    .map((t) => `${t.nama} memiliki total ${t.totalHours} JP (melebihi batas)`);
}

function buildSummaries(items, maxHours) {
  const teacherSummary = buildTeacherSummary(items, maxHours);
  const classSummary = buildClassSummary(items);
  const subjectSummary = buildSubjectSummary(items);
  const assignmentSummary = buildAssignmentSummary(items);
  const recap = buildRecap(items, teacherSummary, classSummary, subjectSummary, assignmentSummary);
  return {
    teacherSummary,
    classSummary,
    subjectSummary,
    assignmentSummary,
    recap,
    warnings: buildWarnings(teacherSummary)
  };
}

async function getSchoolProfile() {
  const settings = await prisma.schoolSettings.findFirst();
  return {
    namaSekolah: settings?.namaSekolah || 'SEKOLAH',
    alamat: settings?.alamat || '',
    logoPath: settings?.logoPath || null
  };
}

async function getEditableSk(id) {
  const sk = await prisma.skKbm.findUnique({ where: { id }, include: { items: true } });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');
  if (!isEditable(sk)) {
    throw new AppError(409, `SK-KBM berstatus ${sk.status} dan tidak dapat diubah`);
  }
  return sk;
}

async function prepareItems(sk, payloads, existingItems, excludeItemId) {
  const list = Array.isArray(payloads) ? payloads : [];
  if (list.length === 0) throw new AppError(400, 'Tidak ada item penugasan');

  const teacherIds = [...new Set(list.map((p) => Number(p.teacherId)).filter((n) => Number.isInteger(n)))];
  const subjectIds = [...new Set(list.map((p) => Number(p.subjectId)).filter((n) => Number.isInteger(n)))];
  const rombelIds = [...new Set(list.map((p) => Number(p.rombelId)).filter((n) => Number.isInteger(n)))];

  const [teachers, subjects, rombels] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: teacherIds } } }),
    prisma.mataPelajaran.findMany({ where: { id: { in: subjectIds } } }),
    prisma.kelas.findMany({ where: { id: { in: rombelIds } } })
  ]);
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const rombelMap = new Map(rombels.map((k) => [k.id, k]));

  const existingKeys = new Set(
    (existingItems || [])
      .filter((it) => it.id !== excludeItemId)
      .map((it) => [it.teacherId, it.subjectId, it.rombelId, String(it.assignmentType || '').toLowerCase()].join('|'))
  );

  const seen = new Set();
  const normalized = [];
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i] || {};
    const teacherId = Number(p.teacherId);
    const subjectId = Number(p.subjectId);
    const rombelId = Number(p.rombelId);
    if (!Number.isInteger(teacherId) || !Number.isInteger(subjectId) || !Number.isInteger(rombelId)) {
      throw new AppError(400, `Item ke-${i + 1}: guru, mata pelajaran, dan rombel wajib dipilih`);
    }
    const teacher = teacherMap.get(teacherId);
    if (!teacher || !TEACHER_ROLES.includes(teacher.role)) {
      throw new AppError(400, `Item ke-${i + 1}: guru tidak ditemukan atau tidak aktif`);
    }
    const subject = subjectMap.get(subjectId);
    if (!subject) throw new AppError(400, `Item ke-${i + 1}: mata pelajaran tidak ditemukan`);
    const rombel = rombelMap.get(rombelId);
    if (!rombel) throw new AppError(400, `Item ke-${i + 1}: rombel/kelas tidak ditemukan`);

    const assignmentType = String(p.assignmentType || 'Mengajar').trim() || 'Mengajar';
    if (assignmentType.length > 60) throw new AppError(400, `Item ke-${i + 1}: jenis penugasan terlalu panjang`);
    const rawHours = p.teachingHours === undefined || p.teachingHours === '' || p.teachingHours === null ? 0 : Number(p.teachingHours);
    if (!Number.isInteger(rawHours) || rawHours < 0) {
      throw new AppError(400, `Item ke-${i + 1}: jumlah jam harus bilangan bulat >= 0`);
    }
    if (assignmentType.toLowerCase() === 'mengajar' && rawHours < 1) {
      throw new AppError(400, `Item ke-${i + 1}: jumlah jam untuk tugas mengajar minimal 1`);
    }
    const notes = p.notes === undefined || p.notes === null ? null : String(p.notes).trim() || null;
    if (notes && notes.length > 500) throw new AppError(400, `Item ke-${i + 1}: keterangan terlalu panjang`);

    const key = [teacherId, subjectId, rombelId, assignmentType.toLowerCase()].join('|');
    if (seen.has(key)) {
      throw new AppError(409, `Item ke-${i + 1}: duplikasi penugasan ${teacher.nama} - ${subject.nama} - ${rombel.nama} (${assignmentType})`);
    }
    if (existingKeys.has(key)) {
      throw new AppError(409, `Penugasan ${teacher.nama} - ${subject.nama} - ${rombel.nama} (${assignmentType}) sudah ada`);
    }
    seen.add(key);

    normalized.push({
      teacherId,
      subjectId,
      rombelId,
      teachingHours: rawHours,
      assignmentType,
      notes,
      teacherSnapshot: { id: teacher.id, nama: teacher.nama, nip: teacher.nip || '' },
      subjectSnapshot: { id: subject.id, nama: subject.nama },
      rombelSnapshot: { id: rombel.id, nama: rombel.nama }
    });
  }
  return normalized;
}

async function revalidateExistingItems(sk) {
  if (!sk.items || sk.items.length === 0) throw new AppError(400, 'SK-KBM belum memiliki item penugasan');
  // Re-run validation against current master data so a deleted master is caught before submit/finalize.
  const payloads = sk.items.map((it) => ({
    teacherId: it.teacherId,
    subjectId: it.subjectId,
    rombelId: it.rombelId,
    teachingHours: it.teachingHours,
    assignmentType: it.assignmentType,
    notes: it.notes
  }));
  const seen = new Set();
  const teacherIds = [...new Set(payloads.map((p) => p.teacherId))];
  const subjectIds = [...new Set(payloads.map((p) => p.subjectId))];
  const rombelIds = [...new Set(payloads.map((p) => p.rombelId))];
  const [teachers, subjects, rombels] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: teacherIds.filter(Number.isInteger) } } }),
    prisma.mataPelajaran.findMany({ where: { id: { in: subjectIds.filter(Number.isInteger) } } }),
    prisma.kelas.findMany({ where: { id: { in: rombelIds.filter(Number.isInteger) } } })
  ]);
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const rombelMap = new Map(rombels.map((k) => [k.id, k]));
  for (const p of payloads) {
    const teacher = teacherMap.get(p.teacherId);
    const subject = subjectMap.get(p.subjectId);
    const rombel = rombelMap.get(p.rombelId);
    if (!teacher || !TEACHER_ROLES.includes(teacher.role)) {
      throw new AppError(400, `Data guru pada item penugasan tidak ditemukan atau tidak aktif`);
    }
    if (!subject) throw new AppError(400, `Data mata pelajaran pada item penugasan tidak ditemukan`);
    if (!rombel) throw new AppError(400, `Data rombel/kelas pada item penugasan tidak ditemukan`);
    const key = [p.teacherId, p.subjectId, p.rombelId, String(p.assignmentType || '').toLowerCase()].join('|');
    if (seen.has(key)) throw new AppError(409, 'Terdapat item penugasan yang duplikat');
    seen.add(key);
    if (String(p.assignmentType).toLowerCase() === 'mengajar' && p.teachingHours < 1) {
      throw new AppError(400, `Jumlah jam untuk ${teacher.nama} - ${subject.nama} minimal 1`);
    }
  }
}

async function listSkKbm(user, filters = {}) {
  if (!isAdmin(user) && !isApprover(user) && !isGuru(user)) {
    throw new AppError(403, 'Anda tidak memiliki akses ke modul SK-KBM');
  }
  const where = {};
  const tpId = Number(filters.tahunPelajaranId);
  if (Number.isInteger(tpId) && tpId > 0) where.tahunPelajaranId = tpId;
  if (filters.semester) where.semester = String(filters.semester);
  if (filters.status) {
    const statuses = String(filters.status).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (statuses.length) where.status = { in: statuses };
  }
  if (filters.number) where.number = { contains: String(filters.number), mode: 'insensitive' };
  if (filters.search) {
    const q = String(filters.search).trim();
    if (q) {
      where.OR = [
        { number: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { academicYear: { contains: q, mode: 'insensitive' } },
        { items: { some: { teacher: { nama: { contains: q, mode: 'insensitive' } } } } },
        { items: { some: { subject: { nama: { contains: q, mode: 'insensitive' } } } } }
      ];
    }
  }
  if (isGuru(user)) {
    where.status = { in: ['FINAL', 'SUPERSEDED'] };
    where.items = { some: { teacherId: user.id } };
  }
  const rows = await prisma.skKbm.findMany({
    where,
    include: {
      tahunPelajaran: { select: { id: true, nama: true, semester: true } },
      createdBy: { select: { id: true, nama: true } },
      approvedBy: { select: { id: true, nama: true } },
      _count: { select: { items: true } }
    },
    orderBy: { updatedAt: 'desc' }
  });
  const [config, sequences] = await Promise.all([
    getConfig(),
    prisma.skKbmNumberSequence.findMany()
  ]);
  const seqMap = new Map(sequences.map((s) => [s.scopeKey, s.lastNumber || 0]));
  return rows.map((sk) => ({
    ...sk,
    previewNumber: sk.number || formatNumber((seqMap.get(scopeKeyFor(sk)) || 0) + 1, sk, config)
  }));
}

async function getSkKbmDetail(user, rawId) {
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await prisma.skKbm.findUnique({
    where: { id },
    include: {
      tahunPelajaran: { select: { id: true, nama: true, semester: true } },
      template: true,
      createdBy: { select: { id: true, nama: true, nip: true } },
      approvedBy: { select: { id: true, nama: true, nip: true } },
      items: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: {
          teacher: { select: { id: true, nama: true, nip: true, role: true } },
          subject: { select: { id: true, nama: true } },
          rombel: { select: { id: true, nama: true, tahunPelajaranId: true } }
        }
      },
      approvalLogs: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, nama: true } } }
      },
      auditLogs: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, nama: true } } }
      }
    }
  });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');

  if (isGuru(user)) {
    const assigned = sk.items.some((it) => it.teacherId === user.id);
    if (!['FINAL', 'SUPERSEDED'].includes(sk.status) || !assigned) {
      throw new AppError(403, 'Anda tidak memiliki akses ke SK-KBM ini');
    }
  } else if (!isAdmin(user) && !isApprover(user)) {
    throw new AppError(403, 'Anda tidak memiliki akses ke modul SK-KBM');
  }

  const config = await getConfig();
  const usesSnapshot = ['FINAL', 'SUPERSEDED'].includes(sk.status) && sk.snapshot;
  const summarySource = usesSnapshot ? (sk.snapshot.items || []) : sk.items;
  const liveSummaries = buildSummaries(summarySource, config.maxTeachingHours);
  const teacherSummary = usesSnapshot && sk.snapshot.teacherSummary
    ? sk.snapshot.teacherSummary
    : liveSummaries.teacherSummary;
  const classSummary = usesSnapshot && sk.snapshot.classSummary
    ? sk.snapshot.classSummary
    : liveSummaries.classSummary;
  const subjectSummary = usesSnapshot && sk.snapshot.subjectSummary
    ? sk.snapshot.subjectSummary
    : liveSummaries.subjectSummary;
  const assignmentSummary = usesSnapshot && sk.snapshot.assignmentSummary
    ? sk.snapshot.assignmentSummary
    : liveSummaries.assignmentSummary;
  const recap = usesSnapshot && sk.snapshot.recap
    ? sk.snapshot.recap
    : buildRecap(summarySource, teacherSummary, classSummary, subjectSummary, assignmentSummary);
  const warnings = buildWarnings(teacherSummary);
  const docNumber = sk.number || await previewNumber(sk, config);

  return {
    ...sk,
    teacherSummary,
    classSummary,
    subjectSummary,
    assignmentSummary,
    recap,
    warnings,
    previewNumber: docNumber,
    maxTeachingHours: config.maxTeachingHours,
    requireDifferentApprover: config.requireDifferentApprover,
    canEdit: isEditable(sk) && isAdmin(user),
    canSubmit: isEditable(sk) && isAdmin(user),
    canApprove: ['SUBMITTED', 'REVIEW'].includes(sk.status) && isApprover(user),
    canReject: ['SUBMITTED', 'REVIEW'].includes(sk.status) && isApprover(user),
    canFinalize: sk.status === 'APPROVED' && isApprover(user),
    canRevise: sk.status === 'FINAL' && isAdmin(user),
    canDelete: sk.status === 'DRAFT' && isAdmin(user)
  };
}

async function createSkKbm(user, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat membuat draft SK-KBM');
  const tahunPelajaranId = parseId(body.tahunPelajaranId, 'Tahun pelajaran');
  const tp = await prisma.tahunPelajaran.findUnique({ where: { id: tahunPelajaranId } });
  if (!tp) throw new AppError(400, 'Tahun pelajaran tidak ditemukan');
  const semester = String(body.semester || tp.semester || '').trim();
  if (!semester) throw new AppError(400, 'Semester wajib diisi');
  let templateId = null;
  if (body.templateId) {
    const tpl = await prisma.skKbmTemplate.findUnique({ where: { id: Number(body.templateId) } });
    if (!tpl) throw new AppError(400, 'Template SK tidak ditemukan');
    templateId = tpl.id;
  }
  const config = await getConfig();
  const signatory = normalizeSignatory(body.signatory, config, null);

  const created = await prisma.$transaction(async (tx) => {
    const sk = await tx.skKbm.create({
      data: {
        schoolId: 'default',
        tahunPelajaranId: tp.id,
        semester,
        academicYear: extractAcademicYear(tp.nama),
        decreeDate: parseDate(body.decreeDate) ?? null,
        effectiveDate: parseDate(body.effectiveDate) ?? null,
        notes: body.notes ? String(body.notes).trim() : null,
        signatorySnapshot: signatory,
        templateId,
        status: 'DRAFT',
        version: 1,
        createdById: user.id
      }
    });
    await audit(tx, {
      skKbmId: sk.id,
      entityId: sk.id,
      actorId: user.id,
      action: 'CREATE',
      afterData: { id: sk.id, tahunPelajaranId: tp.id, semester, status: sk.status }
    });
    return sk;
  });
  return getSkKbmDetail(user, created.id);
}

async function updateSkKbm(user, rawId, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat mengubah SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await getEditableSk(id);
  const config = await getConfig();
  const data = {};

  if (body.tahunPelajaranId !== undefined) {
    const tpId = parseId(body.tahunPelajaranId, 'Tahun pelajaran');
    const tp = await prisma.tahunPelajaran.findUnique({ where: { id: tpId } });
    if (!tp) throw new AppError(400, 'Tahun pelajaran tidak ditemukan');
    if (tpId !== sk.tahunPelajaranId) {
      data.tahunPelajaranId = tp.id;
      data.academicYear = extractAcademicYear(tp.nama);
      if (body.semester === undefined) data.semester = tp.semester;
    }
  }
  if (body.semester !== undefined) {
    const semester = String(body.semester || '').trim();
    if (!semester) throw new AppError(400, 'Semester wajib diisi');
    data.semester = semester;
  }
  if (body.decreeDate !== undefined) data.decreeDate = parseDate(body.decreeDate);
  if (body.effectiveDate !== undefined) data.effectiveDate = parseDate(body.effectiveDate);
  if (body.notes !== undefined) data.notes = body.notes ? String(body.notes).trim() : null;
  if (body.templateId !== undefined) {
    if (body.templateId === null || body.templateId === '') {
      data.templateId = null;
    } else {
      const tpl = await prisma.skKbmTemplate.findUnique({ where: { id: Number(body.templateId) } });
      if (!tpl) throw new AppError(400, 'Template SK tidak ditemukan');
      data.templateId = tpl.id;
    }
  }
  if (body.signatory !== undefined) {
    data.signatorySnapshot = normalizeSignatory(body.signatory, config, sk.signatorySnapshot);
  }
  if (Object.keys(data).length === 0) {
    return getSkKbmDetail(user, id);
  }

  await prisma.$transaction(async (tx) => {
    await tx.skKbm.update({ where: { id }, data });
    await audit(tx, {
      skKbmId: id,
      entityId: id,
      actorId: user.id,
      action: 'UPDATE',
      beforeData: {
        tahunPelajaranId: sk.tahunPelajaranId,
        semester: sk.semester,
        decreeDate: sk.decreeDate,
        effectiveDate: sk.effectiveDate,
        notes: sk.notes,
        signatory: sk.signatorySnapshot
      },
      afterData: data
    });
  });
  return getSkKbmDetail(user, id);
}

async function deleteSkKbm(user, rawId) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin yang dapat menghapus SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await prisma.skKbm.findUnique({ where: { id } });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');
  if (sk.status !== 'DRAFT') {
    throw new AppError(409, 'Draft hanya dapat dihapus saat berstatus DRAFT');
  }
  if (sk.createdById && sk.createdById !== user.id && !isAdmin(user)) {
    throw new AppError(403, 'Hanya pembuat draft atau admin yang dapat menghapus draft ini');
  }
  await prisma.$transaction(async (tx) => {
    await audit(tx, {
      skKbmId: null,
      entityId: id,
      actorId: user.id,
      action: 'DELETE',
      beforeData: {
        id,
        number: sk.number,
        semester: sk.semester,
        academicYear: sk.academicYear,
        status: sk.status
      }
    });
    await tx.skKbm.delete({ where: { id } });
  });
  return { success: true };
}

async function addItem(user, rawId, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat mengubah item penugasan');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await getEditableSk(id);
  const normalized = await prepareItems(sk, [body], sk.items, null);
  const item = normalized[0];
  const maxOrder = sk.items.reduce((max, it) => Math.max(max, it.sortOrder || 0), 0);
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.skKbmItem.create({
      data: { ...item, skKbmId: id, sortOrder: maxOrder + 1 }
    });
    await audit(tx, {
      skKbmId: id,
      entityId: row.id,
      actorId: user.id,
      action: 'ITEM_CREATE',
      afterData: row
    });
    return row;
  });
  return created;
}

async function addItemsBulk(user, rawId, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat mengubah item penugasan');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await getEditableSk(id);
  const payloads = Array.isArray(body.items) ? body.items : [];
  if (payloads.length === 0) throw new AppError(400, 'Daftar item penugasan kosong');
  if (payloads.length > 200) throw new AppError(400, 'Maksimal 200 item dalam sekali input');
  const normalized = await prepareItems(sk, payloads, sk.items, null);
  const maxOrder = sk.items.reduce((max, it) => Math.max(max, it.sortOrder || 0), 0);
  const created = await prisma.$transaction(async (tx) => {
    const rows = [];
    for (let i = 0; i < normalized.length; i += 1) {
      rows.push(await tx.skKbmItem.create({
        data: { ...normalized[i], skKbmId: id, sortOrder: maxOrder + i + 1 }
      }));
    }
    await audit(tx, {
      skKbmId: id,
      entityId: id,
      actorId: user.id,
      action: 'ITEM_BULK_CREATE',
      afterData: { count: rows.length, itemIds: rows.map((r) => r.id) }
    });
    return rows;
  });
  return { count: created.length, items: created };
}

async function updateItem(user, rawId, rawItemId, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat mengubah item penugasan');
  const id = parseId(rawId, 'ID SK-KBM');
  const itemId = parseId(rawItemId, 'ID item');
  const sk = await getEditableSk(id);
  const item = sk.items.find((it) => it.id === itemId);
  if (!item) throw new AppError(404, 'Item penugasan tidak ditemukan');
  const merged = {
    teacherId: body.teacherId !== undefined ? body.teacherId : item.teacherId,
    subjectId: body.subjectId !== undefined ? body.subjectId : item.subjectId,
    rombelId: body.rombelId !== undefined ? body.rombelId : item.rombelId,
    teachingHours: body.teachingHours !== undefined ? body.teachingHours : item.teachingHours,
    assignmentType: body.assignmentType !== undefined ? body.assignmentType : item.assignmentType,
    notes: body.notes !== undefined ? body.notes : item.notes
  };
  const normalized = await prepareItems(sk, [merged], sk.items, itemId);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.skKbmItem.update({
      where: { id: itemId },
      data: normalized[0]
    });
    await audit(tx, {
      skKbmId: id,
      entityId: itemId,
      actorId: user.id,
      action: 'ITEM_UPDATE',
      beforeData: item,
      afterData: row
    });
    return row;
  });
  return updated;
}

async function deleteItem(user, rawId, rawItemId) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat mengubah item penugasan');
  const id = parseId(rawId, 'ID SK-KBM');
  const itemId = parseId(rawItemId, 'ID item');
  const sk = await getEditableSk(id);
  const item = sk.items.find((it) => it.id === itemId);
  if (!item) throw new AppError(404, 'Item penugasan tidak ditemukan');
  await prisma.$transaction(async (tx) => {
    await tx.skKbmItem.delete({ where: { id: itemId } });
    await audit(tx, {
      skKbmId: id,
      entityId: itemId,
      actorId: user.id,
      action: 'ITEM_DELETE',
      beforeData: item
    });
  });
  return { success: true };
}

async function submitSkKbm(user, rawId, body = {}) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat submit SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await getEditableSk(id);
  await revalidateExistingItems(sk);
  const config = await getConfig();
  if (config.blockOnExceed) {
    const summary = buildTeacherSummary(sk.items, config.maxTeachingHours);
    const warnings = buildWarnings(summary);
    if (warnings.length) {
      throw new AppError(409, `Tidak dapat submit: ${warnings.join('; ')}`, warnings);
    }
  }
  const comment = body.comment ? String(body.comment).trim() : null;
  await prisma.$transaction(async (tx) => {
    await tx.skKbm.update({
      where: { id },
      data: { status: 'SUBMITTED', submittedAt: new Date() }
    });
    await tx.skKbmApprovalLog.create({
      data: { skKbmId: id, action: 'SUBMIT', actorId: user.id, comment }
    });
    await audit(tx, {
      skKbmId: id,
      entityId: id,
      actorId: user.id,
      action: 'SUBMIT',
      beforeData: { status: sk.status },
      afterData: { status: 'SUBMITTED' }
    });
  });
  return getSkKbmDetail(user, id);
}

async function approveSkKbm(user, rawId, body = {}) {
  if (!isApprover(user)) throw new AppError(403, 'Hanya approver yang dapat menyetujui SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await prisma.skKbm.findUnique({ where: { id } });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');
  if (!['SUBMITTED', 'REVIEW'].includes(sk.status)) {
    throw new AppError(409, `SK-KBM berstatus ${sk.status} dan tidak dapat disetujui`);
  }
  const config = await getConfig();
  if (config.requireDifferentApprover && sk.createdById && sk.createdById === user.id) {
    throw new AppError(403, 'Pembuat draft tidak boleh menyetujui SK sendiri. Gunakan akun approver lain atau ubah pengaturan di menu Konfigurasi.');
  }
  const comment = body.comment ? String(body.comment).trim() : null;
  await prisma.$transaction(async (tx) => {
    const res = await tx.skKbm.updateMany({
      where: { id, status: { in: ['SUBMITTED', 'REVIEW'] } },
      data: { status: 'APPROVED', approvedById: user.id, approvedAt: new Date() }
    });
    if (res.count === 0) throw new AppError(409, 'Status SK-KBM sudah berubah, muat ulang halaman');
    await tx.skKbmApprovalLog.create({
      data: { skKbmId: id, action: 'APPROVE', actorId: user.id, comment }
    });
    await audit(tx, {
      skKbmId: id,
      entityId: id,
      actorId: user.id,
      action: 'APPROVE',
      beforeData: { status: sk.status },
      afterData: { status: 'APPROVED' }
    });
  });
  return getSkKbmDetail(user, id);
}

async function rejectSkKbm(user, rawId, body = {}) {
  if (!isApprover(user)) throw new AppError(403, 'Hanya approver yang dapat menolak SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const comment = body.comment ? String(body.comment).trim() : '';
  if (!comment) throw new AppError(400, 'Catatan penolakan wajib diisi');
  const sk = await prisma.skKbm.findUnique({ where: { id } });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');
  if (!['SUBMITTED', 'REVIEW'].includes(sk.status)) {
    throw new AppError(409, `SK-KBM berstatus ${sk.status} dan tidak dapat ditolak`);
  }
  await prisma.$transaction(async (tx) => {
    const res = await tx.skKbm.updateMany({
      where: { id, status: { in: ['SUBMITTED', 'REVIEW'] } },
      data: { status: 'REJECTED', approvedById: null, approvedAt: null }
    });
    if (res.count === 0) throw new AppError(409, 'Status SK-KBM sudah berubah, muat ulang halaman');
    await tx.skKbmApprovalLog.create({
      data: { skKbmId: id, action: 'REJECT', actorId: user.id, comment }
    });
    await audit(tx, {
      skKbmId: id,
      entityId: id,
      actorId: user.id,
      action: 'REJECT',
      beforeData: { status: sk.status },
      afterData: { status: 'REJECTED', comment }
    });
  });
  return getSkKbmDetail(user, id);
}

async function allocateNumber(tx, sk, config) {
  const scopeKey = scopeKeyFor(sk);
  let seq = await tx.skKbmNumberSequence.findUnique({ where: { scopeKey } });
  if (!seq) {
    seq = await tx.skKbmNumberSequence.create({
      data: {
        scopeKey,
        schoolId: sk.schoolId || 'default',
        tahunPelajaranId: sk.tahunPelajaranId ?? null,
        semester: sk.semester ?? null,
        prefix: 'SK-KBM',
        lastNumber: 0
      }
    });
  }
  let next = seq.lastNumber + 1;
  let number = formatNumber(next, sk, config);
  let attempts = 0;
  while (attempts < 100) {
    const clash = await tx.skKbm.findFirst({ where: { schoolId: sk.schoolId || 'default', number } });
    if (!clash) break;
    next += 1;
    number = formatNumber(next, sk, config);
    attempts += 1;
  }
  if (attempts >= 100) throw new AppError(409, 'Gagal menentukan nomor SK unik');
  await tx.skKbmNumberSequence.update({ where: { scopeKey }, data: { lastNumber: next } });
  return number;
}

async function finalizeSkKbm(user, rawId) {
  if (!isApprover(user)) throw new AppError(403, 'Hanya approver yang dapat memfinalisasi SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await prisma.skKbm.findUnique({
    where: { id },
    include: {
      items: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { teacher: true, subject: true, rombel: true } },
      template: true
    }
  });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');
  if (sk.status !== 'APPROVED') {
    throw new AppError(409, 'Finalisasi hanya dapat dilakukan setelah SK berstatus APPROVED');
  }
  await revalidateExistingItems(sk);

  const config = await getConfig();
  const school = await getSchoolProfile();
  let pdfFile = null;

  try {
    await prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, sk, config);

      const itemSnapshots = sk.items.map((it) => ({
        id: it.id,
        teacherId: it.teacherId,
        teacherSnapshot: it.teacher
          ? { id: it.teacher.id, nama: it.teacher.nama, nip: it.teacher.nip || '' }
          : it.teacherSnapshot,
        subjectSnapshot: it.subject ? { id: it.subject.id, nama: it.subject.nama } : it.subjectSnapshot,
        rombelSnapshot: it.rombel ? { id: it.rombel.id, nama: it.rombel.nama } : it.rombelSnapshot,
        teachingHours: it.teachingHours,
        assignmentType: it.assignmentType,
        notes: it.notes,
        sortOrder: it.sortOrder
      }));
      const summaries = buildSummaries(itemSnapshots, config.maxTeachingHours);
      const { teacherSummary, classSummary, subjectSummary, assignmentSummary, recap } = summaries;
      const signatorySnapshot = sk.signatorySnapshot || normalizeSignatory(null, config, null);
      const pdfConfig = sk.template?.pdfConfig || {};
      const finalizedAt = new Date();
      const snapshot = {
        id: sk.id,
        number,
        version: sk.version,
        academicYear: sk.academicYear,
        semester: sk.semester,
        decreeDate: sk.decreeDate,
        effectiveDate: sk.effectiveDate,
        notes: sk.notes,
        school,
        signatory: signatorySnapshot,
        pdfConfig,
        items: itemSnapshots,
        teacherSummary,
        classSummary,
        subjectSummary,
        assignmentSummary,
        recap,
        maxTeachingHours: config.maxTeachingHours,
        finalizedAt: finalizedAt.toISOString()
      };

      const docData = {
        ...snapshot,
        status: 'FINAL'
      };
      const pdfBuffer = await buildPdfBuffer(docData);
      if (!fs.existsSync(PDF_DIR)) await fsp.mkdir(PDF_DIR, { recursive: true });
      const safeNumber = String(number).replace(/[^a-zA-Z0-9._-]+/g, '-');
      const filename = `sk-kbm-${sk.id}-v${sk.version}-${safeNumber}-${Date.now()}.pdf`;
      pdfFile = path.join(PDF_DIR, filename);
      await fsp.writeFile(pdfFile, pdfBuffer);
      const pdfPath = `/uploads/sk-kbm/${filename}`;

      // Refresh item snapshots in item rows (keeps table consistent with final snapshot)
      for (const it of itemSnapshots) {
        await tx.skKbmItem.update({
          where: { id: it.id },
          data: {
            teacherSnapshot: it.teacherSnapshot || undefined,
            subjectSnapshot: it.subjectSnapshot || undefined,
            rombelSnapshot: it.rombelSnapshot || undefined
          }
        });
      }

      const res = await tx.skKbm.updateMany({
        where: { id, status: 'APPROVED' },
        data: {
          status: 'FINAL',
          number,
          finalizedAt,
          snapshot,
          pdfPath,
          signatorySnapshot
        }
      });
      if (res.count === 0) throw new AppError(409, 'SK-KBM tidak dapat difinalisasi karena statusnya sudah berubah');

      const previousFinals = await tx.skKbm.findMany({
        where: {
          id: { not: id },
          schoolId: sk.schoolId || 'default',
          tahunPelajaranId: sk.tahunPelajaranId ?? null,
          semester: sk.semester,
          status: 'FINAL'
        }
      });
      if (previousFinals.length) {
        await tx.skKbm.updateMany({
          where: { id: { in: previousFinals.map((p) => p.id) } },
          data: { status: 'SUPERSEDED', supersededById: id }
        });
      }

      await tx.skKbmApprovalLog.create({
        data: { skKbmId: id, action: 'FINALIZE', actorId: user.id, comment: `Nomor final: ${number}` }
      });
      await audit(tx, {
        skKbmId: id,
        entityId: id,
        actorId: user.id,
        action: 'FINALIZE',
        beforeData: { status: 'APPROVED', number: null },
        afterData: { status: 'FINAL', number, pdfPath, superseded: previousFinals.map((p) => p.id) }
      });
    });
  } catch (err) {
    if (pdfFile) {
      try { await fsp.unlink(pdfFile); } catch (e) { /* ignore cleanup failure */ }
    }
    throw err;
  }

  return getSkKbmDetail(user, id);
}

async function reviseSkKbm(user, rawId) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat membuat revisi SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const source = await prisma.skKbm.findUnique({
    where: { id },
    include: { items: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }
  });
  if (!source) throw new AppError(404, 'SK-KBM tidak ditemukan');
  if (source.status !== 'FINAL') {
    throw new AppError(409, 'Revisi hanya dapat dibuat dari SK berstatus FINAL');
  }
  const created = await prisma.$transaction(async (tx) => {
    const draft = await tx.skKbm.create({
      data: {
        schoolId: source.schoolId,
        tahunPelajaranId: source.tahunPelajaranId,
        semester: source.semester,
        academicYear: source.academicYear,
        decreeDate: source.decreeDate,
        effectiveDate: source.effectiveDate,
        notes: source.notes,
        signatorySnapshot: source.signatorySnapshot || undefined,
        templateId: source.templateId,
        status: 'DRAFT',
        version: (source.version || 1) + 1,
        parentId: source.id,
        createdById: user.id
      }
    });
    for (const it of source.items) {
      await tx.skKbmItem.create({
        data: {
          skKbmId: draft.id,
          teacherId: it.teacherId,
          teacherSnapshot: it.teacherSnapshot || undefined,
          subjectId: it.subjectId,
          subjectSnapshot: it.subjectSnapshot || undefined,
          rombelId: it.rombelId,
          rombelSnapshot: it.rombelSnapshot || undefined,
          teachingHours: it.teachingHours,
          assignmentType: it.assignmentType,
          notes: it.notes,
          sortOrder: it.sortOrder
        }
      });
    }
    await audit(tx, {
      skKbmId: draft.id,
      entityId: draft.id,
      actorId: user.id,
      action: 'REVISE',
      beforeData: { sourceId: source.id, sourceVersion: source.version },
      afterData: { id: draft.id, version: draft.version, status: draft.status }
    });
    return draft;
  });
  return getSkKbmDetail(user, created.id);
}

async function cloneSkKbm(user, rawId, body = {}) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin/kurikulum yang dapat menyalin SK-KBM');
  const id = parseId(rawId, 'ID SK-KBM');
  const source = await prisma.skKbm.findUnique({
    where: { id },
    include: { items: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }
  });
  if (!source) throw new AppError(404, 'SK-KBM tidak ditemukan');

  let tpId = source.tahunPelajaranId;
  let semester = source.semester;
  let academicYear = source.academicYear;
  if (body.tahunPelajaranId) {
    const tp = await prisma.tahunPelajaran.findUnique({ where: { id: parseId(body.tahunPelajaranId, 'Tahun pelajaran') } });
    if (!tp) throw new AppError(400, 'Tahun pelajaran tidak ditemukan');
    tpId = tp.id;
    semester = body.semester || tp.semester;
    academicYear = extractAcademicYear(tp.nama);
  } else if (body.semester) {
    semester = String(body.semester).trim();
  }

  const created = await prisma.$transaction(async (tx) => {
    const draft = await tx.skKbm.create({
      data: {
        schoolId: source.schoolId,
        tahunPelajaranId: tpId,
        semester,
        academicYear,
        decreeDate: source.decreeDate,
        effectiveDate: source.effectiveDate,
        notes: source.notes,
        signatorySnapshot: source.signatorySnapshot || undefined,
        templateId: source.templateId,
        status: 'DRAFT',
        version: 1,
        createdById: user.id
      }
    });
    for (const it of source.items) {
      await tx.skKbmItem.create({
        data: {
          skKbmId: draft.id,
          teacherId: it.teacherId,
          teacherSnapshot: it.teacherSnapshot || undefined,
          subjectId: it.subjectId,
          subjectSnapshot: it.subjectSnapshot || undefined,
          rombelId: it.rombelId,
          rombelSnapshot: it.rombelSnapshot || undefined,
          teachingHours: it.teachingHours,
          assignmentType: it.assignmentType,
          notes: it.notes,
          sortOrder: it.sortOrder
        }
      });
    }
    await audit(tx, {
      skKbmId: draft.id,
      entityId: draft.id,
      actorId: user.id,
      action: 'CLONE',
      beforeData: { sourceId: source.id },
      afterData: { id: draft.id, copiedItems: source.items.length, skippedItems: 0 }
    });
    return draft;
  });
  return getSkKbmDetail(user, created.id);
}

function buildDocumentFromLive(sk, config, number) {
  const items = (sk.items || []).slice().sort((a, b) => (a.sortOrder - b.sortOrder) || (a.id - b.id));
  const normalizedItems = items.map((it) => ({
    id: it.id,
    teacherId: it.teacherId,
    teacherSnapshot: it.teacher
      ? { id: it.teacher.id, nama: it.teacher.nama, nip: it.teacher.nip || '' }
      : (it.teacherSnapshot || {}),
    subjectSnapshot: it.subject ? { id: it.subject.id, nama: it.subject.nama } : (it.subjectSnapshot || {}),
    rombelSnapshot: it.rombel ? { id: it.rombel.id, nama: it.rombel.nama } : (it.rombelSnapshot || {}),
    teachingHours: it.teachingHours,
    assignmentType: it.assignmentType,
    notes: it.notes,
    sortOrder: it.sortOrder
  }));
  const summaries = buildSummaries(normalizedItems, config.maxTeachingHours);
  return {
    id: sk.id,
    number,
    status: sk.status,
    version: sk.version,
    academicYear: sk.academicYear,
    semester: sk.semester,
    decreeDate: sk.decreeDate,
    effectiveDate: sk.effectiveDate,
    notes: sk.notes,
    school: sk.school,
    signatory: sk.signatorySnapshot || {},
    items: normalizedItems,
    teacherSummary: summaries.teacherSummary,
    classSummary: summaries.classSummary,
    subjectSummary: summaries.subjectSummary,
    assignmentSummary: summaries.assignmentSummary,
    recap: summaries.recap,
    maxTeachingHours: config.maxTeachingHours,
    pdfConfig: sk.template?.pdfConfig || {},
    finalizedAt: sk.finalizedAt
  };
}

async function loadDocumentSource(user, rawId) {
  const id = parseId(rawId, 'ID SK-KBM');
  const sk = await prisma.skKbm.findUnique({
    where: { id },
    include: {
      items: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: { teacher: true, subject: true, rombel: true }
      },
      template: true
    }
  });
  if (!sk) throw new AppError(404, 'SK-KBM tidak ditemukan');

  if (isGuru(user)) {
    const assigned = sk.items.some((it) => it.teacherId === user.id);
    if (!['FINAL', 'SUPERSEDED'].includes(sk.status) || !assigned) {
      throw new AppError(403, 'Anda tidak memiliki akses ke SK-KBM ini');
    }
  } else if (!isAdmin(user) && !isApprover(user)) {
    throw new AppError(403, 'Anda tidak memiliki akses ke modul SK-KBM');
  }

  const config = await getConfig();
  const isFinal = ['FINAL', 'SUPERSEDED'].includes(sk.status) && sk.snapshot;
  let docData;
  if (isFinal) {
    const snap = sk.snapshot;
    const summaryItems = snap.items || [];
    const liveSummaries = buildSummaries(summaryItems, config.maxTeachingHours);
    docData = {
      id: sk.id,
      number: snap.number || sk.number,
      status: sk.status,
      version: sk.version,
      academicYear: snap.academicYear ?? sk.academicYear,
      semester: snap.semester ?? sk.semester,
      decreeDate: snap.decreeDate ?? sk.decreeDate,
      effectiveDate: snap.effectiveDate ?? sk.effectiveDate,
      notes: snap.notes ?? sk.notes,
      school: snap.school || await getSchoolProfile(),
      signatory: snap.signatory || sk.signatorySnapshot || {},
      items: summaryItems,
      teacherSummary: snap.teacherSummary || liveSummaries.teacherSummary,
      classSummary: snap.classSummary || liveSummaries.classSummary,
      subjectSummary: snap.subjectSummary || liveSummaries.subjectSummary,
      assignmentSummary: snap.assignmentSummary || liveSummaries.assignmentSummary,
      recap: snap.recap || liveSummaries.recap,
      maxTeachingHours: snap.maxTeachingHours ?? config.maxTeachingHours,
      pdfConfig: snap.pdfConfig || sk.template?.pdfConfig || {},
      finalizedAt: snap.finalizedAt || sk.finalizedAt
    };
  } else {
    const liveSk = { ...sk, school: await getSchoolProfile() };
    const number = sk.number || await previewNumber(sk, config);
    docData = buildDocumentFromLive(liveSk, config, number);
  }
  return { sk, docData, isFinal: Boolean(isFinal), config };
}

async function previewSkKbm(user, rawId) {
  const detail = await getSkKbmDetail(user, rawId);
  const { docData, isFinal } = await loadDocumentSource(user, rawId);
  return {
    ...detail,
    document: docData,
    isFinalDocument: isFinal
  };
}

async function getPdfPathOrBuffer(user, rawId) {
  const { sk, docData, isFinal } = await loadDocumentSource(user, rawId);
  if (isFinal && sk.pdfPath) {
    const file = path.join(UPLOAD_DIR, path.basename(path.dirname(sk.pdfPath)), path.basename(sk.pdfPath));
    if (fs.existsSync(file)) {
      return { type: 'file', file, number: docData.number || sk.number, isFinal: true };
    }
  }
  const buffer = await buildPdfBuffer(docData);
  return { type: 'buffer', buffer, number: docData.number || sk.number, isFinal: Boolean(isFinal) };
}

async function getConfigRow() {
  return getConfig();
}

async function updateConfigRow(user, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin yang dapat mengubah konfigurasi SK-KBM');
  const config = await getConfig();
  const data = {};
  if (body.numberFormat !== undefined) {
    const fmt = String(body.numberFormat || '').trim();
    if (!fmt.includes('{seq}')) throw new AppError(400, 'Format nomor harus mengandung placeholder {seq}');
    if (fmt.length > 120) throw new AppError(400, 'Format nomor terlalu panjang');
    data.numberFormat = fmt;
  }
  if (body.unitCode !== undefined) data.unitCode = String(body.unitCode || '').trim();
  if (body.maxTeachingHours !== undefined) {
    const n = Number(body.maxTeachingHours);
    if (!Number.isInteger(n) || n < 1) throw new AppError(400, 'Batas jam harus bilangan bulat >= 1');
    data.maxTeachingHours = n;
  }
  if (body.blockOnExceed !== undefined) data.blockOnExceed = Boolean(body.blockOnExceed);
  if (body.defaultSignatoryJabatan !== undefined) data.defaultSignatoryJabatan = String(body.defaultSignatoryJabatan || '').trim() || 'Kepala Sekolah';
  if (body.defaultSignatoryNama !== undefined) data.defaultSignatoryNama = String(body.defaultSignatoryNama || '').trim() || null;
  if (body.defaultSignatoryNip !== undefined) data.defaultSignatoryNip = String(body.defaultSignatoryNip || '').trim() || null;
  if (body.requireDifferentApprover !== undefined) data.requireDifferentApprover = Boolean(body.requireDifferentApprover);
  if (Object.keys(data).length === 0) return config;
  const updated = await prisma.skKbmConfig.update({ where: { id: config.id }, data });
  await audit(prisma, {
    skKbmId: null,
    entityId: config.id,
    actorId: user.id,
    action: 'CONFIG_UPDATE',
    beforeData: {
      numberFormat: config.numberFormat,
      unitCode: config.unitCode,
      maxTeachingHours: config.maxTeachingHours,
      blockOnExceed: config.blockOnExceed,
      defaultSignatoryJabatan: config.defaultSignatoryJabatan,
      defaultSignatoryNama: config.defaultSignatoryNama,
      defaultSignatoryNip: config.defaultSignatoryNip,
      requireDifferentApprover: config.requireDifferentApprover
    },
    afterData: data
  });
  return updated;
}

async function listTemplates(user) {
  if (!isAdmin(user) && !isApprover(user)) throw new AppError(403, 'Akses ditolak');
  return prisma.skKbmTemplate.findMany({ orderBy: [{ active: 'desc' }, { id: 'asc' }] });
}

async function createTemplate(user, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin yang dapat mengelola template');
  const name = String(body.name || '').trim();
  if (!name) throw new AppError(400, 'Nama template wajib diisi');
  const pdfConfig = body.pdfConfig && typeof body.pdfConfig === 'object' ? body.pdfConfig : {};
  const tpl = await prisma.skKbmTemplate.create({
    data: {
      schoolId: 'default',
      name,
      html: body.html ? String(body.html) : null,
      pdfConfig,
      active: body.active !== undefined ? Boolean(body.active) : true
    }
  });
  await audit(prisma, {
    skKbmId: null,
    entityId: tpl.id,
    actorId: user.id,
    action: 'TEMPLATE_CREATE',
    afterData: tpl
  });
  return tpl;
}

async function updateTemplate(user, rawId, body) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin yang dapat mengelola template');
  const id = parseId(rawId, 'ID template');
  const existing = await prisma.skKbmTemplate.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Template tidak ditemukan');
  const data = {};
  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) throw new AppError(400, 'Nama template wajib diisi');
    data.name = name;
  }
  if (body.html !== undefined) data.html = body.html ? String(body.html) : null;
  if (body.pdfConfig !== undefined) data.pdfConfig = body.pdfConfig && typeof body.pdfConfig === 'object' ? body.pdfConfig : {};
  if (body.active !== undefined) data.active = Boolean(body.active);
  const tpl = await prisma.skKbmTemplate.update({ where: { id }, data });
  await audit(prisma, {
    skKbmId: null,
    entityId: id,
    actorId: user.id,
    action: 'TEMPLATE_UPDATE',
    beforeData: existing,
    afterData: tpl
  });
  return tpl;
}

async function deleteTemplate(user, rawId) {
  if (!isAdmin(user)) throw new AppError(403, 'Hanya admin yang dapat mengelola template');
  const id = parseId(rawId, 'ID template');
  const existing = await prisma.skKbmTemplate.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Template tidak ditemukan');
  await prisma.skKbmTemplate.delete({ where: { id } });
  await audit(prisma, {
    skKbmId: null,
    entityId: id,
    actorId: user.id,
    action: 'TEMPLATE_DELETE',
    beforeData: existing
  });
  return { success: true };
}

async function listAuditLogs(user, filters = {}) {
  if (!isAdmin(user) && !isApprover(user)) throw new AppError(403, 'Akses ditolak');
  const where = {};
  if (filters.skKbmId) {
    const n = Number(filters.skKbmId);
    if (Number.isInteger(n)) {
      where.OR = [{ skKbmId: n }, { entityId: n }];
    }
  }
  const limit = Math.min(Math.max(Number(filters.limit) || 100, 1), 500);
  return prisma.skKbmAuditLog.findMany({
    where,
    include: { actor: { select: { id: true, nama: true, role: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit
  });
}

module.exports = {
  AppError,
  STATUSES,
  listSkKbm,
  getSkKbmDetail,
  createSkKbm,
  updateSkKbm,
  deleteSkKbm,
  addItem,
  addItemsBulk,
  updateItem,
  deleteItem,
  submitSkKbm,
  approveSkKbm,
  rejectSkKbm,
  finalizeSkKbm,
  reviseSkKbm,
  cloneSkKbm,
  previewSkKbm,
  getPdfPathOrBuffer,
  getConfigRow,
  updateConfigRow,
  listTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  listAuditLogs
};
