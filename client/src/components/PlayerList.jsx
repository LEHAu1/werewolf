/**
 * PlayerList — Displays all players with status, role (if known), and vote count
 */
import { getRoleMeta } from './RoleBadge';

export default function PlayerList({
  players,
  myId,
  phase,
  onPlayerClick,
  selectedId,
  votes = [],       // [{ id, name, count }] for vote display
  highlightWolves,  // Show wolves to wolf players
  myRole,
  lovers = [],
}) {
  const maxVotes = votes.length > 0 ? Math.max(...votes.map((v) => v.count)) : 0;

  return (
    <div className="player-list">
      {players.map((player) => {
        const isMe = player.id === myId;
        const isSelected = selectedId === player.id;
        const voteInfo = votes.find((v) => v.id === player.id);
        const isLover = lovers.includes(player.id);
        const meta = player.role ? getRoleMeta(player.role) : null;

        // Determine card role
        let cardClass = 'player-card glass-card';
        if (!player.alive) cardClass += ' dead';
        else if (onPlayerClick && player.alive && player.id !== myId) cardClass += ' clickable';
        if (isSelected) cardClass += ' selected';

        // Highlight voted player in wolf style
        const isWolfTarget = isSelected && (phase === 'night');
        if (isWolfTarget && isSelected) cardClass += ' targeted-wolf';

        return (
          <div
            key={player.id}
            className={cardClass}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', marginBottom: 8 }}
            onClick={() => {
              if (player.alive && player.id !== myId && onPlayerClick) {
                onPlayerClick(player);
              }
            }}
          >
            {/* Avatar */}
            <div className={`avatar avatar-sm ${!player.alive ? 'avatar-dead' : ''}`}
              style={player.alive && player.role === 'Werewolf' && highlightWolves
                ? { background: 'linear-gradient(135deg, #dc2626, #ef4444)' }
                : {}
              }
            >
              {player.name[0]?.toUpperCase()}
            </div>

            {/* Info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  color: player.alive ? 'var(--clr-text)' : 'var(--clr-text-dim)',
                  textDecoration: !player.alive ? 'line-through' : 'none',
                }}>
                  {player.name}
                </span>

                {/* Tags */}
                {isMe && (
                  <span className="badge" style={{
                    background: 'rgba(168,85,247,0.15)',
                    color: 'var(--clr-primary-light)',
                    border: '1px solid rgba(168,85,247,0.3)',
                    fontSize: '0.65rem',
                  }}>Bạn</span>
                )}
                {player.isHost && (
                  <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>👑 Host</span>
                )}
                {isLover && (
                  <span style={{ fontSize: '0.85rem' }}>💕</span>
                )}
                {!player.alive && (
                  <span className="badge" style={{
                    background: 'rgba(100,100,100,0.1)',
                    color: 'var(--clr-text-dim)',
                    border: '1px solid rgba(100,100,100,0.2)',
                    fontSize: '0.65rem',
                  }}>☠️ Đã chết</span>
                )}
              </div>

              {/* Role (shown after death or to self) */}
              {meta && (
                <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-muted)', marginTop: 2 }}>
                  {meta.icon} {meta.label}
                </div>
              )}

              {/* Vote bar */}
              {voteInfo && maxVotes > 0 && (
                <div style={{ marginTop: 6 }}>
                  <div style={{
                    height: 4,
                    background: 'rgba(255,255,255,0.08)',
                    borderRadius: 99,
                    overflow: 'hidden',
                  }}>
                    <div
                      className="vote-bar-fill"
                      style={{ width: `${(voteInfo.count / maxVotes) * 100}%` }}
                    />
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-muted)', marginTop: 2 }}>
                    {voteInfo.count} phiếu
                  </div>
                </div>
              )}
            </div>

            {/* Select indicator */}
            {isSelected && player.alive && (
              <div style={{ color: 'var(--clr-primary)', fontSize: '1.2rem' }}>✓</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
