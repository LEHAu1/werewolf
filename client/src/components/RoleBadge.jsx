/**
 * RoleBadge — Role metadata, badge, and reveal card
 * Supports all roles including new ones
 */

export const ROLE_META = {
  Werewolf:      { icon: '🐺', label: 'Ma Sói',         color: '#ef4444', team: 'wolf',    short: 'Sói' },
  WolfCurse:     { icon: '🌀', label: 'Sói Nguyền',     color: '#dc2626', team: 'wolf',    short: 'Sói Nguyền' },
  Seer:          { icon: '🔮', label: 'Tiên Tri',        color: '#06b6d4', team: 'village', short: 'Tiên Tri' },
  Witch:         { icon: '🧙‍♀️', label: 'Phù Thủy',      color: '#a855f7', team: 'village', short: 'Phù Thủy' },
  Guard:         { icon: '🛡️', label: 'Hiệp Sĩ',        color: '#10b981', team: 'village', short: 'Hiệp Sĩ' },
  Cupid:         { icon: '💘', label: 'Thần Tình Yêu',  color: '#ec4899', team: 'village', short: 'Cupid' },
  Hunter:        { icon: '🏹', label: 'Thợ Săn',         color: '#f59e0b', team: 'village', short: 'Thợ Săn' },
  Villager:      { icon: '👨‍🌾', label: 'Dân Làng',       color: '#94a3b8', team: 'village', short: 'Dân' },
  MadScientist:  { icon: '🧠', label: 'Bác Học Điên',   color: '#a3e635', team: 'village', short: 'Bác Học' },
  VillageChief:  { icon: '👑', label: 'Trưởng Làng',    color: '#fcd34d', team: 'village', short: 'Trưởng Làng' },
  Angel:         { icon: '👼', label: 'Thiên Sứ',        color: '#e0f2fe', team: 'third',   short: 'Thiên Sứ' },
};

const TEAM_LABEL = {
  wolf:    { label: '🩸 Phe Sói',    bg: 'rgba(239,68,68,0.15)',    border: 'rgba(239,68,68,0.3)',    text: '#f87171' },
  village: { label: '🌾 Phe Làng',   bg: 'rgba(16,185,129,0.15)',   border: 'rgba(16,185,129,0.3)',   text: '#34d399' },
  third:   { label: '🌀 Phe Thứ 3',  bg: 'rgba(168,85,247,0.15)',   border: 'rgba(168,85,247,0.3)',   text: '#c084fc' },
};

export function getRoleMeta(role) {
  return ROLE_META[role] || { icon: '❓', label: role, color: '#94a3b8', team: 'village', short: role };
}

/** Inline badge for player lists */
export function RoleBadge({ role, showLabel = true }) {
  const meta = getRoleMeta(role);
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      padding: '3px 10px',
      borderRadius: 999,
      fontSize: '0.72rem',
      fontWeight: 600,
      background: `${meta.color}22`,
      color: meta.color,
      border: `1px solid ${meta.color}44`,
    }}>
      {meta.icon} {showLabel && meta.short}
    </span>
  );
}

/** Large role reveal card — used on role reveal screen */
export function RoleCard({ role, description, teammates = [] }) {
  const meta = getRoleMeta(role);
  const team = TEAM_LABEL[meta.team] || TEAM_LABEL.village;

  return (
    <div className="animate-card-flip" style={{ textAlign: 'center' }}>
      {/* Icon */}
      <div style={{
        fontSize: '5rem',
        marginBottom: 16,
        filter: `drop-shadow(0 0 20px ${meta.color}88)`,
        animation: 'pulseGlow 2s ease infinite',
      }}>
        {meta.icon}
      </div>

      {/* Name */}
      <div style={{
        fontFamily: 'var(--font-display)',
        fontSize: '1.8rem',
        fontWeight: 700,
        marginBottom: 8,
        color: meta.color,
        textShadow: `0 0 20px ${meta.color}66`,
      }}>
        {meta.label}
      </div>

      {/* Team badge */}
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 14px',
        borderRadius: 999,
        fontSize: '0.8rem',
        fontWeight: 600,
        background: team.bg,
        color: team.text,
        border: `1px solid ${team.border}`,
        marginBottom: 16,
      }}>
        {team.label}
      </span>

      {/* Description */}
      {description && (
        <p style={{
          color: 'var(--clr-text-muted)',
          fontSize: '0.9rem',
          lineHeight: 1.7,
          maxWidth: 300,
          margin: '0 auto 16px',
        }}>
          {description}
        </p>
      )}

      {/* Wolf teammates */}
      {teammates.length > 0 && (
        <div style={{
          padding: '12px 16px',
          background: 'rgba(239,68,68,0.08)',
          borderRadius: 12,
          border: '1px solid rgba(239,68,68,0.2)',
        }}>
          <div style={{ fontSize: '0.72rem', color: '#f87171', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Đồng đội Sói
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {teammates.map((w) => (
              <span key={w.id} style={{
                padding: '4px 12px',
                background: 'rgba(239,68,68,0.15)',
                borderRadius: 999,
                fontSize: '0.85rem',
                color: '#f87171',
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
