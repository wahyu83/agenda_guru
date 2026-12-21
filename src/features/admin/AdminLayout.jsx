import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Calendar, Users, BookOpen, GraduationCap, FileText, LogOut, Clock, Settings, DatabaseBackup, QrCode, FileSignature, Archive } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import ProfileModal from '../../components/ProfileModal';

const AdminLayout = () => {
  const navigate = useNavigate();
  const { user, settings, setUser, fetchMasterData, fetchSettings } = useAppStore();
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    if (!user) {
      navigate('/login', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (user && user.role === 'admin') {
      fetchMasterData();
      fetchSettings();
    }
  }, [user, fetchMasterData, fetchSettings]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    navigate('/login', { replace: true });
  };

  const allNavItems = [
    { name: 'Dashboard', path: '/admin', icon: <LayoutDashboard size={20} />, exact: true, adminOnly: true },
    { name: 'Tahun Pelajaran', path: '/admin/tahun-pelajaran', icon: <Calendar size={20} />, adminOnly: true },
    { name: 'Data Guru', path: '/admin/guru', icon: <Users size={20} />, adminOnly: true },
    { name: 'Mata Pelajaran', path: '/admin/mapel', icon: <BookOpen size={20} />, adminOnly: true },
    { name: 'Data Kelas', path: '/admin/kelas', icon: <LayoutDashboard size={20} />, adminOnly: true },
    { name: 'Data Siswa', path: '/admin/siswa', icon: <GraduationCap size={20} />, adminOnly: true },
    { name: 'Absensi QR', path: '/admin/absensi-qr', icon: <QrCode size={20} />, adminOnly: true },
    { name: 'Laporan Absensi', path: '/admin/laporan-absensi', icon: <FileText size={20} />, adminOnly: true },
    { name: 'Laporan', path: '/admin/laporan', icon: <FileText size={20} />, adminOnly: true },
    { name: 'SK-KBM', path: '/admin/sk-kbm', icon: <FileSignature size={20} />, exact: true },
    { name: 'Arsip SK', path: '/admin/sk-kbm/arsip', icon: <Archive size={20} /> },
    { name: 'Konfigurasi SK', path: '/admin/sk-kbm/config', icon: <Settings size={20} />, adminOnly: true },
    { name: 'Jam Pelajaran', path: '/admin/jam-pelajaran', icon: <Clock size={20} />, adminOnly: true },
    { name: 'Pengaturan Sekolah', path: '/admin/settings', icon: <Settings size={20} />, adminOnly: true },
    { name: 'Backup Database', path: '/admin/backup', icon: <DatabaseBackup size={20} />, adminOnly: true },
  ];
  const isAdmin = user?.role === 'admin';
  const navItems = allNavItems.filter((item) => isAdmin || !item.adminOnly);

  return (
    <div className="admin-layout bg-gray-50">
      {/* Sidebar */}
      <div className="admin-sidebar shadow-md">
        <div style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
          {settings.logoPath ? (
            <img src={settings.logoPath} alt={settings.namaSekolah} style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: 'var(--radius-md)', backgroundColor: 'white', padding: '0.25rem' }} />
          ) : (
            <div style={{ padding: '0.5rem', backgroundColor: 'var(--primary)', borderRadius: 'var(--radius-md)', color: 'white' }}>
              <BookOpen size={24} />
            </div>
          )}
          <span style={{ fontWeight: 'bold', fontSize: '1.125rem' }}>{settings.namaSekolah}</span>
        </div>
        
        <nav style={{ padding: '1rem 0', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              end={item.exact}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem 1.5rem',
                textDecoration: 'none',
                color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                backgroundColor: isActive ? 'var(--primary-light)' : 'transparent',
                borderRight: isActive ? '3px solid var(--primary)' : '3px solid transparent',
                fontWeight: isActive ? '600' : '500',
                transition: 'all var(--transition-fast)'
              })}
            >
              {item.icon}
              {item.name}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: '1rem', borderTop: '1px solid var(--border-color)' }}>
          <button 
            onClick={handleLogout}
            className="btn btn-secondary w-full"
            style={{ color: 'var(--danger)', borderColor: 'var(--border-color)' }}
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="admin-main">
        <header className="admin-header">
          <h2 style={{ fontSize: '1.25rem', fontWeight: '600' }}>Sistem Absensi & Agenda</h2>
          <div 
            style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}
            className="hover:bg-gray-100 transition-colors"
            onClick={() => setShowProfile(true)}
          >
            <span style={{ fontWeight: '500' }}>Halo, {user?.nama || 'Administrator'}</span>
            <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'var(--primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {(user?.nama || 'A')[0].toUpperCase()}
            </div>
          </div>
        </header>
        <main className="admin-content animate-fade-in">
          <Outlet />
        </main>
      </div>

      {showProfile && user && (
        <ProfileModal user={user} onClose={() => setShowProfile(false)} />
      )}
    </div>
  );
};

export default AdminLayout;
