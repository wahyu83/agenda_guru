const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const UPLOAD_DIR = path.join(__dirname, '..', '..', '..', 'uploads');

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatTanggalIndo(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

function pageSizeFromConfig(pdfConfig) {
  const paper = String(pdfConfig?.paper || pdfConfig?.kertas || 'A4').toUpperCase();
  if (paper === 'F4' || paper === 'FOLIO') return [609.45, 935.43];
  if (paper === 'LETTER') return 'LETTER';
  return 'A4';
}

function resolveLogoFile(logoPath) {
  if (!logoPath) return null;
  const base = path.basename(String(logoPath));
  const file = path.join(UPLOAD_DIR, base);
  if (!fs.existsSync(file)) return null;
  const ext = path.extname(base).toLowerCase();
  if (!['.png', '.jpg', '.jpeg'].includes(ext)) return null;
  return file;
}

function buildPdfBuffer(data) {
  return new Promise((resolve, reject) => {
    try {
      const isFinal = ['FINAL', 'SUPERSEDED'].includes(data.status);
      const orientation = data.pdfConfig?.orientation === 'landscape' ? 'landscape' : 'portrait';
      const doc = new PDFDocument({
        size: pageSizeFromConfig(data.pdfConfig),
        layout: orientation,
        margins: { top: 45, bottom: 55, left: 50, right: 50 },
        bufferPages: true,
        info: {
          Title: `SK-KBM ${data.number || ''}`.trim(),
          Author: data.school?.namaSekolah || ''
        }
      });
      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = doc.page.margins.left;
      const right = doc.page.width - doc.page.margins.right;
      const contentWidth = right - left;
      const bodySize = 9.5;

      function pageBottom() {
        return doc.page.height - doc.page.margins.bottom;
      }

      function ensureSpace(height) {
        if (doc.y + height > pageBottom()) {
          doc.addPage();
        }
      }

      // ===== KOP SEKOLAH =====
      const kopTop = doc.y;
      const logoFile = resolveLogoFile(data.school?.logoPath);
      let textX = left;
      if (logoFile) {
        try {
          doc.image(logoFile, left, kopTop, { fit: [58, 58] });
          textX = left + 70;
        } catch (err) {
          textX = left;
        }
      }
      const kopWidth = right - textX;
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#000000')
        .text(String(data.school?.namaSekolah || 'SEKOLAH').toUpperCase(), textX, kopTop + 4, { width: kopWidth, align: 'center' });
      doc.font('Helvetica').fontSize(9)
        .text(data.school?.alamat || '', textX, doc.y + 2, { width: kopWidth, align: 'center' });
      doc.y = Math.max(doc.y, kopTop + 62);
      doc.moveTo(left, doc.y).lineTo(right, doc.y).lineWidth(1.5).stroke();
      doc.moveTo(left, doc.y + 3.5).lineTo(right, doc.y + 3.5).lineWidth(0.6).stroke();
      doc.y += 14;

      // ===== JUDUL =====
      doc.font('Helvetica-Bold').fontSize(12)
        .text('SURAT KEPUTUSAN KEGIATAN BELAJAR MENGAJAR', left, doc.y, { width: contentWidth, align: 'center' });
      doc.font('Helvetica').fontSize(10)
        .text(`Nomor: ${data.number || '................................'}`, left, doc.y + 2, { width: contentWidth, align: 'center' });
      doc.moveDown(0.6);

      // ===== PEMBUKA =====
      doc.font('Helvetica-Bold').fontSize(bodySize)
        .text(data.signatory?.jabatan || 'Kepala Sekolah', left, doc.y, { width: contentWidth, align: 'center' });
      doc.font('Helvetica').fontSize(bodySize)
        .text(String(data.school?.namaSekolah || ''), left, doc.y, { width: contentWidth, align: 'center' });
      doc.moveDown(0.5);

      function section(label, content, options = {}) {
        const indent = 84;
        const labelWidth = 78;
        const startY = doc.y;
        doc.font('Helvetica-Bold').fontSize(bodySize).text(label, left, startY, { width: labelWidth });
        const labelBottom = doc.y;
        doc.font(options.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bodySize)
          .text(content, left + indent, startY, { width: contentWidth - indent, align: 'justify', lineGap: 1 });
        doc.y = Math.max(doc.y, labelBottom) + 3;
      }

      section('Menimbang', 'bahwa dalam rangka kelancaran pelaksanaan kegiatan belajar mengajar pada tahun pelajaran ' +
        `${data.academicYear || '-'} semester ${data.semester || '-'}, perlu menetapkan pembagian tugas guru pada satuan pendidikan;`);

      section('Mengingat', [
        '1. Undang-Undang Republik Indonesia Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
        '2. Peraturan Pemerintah Republik Indonesia Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan;',
        '3. Peraturan Menteri Pendidikan dan Kebudayaan Nomor 15 Tahun 2018 tentang Pemenuhan Beban Kerja Guru, Kepala Sekolah, dan Pengawas Sekolah;',
        '4. Ketentuan yang berlaku di ' + (data.school?.namaSekolah || 'satuan pendidikan') + ' tentang pembagian tugas mengajar.'
      ].join('\n'));

      section('Memperhatikan', 'Hasil rapat pembagian tugas mengajar dan kesepakatan beban kerja guru pada ' +
        `${data.school?.namaSekolah || 'satuan pendidikan'} tahun pelajaran ${data.academicYear || '-'} semester ${data.semester || '-'};`);

      doc.moveDown(0.5);
      doc.font('Helvetica-Bold').fontSize(bodySize + 0.5)
        .text('MEMUTUSKAN:', left, doc.y, { width: contentWidth, align: 'center' });
      doc.moveDown(0.4);

      doc.font('Helvetica-Bold').fontSize(bodySize).text('Menetapkan', left, doc.y, { width: 84 });
      doc.font('Helvetica').fontSize(bodySize).text(
        `SURAT KEPUTUSAN ${String(data.signatory?.jabatan || 'KEPALA SEKOLAH').toUpperCase()} TENTANG PEMBAGIAN TUGAS GURU DALAM KEGIATAN BELAJAR MENGAJAR TAHUN PELAJARAN ${data.academicYear || '-'} SEMESTER ${String(data.semester || '-').toUpperCase()}`,
        left + 84, doc.y, { width: contentWidth - 84, align: 'justify' }
      );
      doc.moveDown(0.6);

      // ===== TABEL PENUGASAN =====
      const items = (data.items || []).slice().sort((a, b) => {
        const na = a.teacherSnapshot?.nama || '';
        const nb = b.teacherSnapshot?.nama || '';
        const cmp = na.localeCompare(nb, 'id', { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        return (a.sortOrder || 0) - (b.sortOrder || 0) || (a.id || 0) - (b.id || 0);
      });

      const fixed = { no: 26, hours: 32 };
      const remaining = contentWidth - fixed.no - fixed.hours;
      const columns = [
        { label: 'NO', width: fixed.no, align: 'center' },
        { label: 'NAMA GURU / NIP', width: remaining * 0.30, align: 'left' },
        { label: 'MATA PELAJARAN', width: remaining * 0.25, align: 'left' },
        { label: 'ROMBEL / KELAS', width: remaining * 0.17, align: 'left' },
        { label: 'JP', width: fixed.hours, align: 'center' },
        { label: 'KETERANGAN', width: remaining * 0.28, align: 'left' }
      ];

      function drawTableHeader() {
        const fontSize = 8.5;
        doc.font('Helvetica-Bold').fontSize(fontSize);
        let maxH = 18;
        for (const col of columns) {
          const h = doc.heightOfString(col.label, { width: col.width - 8 }) + 8;
          if (h > maxH) maxH = h;
        }
        const y = doc.y;
        let x = left;
        for (const col of columns) {
          doc.rect(x, y, col.width, maxH).lineWidth(0.6).stroke();
          doc.font('Helvetica-Bold').fontSize(fontSize).fillColor('#000000')
            .text(col.label, x + 4, y + 4, { width: col.width - 8, align: 'center' });
          x += col.width;
        }
        doc.y = y + maxH;
      }

      function drawTableRow(cells) {
        const fontSize = 8.5;
        doc.font('Helvetica').fontSize(fontSize);
        const heights = cells.map((text, idx) =>
          doc.heightOfString(String(text || '-'), { width: columns[idx].width - 8 }) + 8
        );
        const rowH = Math.max(20, ...heights);
        if (doc.y + rowH > pageBottom()) {
          doc.addPage();
          drawTableHeader();
        }
        const rowY = doc.y;
        let x = left;
        cells.forEach((text, idx) => {
          const col = columns[idx];
          doc.rect(x, rowY, col.width, rowH).lineWidth(0.5).stroke();
          doc.font('Helvetica').fontSize(fontSize).fillColor('#000000')
            .text(String(text || '-'), x + 4, rowY + 4, { width: col.width - 8, align: col.align });
          x += col.width;
        });
        doc.y = rowY + rowH;
      }

      ensureSpace(40);
      drawTableHeader();

      if (items.length === 0) {
        drawTableRow(['-', 'Belum ada penugasan', '-', '-', '-', '-']);
      } else {
        const seenTeachers = new Set();
        items.forEach((item, idx) => {
          const teacher = item.teacherSnapshot || {};
          const firstForTeacher = !seenTeachers.has(item.teacherId ?? teacher.nama);
          if (firstForTeacher) seenTeachers.add(item.teacherId ?? teacher.nama);
          const teacherCell = firstForTeacher
            ? `${teacher.nama || '-'}${teacher.nip ? `\nNIP. ${teacher.nip}` : ''}`
            : '';
          const notes = [
            (item.assignmentType && item.assignmentType !== 'Mengajar') ? item.assignmentType : '',
            item.notes || ''
          ].filter(Boolean).join(' - ');
          drawTableRow([
            String(idx + 1),
            teacherCell,
            item.subjectSnapshot?.nama || '-',
            item.rombelSnapshot?.nama || '-',
            String(item.teachingHours ?? 0),
            notes || '-'
          ]);
        });
      }

      // ===== REKAP =====
      const summary = data.teacherSummary || [];
      if (summary.length) {
        doc.moveDown(0.8);
        ensureSpace(30);
        doc.font('Helvetica-Bold').fontSize(bodySize).text('Rekap Beban Mengajar Guru:', left, doc.y);
        doc.moveDown(0.2);
        doc.font('Helvetica').fontSize(9);
        summary.forEach((t) => {
          ensureSpace(14);
          doc.text(`- ${t.nama}${t.nip ? ` (NIP. ${t.nip})` : ''}: ${t.totalHours} JP${t.exceeds ? ` (melebihi batas ${data.config?.maxTeachingHours || ''} JP)` : ''}`, left + 10, doc.y, { width: contentWidth - 10 });
        });
      }

      const classSummary = data.classSummary || [];
      if (classSummary.length) {
        doc.moveDown(0.8);
        ensureSpace(30);
        doc.font('Helvetica-Bold').fontSize(bodySize).text('Rekap Jumlah Jam per Kelas:', left, doc.y);
        doc.moveDown(0.2);
        doc.font('Helvetica').fontSize(9);
        classSummary.forEach((c) => {
          ensureSpace(14);
          doc.text(`- ${c.nama}: ${c.totalHours} JP (${c.subjectCount || 0} mapel, ${c.teacherCount || 0} guru)`, left + 10, doc.y, { width: contentWidth - 10 });
        });
      }

      if (data.notes) {
        doc.moveDown(0.6);
        ensureSpace(24);
        doc.font('Helvetica-Bold').fontSize(bodySize).text('Catatan:', left, doc.y);
        doc.font('Helvetica').fontSize(9).text(String(data.notes), left, doc.y + 1, { width: contentWidth, align: 'justify' });
      }

      // ===== TANDA TANGAN =====
      doc.moveDown(1.2);
      ensureSpace(110);
      const sigX = right - 210;
      const sigWidth = 210;
      const sigDate = data.decreeDate || data.finalizedAt || new Date();
      doc.font('Helvetica').fontSize(bodySize)
        .text(`${data.signatory?.tempat ? `${data.signatory.tempat}, ` : ''}${formatTanggalIndo(sigDate)}`, sigX, doc.y, { width: sigWidth });
      doc.text(data.signatory?.jabatan || 'Kepala Sekolah', sigX, doc.y, { width: sigWidth });
      doc.moveDown(2.4);
      doc.font('Helvetica-Bold').fontSize(bodySize)
        .text(data.signatory?.nama || '(..............................)', sigX, doc.y, { width: sigWidth });
      doc.font('Helvetica').fontSize(bodySize)
        .text(`NIP. ${data.signatory?.nip || '-'}`, sigX, doc.y, { width: sigWidth });

      if (!isFinal) {
        doc.moveDown(1);
        doc.font('Helvetica-Oblique').fontSize(8).fillColor('#6B7280')
          .text('Dokumen ini adalah pratinjau. Nomor final baru ditetapkan setelah finalisasi.', left, doc.y, { width: contentWidth });
      }

      // ===== WATERMARK & FOOTER =====
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i += 1) {
        doc.switchToPage(i);
        if (!isFinal) {
          doc.save();
          doc.rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] });
          doc.font('Helvetica-Bold').fontSize(64).fillColor('#E5E7EB')
            .text('PRATINJAU', 0, doc.page.height / 2 - 40, { width: doc.page.width, align: 'center' });
          doc.restore();
        }
        const oldBottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.font('Helvetica').fontSize(8).fillColor('#6B7280')
          .text(`Halaman ${i - range.start + 1} dari ${range.count}`, left, doc.page.height - 30, { width: contentWidth, align: 'right' });
        doc.page.margins.bottom = oldBottom;
        doc.fillColor('#000000');
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { buildPdfBuffer, formatTanggalIndo };
