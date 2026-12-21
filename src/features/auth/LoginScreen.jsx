import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore, API_BASE } from '../../lib/store';
import arahanImg from '../../../arahan.jpg';


const LoginScreen = () => {
  const navigate = useNavigate();
  const { user, settings, setUser, fetchSettings } = useAppStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (user) {
      if (user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (user.role === 'kepala_sekolah') {
        navigate('/admin/sk-kbm', { replace: true });
      } else if (user.role === 'guru_piket') {
        navigate('/piket', { replace: true });
      } else if (user.role === 'guru_bk') {
        navigate('/bk', { replace: true });
      } else if (user.role === 'petugas_absensi') {
        navigate('/absensi', { replace: true });
      } else {
        navigate('/guru', { replace: true });
      }
    }
  }, [user, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {

        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Login gagal');
      }

      // Simpan token
      localStorage.setItem('token', data.token);
      const userData = { role: data.role, nama: data.nama, id: data.id, nip: data.nip };
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);

      if (data.role === 'admin') {
        navigate('/admin');
      } else if (data.role === 'kepala_sekolah') {
        navigate('/admin/sk-kbm');
      } else if (data.role === 'guru_piket') {
        navigate('/piket');
      } else if (data.role === 'guru_bk') {
        navigate('/bk');
      } else if (data.role === 'petugas_absensi') {
        navigate('/absensi');
      } else {
        navigate('/guru');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center h-screen" style={{
      background: 'linear-gradient(135deg, var(--primary-light) 0%, var(--secondary-light) 100%)'
    }}>
      <div className="glass card animate-fade-in" style={{ width: '100%', maxWidth: '400px', padding: '2rem' }}>
        <div className="flex flex-col items-center justify-center gap-2" style={{ marginBottom: '2rem' }}>
          <img src={settings.logoPath || arahanImg} alt={settings.namaSekolah} style={{ width: '80px', height: '80px', borderRadius: 'var(--radius-md)', objectFit: 'cover' }} />
          <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold', textAlign: 'center', lineHeight: '1.2' }}>
            Agenda Guru <br />
            <span style={{ fontSize: '1rem', fontWeight: '500', color: 'var(--primary)' }}>{settings.namaSekolah}</span>
          </h1>


          <p style={{ color: 'var(--text-muted)' }}>Sign in to continue</p>
        </div>

        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '500' }}>Username / Email</label>
            <input 
              type="text" 
              className="input" 
              placeholder="Masukkan NIP atau Username" 
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required 
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500', color: 'var(--text)' }}>Password</label>
            <input 
              type="password" 
              className="input" 
              placeholder="Masukkan password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required 
            />
          </div>
          
          {errorMsg && (
            <div style={{ color: 'var(--danger)', fontSize: '0.875rem', marginTop: '-0.5rem', marginBottom: '0.5rem' }}>
              {errorMsg}
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ marginTop: '1rem', padding: '0.875rem' }} disabled={isLoading}>
            {isLoading ? 'Memeriksa...' : 'Sign In'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          Created by "WA-13@Netura"
        </p>
      </div>
    </div>
  );
};

export default LoginScreen;
