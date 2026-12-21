import { X } from 'lucide-react';

const Modal = ({ title, onClose, children, width = '520px' }) => (
  <div
    onClick={onClose}
    style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '1rem'
    }}
  >
    <div
      className="card"
      onClick={(e) => e.stopPropagation()}
      style={{
        width: '100%',
        maxWidth: width,
        maxHeight: '90vh',
        overflowY: 'auto',
        padding: '1.5rem',
        backgroundColor: 'var(--surface-color)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: 'bold' }}>{title}</h2>
        <button className="btn btn-secondary" style={{ padding: '0.35rem' }} onClick={onClose} type="button">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  </div>
);

export default Modal;
