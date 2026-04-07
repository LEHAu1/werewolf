/**
 * RoleBadge — Displays role with icon, color, and optional description
 */

const ROLE_META = {
  Werewolf: { icon: '🐺', label: 'Ma Sói', colorClass: 'badge-wolf', team: 'wolf', short: 'Sói' },
  Seer:     { icon: '🔮', label: 'Tiên Tri', colorClass: 'badge-seer', team: 'village', short: 'Tiên Tri' },
  Witch:    { icon: '🧙‍♀️', label: 'Phù Thủy', colorClass: 'badge-witch', team: 'village', short: 'Phù Thủy' },
  Guard:    { icon: '🛡️', label: 'Hiệp Sĩ', colorClass: 'badge-guard', team: 'village', short: 'Hiệp Sĩ' },
  Cupid:    { icon: '💘', label: 'Thần Tình Yêu', colorClass: 'badge-cupid', team: 'village', short: 'Cupid' },
  Hunter:   { icon: '🏹', label: 'Thợ Săn', colorClass: 'badge-hunter', team: 'village', short: 'Thợ Săn' },
  Villager: { icon: '👨‍🌾', label: 'Dân Làng', colorClass: 'badge-villager', team: 'village', short: 'Dân' },
};

export function getRoleMeta(role) {
  return ROLE_META[role] || { icon: '❓', label: role, colorClass: 'badge-villager', team: 'village', short: role };
}

/**
 * Inline badge (for player lists, etc.)
 */
export function RoleBadge({ role, showLabel = true }) {
  const meta = getRoleMeta(role);
  return (
    <span className={`badge ${meta.colorClass}`}>
      {meta.icon} {showLabel && meta.short}
    </span>
  );
}

/**
 * Large role card for role reveal screen
 */
export function RoleCard({ role, description, teammates = [] }) {
  const meta = getRoleMeta(role);
  return (
    <div className="role-card role-reveal" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: '4rem', marginBottom: '12px' }}>{meta.icon}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 700, marginBottom: '8px' }}>
        {meta.label}
      </div>
      <span className={`badge ${meta.colorClass}`} style={{ marginBottom: '16px', display: 'inline-flex' }}>
        {meta.team === 'wolf' ? '🩸 Phe Sói' : '🌾 Phe Làng'}
      </span>
      {description && (
        <p style={{ color: 'var(--clr-text-muted)', fontSize: '0.9rem', lineHeight: 1.6, maxWidth: '280px', margin: '0 auto' }}>
          {description}
        </p>
      )}
      {teammates.length > 0 && (
        <div style={{ marginTop: '16px', padding: '12px', background: 'rgba(239,68,68,0.1)', borderRadius: '10px', border: '1px solid rgba(239,68,68,0.2)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--clr-danger-light)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Đồng đội Sói
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            {teammates.map((w) => (
              <span key={w.id} style={{
                padding: '4px 10px',
                background: 'rgba(239,68,68,0.15)',
                borderRadius: '20px',
                fontSize: '0.85rem',
                color: 'var(--clr-danger-light)',
              }}>
                🐺 {w.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default RoleBadge;
