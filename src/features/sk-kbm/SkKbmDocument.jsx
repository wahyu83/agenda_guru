import { formatTanggal } from '../../lib/skKbm';

const SkKbmDocument = ({ doc, isFinal }) => {
  if (!doc) return null;

  const items = [...(doc.items || [])].sort((a, b) => {
    const cmp = String(a.teacherSnapshot?.nama || '').localeCompare(
      String(b.teacherSnapshot?.nama || ''),
      'id',
      { sensitivity: 'base' }
    );
    if (cmp !== 0) return cmp;
    return (a.sortOrder || 0) - (b.sortOrder || 0) || (a.id || 0) - (b.id || 0);
  });

  const seenTeachers = new Set();
  const school = doc.school || {};
  const signatory = doc.signatory || {};

  return (
    <div className="sk-print-area" style={{
      backgroundColor: '#fff',
      color: '#000',
      fontFamily: 'Arial, Helvetica, sans-serif',
      fontSize: '12px',
      lineHeight: 1.55,
      padding: '36px 40px',
      maxWidth: '900px',
      margin: '0 auto',
      boxShadow: 'var(--shadow-md)',
      border: '1px solid var(--border-color)',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {!isFinal && (
        <div style={{
          position: 'absolute',
          top: '45%',
          left: '-10%',
          right: '-10%',
          textAlign: 'center',
          fontSize: '72px',
          fontWeight: 'bold',
          color: 'rgba(0,0,0,0.06)',
          transform: 'rotate(-30deg)',
          pointerEvents: 'none',
          letterSpacing: '8px'
        }}>
          PRATINJAU
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', position: 'relative' }}>
        {school.logoPath && (
          <img
            src={school.logoPath}
            alt="Logo"
            style={{ width: '64px', height: '64px', objectFit: 'contain', flexShrink: 0 }}
          />
        )}
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: '16px', fontWeight: 'bold', textTransform: 'uppercase' }}>
            {school.namaSekolah || 'SEKOLAH'}
          </div>
          <div style={{ fontSize: '11px' }}>{school.alamat || ''}</div>
        </div>
        {school.logoPath && <div style={{ width: '64px', flexShrink: 0 }} />}
      </div>

      <div style={{ borderTop: '2px solid #000', borderBottom: '1px solid #000', height: '5px', margin: '10px 0 16px' }} />

      <div style={{ textAlign: 'center', marginBottom: '14px' }}>
        <div style={{ fontSize: '14px', fontWeight: 'bold' }}>SURAT KEPUTUSAN KEGIATAN BELAJAR MENGAJAR</div>
        <div style={{ fontSize: '12px' }}>Nomor: {doc.number || '................................'}</div>
        <div style={{ marginTop: '8px', fontWeight: 'bold' }}>{signatory.jabatan || 'Kepala Sekolah'}</div>
        <div>{school.namaSekolah || ''}</div>
      </div>

      <div style={{ marginBottom: '8px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <div style={{ width: '84px', fontWeight: 'bold', flexShrink: 0 }}>Menimbang</div>
          <div style={{ flex: 1, textAlign: 'justify' }}>
            bahwa dalam rangka kelancaran pelaksanaan kegiatan belajar mengajar pada tahun pelajaran {doc.academicYear || '-'} semester {doc.semester || '-'}, perlu menetapkan pembagian tugas guru pada satuan pendidikan;
          </div>
        </div>
      </div>
      <div style={{ marginBottom: '8px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <div style={{ width: '84px', fontWeight: 'bold', flexShrink: 0 }}>Mengingat</div>
          <div style={{ flex: 1 }}>
            <div>1. Undang-Undang Republik Indonesia Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;</div>
            <div>2. Peraturan Pemerintah Republik Indonesia Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan;</div>
            <div>3. Peraturan Menteri Pendidikan dan Kebudayaan Nomor 15 Tahun 2018 tentang Pemenuhan Beban Kerja Guru, Kepala Sekolah, dan Pengawas Sekolah;</div>
            <div>4. Ketentuan yang berlaku di {school.namaSekolah || 'satuan pendidikan'} tentang pembagian tugas mengajar.</div>
          </div>
        </div>
      </div>
      <div style={{ marginBottom: '10px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <div style={{ width: '84px', fontWeight: 'bold', flexShrink: 0 }}>Memperhatikan</div>
          <div style={{ flex: 1, textAlign: 'justify' }}>
            Hasil rapat pembagian tugas mengajar dan kesepakatan beban kerja guru pada {school.namaSekolah || 'satuan pendidikan'} tahun pelajaran {doc.academicYear || '-'} semester {doc.semester || '-'};
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'center', fontWeight: 'bold', margin: '10px 0 6px' }}>MEMUTUSKAN:</div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <div style={{ width: '84px', fontWeight: 'bold', flexShrink: 0 }}>Menetapkan</div>
        <div style={{ flex: 1, textAlign: 'justify' }}>
          SURAT KEPUTUSAN {String(signatory.jabatan || 'KEPALA SEKOLAH').toUpperCase()} TENTANG PEMBAGIAN TUGAS GURU DALAM KEGIATAN BELAJAR MENGAJAR TAHUN PELAJARAN {doc.academicYear || '-'} SEMESTER {String(doc.semester || '-').toUpperCase()}
        </div>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '14px' }}>
        <thead>
          <tr style={{ backgroundColor: '#f3f4f6' }}>
            <th style={{ border: '1px solid #000', padding: '5px', width: '32px' }}>NO</th>
            <th style={{ border: '1px solid #000', padding: '5px' }}>NAMA GURU / NIP</th>
            <th style={{ border: '1px solid #000', padding: '5px' }}>MATA PELAJARAN</th>
            <th style={{ border: '1px solid #000', padding: '5px' }}>ROMBEL / KELAS</th>
            <th style={{ border: '1px solid #000', padding: '5px', width: '40px' }}>JP</th>
            <th style={{ border: '1px solid #000', padding: '5px', width: '18%' }}>KETERANGAN</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr>
              <td colSpan={6} style={{ border: '1px solid #000', padding: '10px', textAlign: 'center' }}>
                Belum ada penugasan
              </td>
            </tr>
          )}
          {items.map((item, idx) => {
            const teacher = item.teacherSnapshot || {};
            const key = item.teacherId ?? teacher.nama;
            const firstForTeacher = !seenTeachers.has(key);
            if (firstForTeacher) seenTeachers.add(key);
            const noteParts = [
              item.assignmentType && item.assignmentType !== 'Mengajar' ? item.assignmentType : '',
              item.notes || ''
            ].filter(Boolean);
            return (
              <tr key={item.id || idx}>
                <td style={{ border: '1px solid #000', padding: '5px', textAlign: 'center' }}>{idx + 1}</td>
                <td style={{ border: '1px solid #000', padding: '5px' }}>
                  {firstForTeacher && (
                    <>
                      <div style={{ fontWeight: '600' }}>{teacher.nama || '-'}</div>
                      {teacher.nip && <div style={{ fontSize: '10px' }}>NIP. {teacher.nip}</div>}
                    </>
                  )}
                </td>
                <td style={{ border: '1px solid #000', padding: '5px' }}>{item.subjectSnapshot?.nama || '-'}</td>
                <td style={{ border: '1px solid #000', padding: '5px' }}>{item.rombelSnapshot?.nama || '-'}</td>
                <td style={{ border: '1px solid #000', padding: '5px', textAlign: 'center' }}>{item.teachingHours ?? 0}</td>
                <td style={{ border: '1px solid #000', padding: '5px' }}>{noteParts.join(' - ') || '-'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {doc.teacherSummary && doc.teacherSummary.length > 0 && (
        <div style={{ marginBottom: '10px' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '2px' }}>Rekap Beban Mengajar Guru:</div>
          {doc.teacherSummary.map((t, idx) => (
            <div key={idx} style={{ fontSize: '11px' }}>
              - {t.nama}{t.nip ? ` (NIP. ${t.nip})` : ''}: {t.totalHours} JP{t.exceeds ? ` (melebihi batas ${doc.maxTeachingHours || doc.config?.maxTeachingHours || ''} JP)` : ''}
            </div>
          ))}
        </div>
      )}

      {doc.classSummary && doc.classSummary.length > 0 && (
        <div style={{ marginBottom: '10px' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '2px' }}>Rekap Jumlah Jam per Kelas:</div>
          {doc.classSummary.map((c, idx) => (
            <div key={idx} style={{ fontSize: '11px' }}>
              - {c.nama}: {c.totalHours} JP ({c.subjectCount} mapel, {c.teacherCount} guru)
            </div>
          ))}
        </div>
      )}

      {doc.notes && (
        <div style={{ marginBottom: '10px' }}>
          <div style={{ fontWeight: 'bold' }}>Catatan:</div>
          <div style={{ textAlign: 'justify' }}>{doc.notes}</div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
        <div style={{ width: '240px', fontSize: '12px' }}>
          <div>{signatory.tempat ? `${signatory.tempat}, ` : ''}{formatTanggal(doc.decreeDate || doc.finalizedAt || new Date())}</div>
          <div>{signatory.jabatan || 'Kepala Sekolah'}</div>
          <div style={{ height: '56px' }} />
          <div style={{ fontWeight: 'bold', textDecoration: 'underline' }}>{signatory.nama || '(..............................)'}</div>
          <div>NIP. {signatory.nip || '-'}</div>
        </div>
      </div>

      {!isFinal && (
        <div style={{ marginTop: '14px', fontSize: '10px', color: '#6b7280', fontStyle: 'italic' }}>
          Dokumen ini adalah pratinjau. Nomor final baru ditetapkan setelah finalisasi.
        </div>
      )}
    </div>
  );
};

export default SkKbmDocument;
