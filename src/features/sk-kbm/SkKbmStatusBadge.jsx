import { SK_KBM_STATUS } from '../../lib/skKbm';

const SkKbmStatusBadge = ({ status }) => {
  const meta = SK_KBM_STATUS[status] || {
    label: status || '-',
    color: 'var(--text-muted)',
    bg: 'var(--surface-hover)'
  };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.15rem 0.6rem',
        borderRadius: 'var(--radius-full)',
        fontSize: '0.75rem',
        fontWeight: '600',
        color: meta.color,
        backgroundColor: meta.bg,
        whiteSpace: 'nowrap'
      }}
    >
      {meta.label}
    </span>
  );
};

export default SkKbmStatusBadge;
