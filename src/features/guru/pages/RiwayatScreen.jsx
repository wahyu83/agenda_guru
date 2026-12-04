import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppStore } from '../../../lib/store';
import { JENIS_OPTIONS, JENIS_ABBR, JENIS_COLOR, jenisLabel, bobotForMapel, hitungNilaiAkhir } from '../../../lib/nilai';
import { Book, CheckCircle, Clock, Download, FileText, FileSpreadsheet, Edit, Trash2, X, BarChart3, Users } from 'lucide-react';
import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const RiwayatScreen = () => {
  const navigate = useNavigate();
  const { user, riwayatGuru, settings, bobotNilai, fetchRiwayatGuru, updateAgenda, deleteAgenda, deleteAbsensi, updateNilai, deleteNilai, fetchRiwayatNilai, fetchBobotNilai } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = ['agenda', 'absensi', 'nilai'].includes(tabParam) ? tabParam : 'agenda';
  const handleTabChange = (tab) => {
    setSearchParams({ tab }, { replace: true });
  };
  
  // Modal Edit Agenda State
  const [showEditAgenda, setShowEditAgenda] = useState(false);
  const [editAgendaData, setEditAgendaData] = useState({ id: null, materi: '', deskripsi: '', catatan: '' });

  useEffect(() => {
    if (user?.id) {
      fetchRiwayatGuru(user.id);
      fetchRiwayatNilai(user.id);
      fetchBobotNilai(user.id);
    }
  }, [user, fetchRiwayatGuru, fetchRiwayatNilai, fetchBobotNilai]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = String(date.getFullYear()).slice(-2);
    return `${d}/${m}/${y}`;
  };

  const rekapPerKelas = useMemo(() => {
    const map = {};
    riwayatGuru.absensi.forEach(session => {
      const kelasId = session.pengampu?.kelas?.id;
      const kelasNama = session.pengampu?.kelas?.nama || '-';
      const mapelNama = session.pengampu?.mapel?.nama || '-';
      const pId = session.pengampuId;
      if (!map[kelasId]) {
        map[kelasId] = { id: kelasId, nama: kelasNama, mapel: {} };
      }
      if (!map[kelasId].mapel[pId]) {
        map[kelasId].mapel[pId] = { mapel: mapelNama, siswaMap: new Map() };
      }
      session.siswaDetail.forEach(d => {
        const sid = d.siswaId;
        if (!map[kelasId].mapel[pId].siswaMap.has(sid)) {
          map[kelasId].mapel[pId].siswaMap.set(sid, { id: sid, nama: d.siswa.nama, nis: d.siswa.nis, H: 0, S: 0, I: 0, A: 0, T: 0 });
        }
        const s = d.status?.charAt(0);
        const siswa = map[kelasId].mapel[pId].siswaMap.get(sid);
        if (s === 'H') siswa.H++;
        else if (s === 'S') siswa.S++;
        else if (s === 'I') siswa.I++;
        else if (s === 'A') siswa.A++;
        else if (s === 'T') siswa.T++;
      });
    });
    return Object.values(map).sort((a, b) => a.nama.localeCompare(b.nama));
  }, [riwayatGuru.absensi]);

  const [selectedKelasRecap, setSelectedKelasRecap] = useState(null);
  const [selectedRekap, setSelectedRekap] = useState(null);

  // --- CSV EXPORT LOGIC ---
  const handleExportCSV = (filename, data) => {
    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- CSV WITH HEADER ---
  const handleExportCSVWithHeader = (filename, title, columns, data) => {
    let csvRows = [];
    csvRows.push([settings.namaSekolah]);
    csvRows.push([settings.alamat]);
    csvRows.push([]);
    csvRows.push([title]);
    csvRows.push([`Guru: ${user?.nama || '-'}`]);
    csvRows.push([]);
    csvRows.push(columns.map(c => c.header));
    data.forEach(item => {
      csvRows.push(columns.map(c => item[c.key] !== undefined ? item[c.key] : ''));
    });
    handleExportCSV(filename, csvRows);
  };

  // --- PDF EXPORT LOGIC ---
  const handleExportPDF = (filename, title, columns, data) => {
    try {
      const doc = new jsPDF();
      doc.setFontSize(16);
      doc.text(settings.namaSekolah, 105, 15, { align: 'center' });
      doc.setFontSize(10);
      doc.text(settings.alamat, 105, 22, { align: 'center' });
      doc.line(14, 25, 196, 25);
      doc.setFontSize(14);
      doc.text(title, 14, 35);
      doc.setFontSize(10);
      doc.text(`Guru: ${user?.nama || '-'}`, 14, 42);
      autoTable(doc, {
        startY: 47,
        head: [columns.map(c => c.header)],
        body: data.map(item => columns.map(c => item[c.key])),
        styles: { fontSize: 9 },
        headStyles: { fillColor: [43, 62, 80] },
        alternateRowStyles: { fillColor: [245, 245, 245] }
      });
      doc.save(`${filename}.pdf`);
    } catch (error) {
      console.error("Export PDF Error:", error);
      alert("Terjadi kesalahan saat membuat PDF.");
    }
  };

  const exportAgenda = (type) => {
    const formatted = riwayatGuru.agenda.map(a => ({
      Tanggal: formatDate(a.tanggal),
      Kelas: a.pengampu?.kelas?.nama,
      Mapel: a.pengampu?.mapel?.nama,
      Materi: a.materi,
      Deskripsi: a.deskripsi
    }));
    const columns = [
      { header: 'Tanggal', key: 'Tanggal' },
      { header: 'Kelas', key: 'Kelas' },
      { header: 'Mapel', key: 'Mapel' },
      { header: 'Materi', key: 'Materi' },
      { header: 'Deskripsi', key: 'Deskripsi' }
    ];
    if (type === 'csv') {
      handleExportCSVWithHeader('Riwayat_Agenda_Pribadi', 'Riwayat Jurnal Agenda Pribadi', columns, formatted);
    } else {
      handleExportPDF('Riwayat_Agenda_Pribadi', 'Riwayat Jurnal Agenda Pribadi', columns, formatted);
    }
  };

  const exportAbsensi = (type) => {
    const groups = {};
    riwayatGuru.absensi.forEach(session => {
      const pId = session.pengampuId;
      if (!groups[pId]) {
        groups[pId] = { pengampu: session.pengampu, sessions: [], siswaMap: new Map() };
      }
      groups[pId].sessions.push({
        tanggal: formatDate(session.tanggal),
        rawDate: new Date(session.tanggal).getTime(),
        details: session.siswaDetail
      });
      session.siswaDetail.forEach(d => {
        if (!groups[pId].siswaMap.has(d.siswa.id)) {
          groups[pId].siswaMap.set(d.siswa.id, d.siswa);
        }
      });
    });

    const matrices = Object.values(groups).map(group => {
      group.sessions.sort((a, b) => a.rawDate - b.rawDate);
      const dates = group.sessions.map(s => s.tanggal);
      const students = Array.from(group.siswaMap.values()).sort((a, b) => String(a.nis).localeCompare(String(b.nis), undefined, { numeric: true }));
      const matrixData = students.map((siswa, index) => {
        const row = { No: index + 1, Nama: siswa.nama };
        let h = 0, s = 0, i = 0, a = 0, t = 0;
        group.sessions.forEach(session => {
          const detail = session.details.find(d => d.siswaId === siswa.id);
          const statusChar = detail ? detail.status.charAt(0) : '-';
          row[session.tanggal] = statusChar;
          if (statusChar === 'H') h++;
          if (statusChar === 'S') s++;
          if (statusChar === 'I') i++;
          if (statusChar === 'A') a++;
          if (statusChar === 'T') t++;
        });
        row['H'] = h;
        row['S'] = s;
        row['I'] = i;
        row['A'] = a;
        row['T'] = t;
        return row;
      });
      return { kelas: group.pengampu.kelas.nama, mapel: group.pengampu.mapel.nama, guru: user?.nama || '-', dates, matrixData };
    }).sort((a, b) => a.kelas.localeCompare(b.kelas) || a.mapel.localeCompare(b.mapel));

    if (type === 'csv') {
      let csvRows = [];
      matrices.forEach(m => {
        csvRows.push(['Buku Rekapitulasi Absensi Kelas']);
        csvRows.push([`Kelas: ${m.kelas}    Mapel: ${m.mapel}    Guru: ${m.guru}`]);
        csvRows.push(['Keterangan: H=Hadir, S=Sakit, I=Izin, A=Alpa, T=Terlambat']);
        csvRows.push([]);
        const headerRow = ['No', 'Nama Siswa', ...m.dates, 'H', 'S', 'I', 'A', 'T'];
        csvRows.push(headerRow);
        m.matrixData.forEach(row => {
          const dataRow = [row.No, row.Nama];
          m.dates.forEach(date => { dataRow.push(row[date] || '-'); });
          dataRow.push(row.H, row.S, row.I, row.A, row.T);
          csvRows.push(dataRow);
        });
        csvRows.push([]);
        csvRows.push([]);
      });
      handleExportCSV('Riwayat_Absensi_Matrix', csvRows);
    } else {
      try {
        const doc = new jsPDF('landscape');
        matrices.forEach((m, index) => {
          if (index > 0) doc.addPage();
          doc.setFontSize(14);
          doc.text('Buku Rekapitulasi Absensi Kelas', 14, 15);
          doc.setFontSize(10);
          doc.text(`Kelas: ${m.kelas}    Mapel: ${m.mapel}    Guru: ${m.guru}`, 14, 22);
          doc.text('Keterangan: H=Hadir, S=Sakit, I=Izin, A=Alpa, T=Terlambat', 14, 27);
          const columns = [
            { header: 'No', key: 'No' },
            { header: 'Nama Siswa', key: 'Nama' },
            ...m.dates.map(d => ({ header: d.split('/').join('\n'), key: d })),
            { header: 'H', key: 'H' },
            { header: 'S', key: 'S' },
            { header: 'I', key: 'I' },
            { header: 'A', key: 'A' },
            { header: 'T', key: 'T' }
          ];
          autoTable(doc, {
            startY: 32,
            theme: 'grid',
            head: [columns.map(c => c.header)],
            body: m.matrixData.map(item => columns.map(c => item[c.key] !== undefined ? item[c.key] : '')),
            styles: { fontSize: 8, cellPadding: 1, lineColor: [0, 0, 0], lineWidth: 0.1 },
            headStyles: { fillColor: [43, 62, 80], halign: 'center', valign: 'bottom' },
            bodyStyles: { halign: 'center' },
            columnStyles: { 0: { halign: 'center', cellWidth: 10 }, 1: { halign: 'left', cellWidth: 45 } }
          });
        });
        doc.save('Riwayat_Absensi_Matrix.pdf');
      } catch (err) { console.error(err); alert('Gagal export PDF'); }
    }
  };

  // --- NILAI REKAP (Matrix + Nilai Akhir berbobot) ---
  const buildRekapNilai = () => {
    const nilai = riwayatGuru.nilai || [];
    const groups = {};
    nilai.forEach(n => {
      const kelasId = n.pengampu?.kelas?.id ?? n.pengampu?.kelasId;
      const mapelId = n.pengampu?.mapel?.id ?? n.pengampu?.mapelId;
      const key = `${kelasId}-${mapelId}`;
      if (!groups[key]) {
        groups[key] = {
          key,
          kelasId,
          mapelId,
          kelas: n.pengampu?.kelas?.nama || '-',
          mapel: n.pengampu?.mapel?.nama || '-',
          siswaMap: new Map(),
          deskripsiSet: new Set(),
          deskripsiList: []
        };
      }
      const g = groups[key];
      if (!g.siswaMap.has(n.siswaId)) {
        g.siswaMap.set(n.siswaId, { siswa: n.siswa, nilaiMap: new Map(), nilaiByJenis: {} });
      }
      const s = g.siswaMap.get(n.siswaId);
      const j = n.jenis || 'tugas';
      if (!s.nilaiByJenis[j]) s.nilaiByJenis[j] = [];
      s.nilaiByJenis[j].push(n.nilai);
      const descKey = `${j}|${n.deskripsi || '-'}|${formatDate(n.tanggal)}`;
      if (!g.deskripsiSet.has(descKey)) {
        g.deskripsiSet.add(descKey);
        g.deskripsiList.push({ key: descKey, jenis: j, deskripsi: n.deskripsi || '-', tanggal: formatDate(n.tanggal) });
      }
      s.nilaiMap.set(descKey, n.nilai);
    });

    return Object.values(groups).map(g => {
      const bobot = bobotForMapel(bobotNilai, g.mapelId);
      const students = Array.from(g.siswaMap.values())
        .sort((a, b) => String(a.siswa.nis).localeCompare(String(b.siswa.nis), undefined, { numeric: true }));
      const rows = students.map((s, idx) => {
        const avg = {};
        JENIS_OPTIONS.forEach(o => {
          const arr = s.nilaiByJenis[o.value] || [];
          avg[o.value] = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
        });
        const akhir = hitungNilaiAkhir(avg, bobot);
        const row = { No: idx + 1, Nama: s.siswa.nama, NIS: s.siswa.nis };
        g.deskripsiList.forEach(d => {
          const val = s.nilaiMap.get(d.key);
          row[d.key] = val !== undefined ? val : '-';
        });
        JENIS_OPTIONS.forEach(o => { row['avg_' + o.value] = avg[o.value] !== null ? avg[o.value].toFixed(1) : '-'; });
        row['NilaiAkhir'] = akhir !== null ? akhir.toFixed(1) : '-';
        return row;
      });
      return { ...g, bobot, rows };
    });
  };

  const bobotLabel = (bobot) => JENIS_OPTIONS.map(o => `${o.label} ${bobot[o.value]}%`).join(', ');

  // --- NILAI EXPORT (Rekap Matrix) ---
  const exportNilai = (type) => {
    const matrices = buildRekapNilai().sort((a, b) => a.kelas.localeCompare(b.kelas) || a.mapel.localeCompare(b.mapel));
    if (matrices.length === 0) {
      alert('Tidak ada data nilai untuk diekspor.');
      return;
    }

    if (type === 'csv') {
      let csvRows = [];
      matrices.forEach(m => {
        csvRows.push([settings.namaSekolah]);
        csvRows.push([settings.alamat]);
        csvRows.push([]);
        csvRows.push(['Rekap Nilai Siswa']);
        csvRows.push([`Kelas: ${m.kelas}    Mapel: ${m.mapel}    Guru: ${user?.nama || '-'}`]);
        csvRows.push([`Bobot: ${bobotLabel(m.bobot)}`]);
        csvRows.push([]);
        const headerRow = ['No', 'Nama', 'NIS',
          ...m.deskripsiList.map(d => `${JENIS_ABBR[d.jenis] || d.jenis}: ${d.deskripsi}`),
          ...JENIS_OPTIONS.map(o => `${o.abbr} (${m.bobot[o.value]}%)`),
          'Nilai Akhir'];
        csvRows.push(headerRow);
        m.rows.forEach(row => {
          const dataRow = [row.No, row.Nama, row.NIS];
          m.deskripsiList.forEach(d => { dataRow.push(row[d.key]); });
          JENIS_OPTIONS.forEach(o => { dataRow.push(row['avg_' + o.value]); });
          dataRow.push(row['NilaiAkhir']);
          csvRows.push(dataRow);
        });
        csvRows.push([]);
        csvRows.push([]);
      });
      handleExportCSV('Rekap_Nilai_Siswa', csvRows);
    } else {
      try {
        const doc = new jsPDF('landscape');
        matrices.forEach((m, index) => {
          if (index > 0) doc.addPage();
          doc.setFontSize(14);
          doc.text('Rekap Nilai Siswa', 14, 15);
          doc.setFontSize(10);
          doc.text(`Kelas: ${m.kelas}    Mapel: ${m.mapel}    Guru: ${user?.nama || '-'}`, 14, 22);
          doc.text(`Bobot: ${bobotLabel(m.bobot)}`, 14, 27);
          const columns = [
            { header: 'No', key: 'No' },
            { header: 'Nama', key: 'Nama' },
            { header: 'NIS', key: 'NIS' },
            ...m.deskripsiList.map(d => ({ header: `${JENIS_ABBR[d.jenis] || d.jenis}: ${d.deskripsi.length > 8 ? d.deskripsi.substring(0, 8) + '...' : d.deskripsi}`, key: d.key })),
            ...JENIS_OPTIONS.map(o => ({ header: `${o.abbr}\n(${m.bobot[o.value]}%)`, key: 'avg_' + o.value })),
            { header: 'Nilai\nAkhir', key: 'NilaiAkhir' }
          ];
          autoTable(doc, {
            startY: 32,
            theme: 'grid',
            head: [columns.map(c => c.header)],
            body: m.rows.map(item => columns.map(c => item[c.key] !== undefined ? item[c.key] : '')),
            styles: { fontSize: 7, cellPadding: 1, lineColor: [0, 0, 0], lineWidth: 0.1 },
            headStyles: { fillColor: [43, 62, 80], halign: 'center' },
            bodyStyles: { halign: 'center' },
            columnStyles: { 0: { cellWidth: 8 }, 1: { halign: 'left', cellWidth: 35 }, 2: { cellWidth: 20 } }
          });
        });
        doc.save('Rekap_Nilai_Siswa.pdf');
      } catch (err) { console.error(err); alert('Gagal export PDF'); }
    }
  };

  const handleEditAgendaSubmit = async (e) => {
    e.preventDefault();
    try {
      await updateAgenda(editAgendaData.id, { materi: editAgendaData.materi, deskripsi: editAgendaData.deskripsi, catatan: editAgendaData.catatan });
      setShowEditAgenda(false);
      fetchRiwayatGuru(user.id);
      alert('Agenda berhasil diupdate!');
    } catch (error) { alert('Gagal update agenda'); }
  };

  const handleDeleteAgenda = async (id) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus agenda ini secara permanen?')) {
      try { await deleteAgenda(id); fetchRiwayatGuru(user.id); } catch (err) { alert('Gagal menghapus agenda'); }
    }
  };

  const handleDeleteAbsensi = async (id) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus rekap absensi ini secara permanen?')) {
      try { await deleteAbsensi(id); fetchRiwayatGuru(user.id); } catch (err) { alert('Gagal menghapus absensi'); }
    }
  };

  const handleDeleteNilaiSession = async (session) => {
    if (window.confirm(`Hapus semua nilai untuk sesi "${session.deskripsi || session.jenisLabel}"?`)) {
      try {
        for (const n of session.items) {
          await deleteNilai(n.id);
        }
        fetchRiwayatNilai(user.id);
      } catch (err) { alert('Gagal menghapus sesi nilai'); }
    }
  };

  // Group nilai into sessions
  const getNilaiSessions = () => {
    const nilai = riwayatGuru.nilai || [];
    const groups = new Map();
    nilai.forEach(n => {
      const key = `${n.pengampuId}-${n.tanggal}-${n.jenis}-${n.deskripsi || ''}`;
      if (!groups.has(key)) {
        groups.set(key, {
          pengampuId: n.pengampuId,
          kelasId: n.pengampu?.kelas?.id,
          mapelId: n.pengampu?.mapel?.id,
          kelas: n.pengampu?.kelas?.nama,
          mapel: n.pengampu?.mapel?.nama,
          tanggal: n.tanggal,
          jenis: n.jenis,
          jenisLabel: jenisLabel(n.jenis),
          deskripsi: n.deskripsi || '',
          items: [],
          siswaCount: new Set()
        });
      }
      const ses = groups.get(key);
      ses.items.push(n);
      ses.siswaCount.add(n.siswaId);
    });
    return Array.from(groups.values()).sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal));
  };

  const activeExport = activeTab === 'agenda' ? exportAgenda : activeTab === 'absensi' ? exportAbsensi : exportNilai;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>Riwayat Mengajar</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Catatan jurnal agenda, absensi, dan nilai Anda.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => activeExport('pdf')} className="btn btn-primary" style={{ padding: '0.5rem', backgroundColor: '#e74c3c', border: 'none' }} title="Export PDF">
            <FileText size={16} />
          </button>
          <button onClick={() => activeExport('csv')} className="btn btn-secondary" style={{ padding: '0.5rem', color: '#27ae60', borderColor: '#27ae60' }} title="Export CSV">
            <FileSpreadsheet size={16} />
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', marginBottom: '0.5rem' }}>
        {['agenda', 'absensi', 'nilai'].map(tab => (
          <button key={tab} onClick={() => handleTabChange(tab)}
            style={{ flex: 1, padding: '0.75rem', border: 'none', background: 'none', borderBottom: activeTab === tab ? '2px solid var(--primary)' : '2px solid transparent', color: activeTab === tab ? 'var(--primary)' : 'var(--text-muted)', fontWeight: activeTab === tab ? '600' : '500', fontSize: '0.8125rem' }}
          >
            {tab === 'agenda' ? 'Jurnal Agenda' : tab === 'absensi' ? 'Riwayat Absensi' : 'Nilai'}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {activeTab === 'agenda' && (
          riwayatGuru.agenda.length === 0 ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada riwayat agenda.</div>
          ) : (
            riwayatGuru.agenda.map((item) => (
              <div key={item.id} className="card" style={{ padding: '1rem' }}>
                <div className="flex justify-between items-start" style={{ marginBottom: '0.5rem' }}>
                  <div>
                    <h3 style={{ fontWeight: '600', fontSize: '1rem', color: 'var(--primary)' }}>{item.pengampu?.kelas?.nama} - {item.pengampu?.mapel?.nama}</h3>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Clock size={12} /> {formatDate(item.tanggal)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setEditAgendaData({ id: item.id, materi: item.materi, deskripsi: item.deskripsi, catatan: item.catatan || '' }); setShowEditAgenda(true); }}
                      className="text-info hover:text-primary transition-colors bg-transparent border-none cursor-pointer"><Edit size={18} /></button>
                    <button onClick={() => handleDeleteAgenda(item.id)}
                      className="text-danger hover:opacity-80 transition-colors bg-transparent border-none cursor-pointer"><Trash2 size={18} /></button>
                  </div>
                </div>
                <p style={{ fontSize: '0.875rem', fontWeight: '500' }}>{item.materi}</p>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{item.deskripsi}</p>
              </div>
            ))
          )
        )}

        {activeTab === 'absensi' && (
          riwayatGuru.absensi.length === 0 ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada riwayat absensi.</div>
          ) : (
            <div>
              {/* Kelas Selector */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.875rem', fontWeight: '500' }}>Pilih Kelas untuk Rekap</label>
                <select
                  className="input"
                  value={selectedKelasRecap || ''}
                  onChange={e => setSelectedKelasRecap(e.target.value ? parseInt(e.target.value) : null)}
                >
                  <option value="">-- Pilih Kelas --</option>
                  {rekapPerKelas.map(k => (
                    <option key={k.id} value={k.id}>{k.nama}</option>
                  ))}
                </select>
              </div>

              {/* Recap Table */}
              {selectedKelasRecap && (() => {
                const kelas = rekapPerKelas.find(k => k.id === selectedKelasRecap);
                if (!kelas) return null;
                return (
                  <div style={{ marginBottom: '1.5rem' }}>
                    {Object.entries(kelas.mapel).map(([pId, mp]) => {
                      const siswaList = Array.from(mp.siswaMap.values())
                        .sort((a, b) => String(a.nis).localeCompare(String(b.nis), undefined, { numeric: true }));
                      const totalH = siswaList.reduce((sum, s) => sum + s.H, 0);
                      const totalS = siswaList.reduce((sum, s) => sum + s.S, 0);
                      const totalI = siswaList.reduce((sum, s) => sum + s.I, 0);
                      const totalA = siswaList.reduce((sum, s) => sum + s.A, 0);
                      const totalT = siswaList.reduce((sum, s) => sum + s.T, 0);
                      return (
                        <div key={pId} className="card" style={{ overflow: 'hidden', marginBottom: '1rem' }}>
                          <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--surface-hover)' }}>
                            <h3 style={{ fontSize: '0.9rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <Users size={16} /> {kelas.nama} — {mp.mapel}
                            </h3>
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginTop: '0.25rem' }}>H=Hadir, S=Sakit, I=Izin, A=Alpa, T=Terlambat</p>
                          </div>
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                              <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--surface-hover)' }}>
                                  <th style={{ padding: '0.5rem 0.75rem', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'center' }}>No</th>
                                  <th style={{ padding: '0.5rem 0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>Nama Siswa</th>
                                  <th style={{ padding: '0.5rem', color: 'var(--secondary-hover)', fontWeight: '600', textAlign: 'center' }}>Hadir</th>
                                  <th style={{ padding: '0.5rem', color: 'var(--warning)', fontWeight: '600', textAlign: 'center' }}>Sakit</th>
                                  <th style={{ padding: '0.5rem', color: 'var(--info)', fontWeight: '600', textAlign: 'center' }}>Izin</th>
                                  <th style={{ padding: '0.5rem', color: 'var(--danger)', fontWeight: '600', textAlign: 'center' }}>Alpa</th>
                                  <th style={{ padding: '0.5rem', color: 'var(--primary)', fontWeight: '600', textAlign: 'center' }}>Terlambat</th>
                                </tr>
                              </thead>
                              <tbody>
                                {siswaList.map((siswa, idx) => (
                                  <tr key={siswa.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center', color: 'var(--text-muted)' }}>{idx + 1}</td>
                                    <td style={{ padding: '0.5rem 0.75rem', fontWeight: '500' }}>{siswa.nama}</td>
                                    <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '600', color: 'var(--secondary-hover)' }}>{siswa.H}</td>
                                    <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '600', color: 'var(--warning)' }}>{siswa.S}</td>
                                    <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '600', color: 'var(--info)' }}>{siswa.I}</td>
                                    <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '600', color: 'var(--danger)' }}>{siswa.A}</td>
                                    <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '600', color: 'var(--primary)' }}>{siswa.T}</td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr style={{ borderTop: '2px solid var(--border-color)', backgroundColor: 'var(--surface-hover)', fontWeight: 'bold' }}>
                                  <td style={{ padding: '0.5rem 0.75rem' }} colSpan={2}>TOTAL</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'center', color: 'var(--secondary-hover)' }}>{totalH}</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'center', color: 'var(--warning)' }}>{totalS}</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'center', color: 'var(--info)' }}>{totalI}</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'center', color: 'var(--danger)' }}>{totalA}</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'center', color: 'var(--primary)' }}>{totalT}</td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '1rem 0' }} />
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Riwayat Absensi Harian</p>

              {!selectedKelasRecap ? (
                <div className="card" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>Pilih kelas di atas untuk melihat riwayat absensi harian.</div>
              ) : riwayatGuru.absensi
                .filter(item => item.pengampu?.kelas?.id === selectedKelasRecap)
                .map((item) => (
                <div key={item.id} className="card" style={{ padding: '1rem' }}>
                  <div className="flex justify-between items-start" style={{ marginBottom: '0.5rem' }}>
                    <div>
                      <h3 style={{ fontWeight: '600', fontSize: '1rem', color: 'var(--primary)' }}>{item.pengampu?.kelas?.nama} - {item.pengampu?.mapel?.nama}</h3>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Clock size={12} /> {formatDate(item.tanggal)}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => navigate(`/guru/absensi-edit/${item.id}`)}
                        className="text-info hover:text-primary transition-colors bg-transparent border-none cursor-pointer"><Edit size={18} /></button>
                      <button onClick={() => handleDeleteAbsensi(item.id)}
                        className="text-danger hover:opacity-80 transition-colors bg-transparent border-none cursor-pointer"><Trash2 size={18} /></button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-success mt-2">
                    <CheckCircle size={16} /> <span style={{ fontSize: '0.875rem', fontWeight: '500' }}>Absensi telah diisi</span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'nilai' && (
          (riwayatGuru.nilai || []).length === 0 ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <BarChart3 size={32} style={{ margin: '0 auto 0.5rem', opacity: 0.3 }} />
              Belum ada riwayat nilai.
            </div>
          ) : (
            <>
              {(() => {
                const matrices = buildRekapNilai();
                if (matrices.length === 0) return null;
                const sel = matrices.find(m => m.key === selectedRekap) || matrices[0];
                const th = { padding: '0.5rem', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'center', whiteSpace: 'nowrap' };
                const td = { padding: '0.5rem', textAlign: 'center' };
                const selectedSessions = getNilaiSessions().filter(s => s.kelasId === sel.kelasId && s.mapelId === sel.mapelId);
                return (
                  <>
                  <div className="card" style={{ padding: '0.75rem', marginBottom: '0.75rem' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>Rekap Nilai Akhir</h3>
                    <select className="input" value={sel.key} onChange={(e) => setSelectedRekap(e.target.value)} style={{ marginBottom: '0.5rem' }}>
                      {matrices.map(m => <option key={m.key} value={m.key}>{m.kelas} - {m.mapel}</option>)}
                    </select>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Bobot: {bobotLabel(sel.bobot)}</p>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--surface-hover)' }}>
                            <th style={th}>No</th>
                            <th style={{ ...th, textAlign: 'left' }}>Nama</th>
                            {JENIS_OPTIONS.map(o => <th key={o.value} style={th}>{o.abbr}<br />({sel.bobot[o.value]}%)</th>)}
                            <th style={{ ...th, color: 'var(--primary)' }}>Nilai Akhir</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sel.rows.map(r => (
                            <tr key={r.NIS} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={td}>{r.No}</td>
                              <td style={{ ...td, textAlign: 'left', fontWeight: '500' }}>
                                {r.Nama}
                                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{r.NIS}</div>
                              </td>
                              {JENIS_OPTIONS.map(o => <td key={o.value} style={td}>{r['avg_' + o.value]}</td>)}
                              <td style={{ ...td, fontWeight: '700', color: 'var(--primary)' }}>{r.NilaiAkhir}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Riwayat Penilaian {sel.kelas} - {sel.mapel}</p>
                  {selectedSessions.length === 0 ? (
                    <div className="card" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>Belum ada riwayat penilaian untuk kelas dan mapel ini.</div>
                  ) : selectedSessions.map((session, idx) => (
              <div key={idx} className="card" style={{ padding: '1rem', cursor: 'pointer' }}
                onClick={() => navigate(`/guru/nilai-edit?pengampuId=${session.pengampuId}&tanggal=${session.tanggal}&jenis=${session.jenis}&deskripsi=${encodeURIComponent(session.deskripsi)}&kelasId=${session.kelasId}`)}>
                <div className="flex justify-between items-start">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontWeight: '600', fontSize: '0.875rem', color: 'var(--primary)' }}>
                      {session.kelas} - {session.mapel}
                    </h3>
                    <div className="flex items-center gap-3" style={{ marginTop: '0.25rem' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Clock size={12} /> {formatDate(session.tanggal)}
                      </span>
                      <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.5rem', borderRadius: 'var(--radius-full)', backgroundColor: `${JENIS_COLOR[session.jenis] || 'var(--info)'}20`, color: JENIS_COLOR[session.jenis] || 'var(--info)', fontWeight: '600' }}>
                        {session.jenisLabel}
                      </span>
                      {session.deskripsi && (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{session.deskripsi}</span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.75rem', marginTop: '0.25rem', color: 'var(--text-muted)' }}>
                      {session.siswaCount.size} siswa telah dinilai
                    </p>
                  </div>
                  <div className="flex gap-2" style={{ flexShrink: 0, marginLeft: '0.5rem' }} onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => navigate(`/guru/nilai-edit?pengampuId=${session.pengampuId}&tanggal=${session.tanggal}&jenis=${session.jenis}&deskripsi=${encodeURIComponent(session.deskripsi)}&kelasId=${session.kelasId}`)}
                      className="text-info hover:text-primary transition-colors bg-transparent border-none cursor-pointer"><Edit size={16} /></button>
                    <button onClick={() => handleDeleteNilaiSession(session)}
                      className="text-danger hover:opacity-80 transition-colors bg-transparent border-none cursor-pointer"><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
                  ))}
                  </>
                );
              })()}
            </>
          )
        )}
      </div>

      {/* Modal Edit Agenda */}
      {showEditAgenda && (
        <div className="modal-backdrop">
          <div className="modal-content animate-fade-in" style={{ width: '100%', maxWidth: '500px' }}>
            <div className="flex justify-between items-center" style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>Edit Agenda</h2>
              <button onClick={() => setShowEditAgenda(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={24} color="var(--text-muted)" />
              </button>
            </div>
            <form onSubmit={handleEditAgendaSubmit} className="flex flex-col gap-4">
              <div>
                <label className="label">Materi Pokok</label>
                <input type="text" className="input" value={editAgendaData.materi}
                  onChange={(e) => setEditAgendaData({...editAgendaData, materi: e.target.value})} required />
              </div>
              <div>
                <label className="label">Deskripsi Kegiatan</label>
                <textarea className="input" rows="3" value={editAgendaData.deskripsi}
                  onChange={(e) => setEditAgendaData({...editAgendaData, deskripsi: e.target.value})} required />
              </div>
              <div>
                <label className="label">Catatan Tambahan (Opsional)</label>
                <textarea className="input" rows="2" value={editAgendaData.catatan}
                  onChange={(e) => setEditAgendaData({...editAgendaData, catatan: e.target.value})} />
              </div>
              <div className="flex justify-end gap-3" style={{ marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowEditAgenda(false)} className="btn btn-secondary">Batal</button>
                <button type="submit" className="btn btn-primary">Simpan Perubahan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RiwayatScreen;
