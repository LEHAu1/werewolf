/**
 * ResultModal — End game overlay with full player reveal and winner announcement
 */
import { getRoleMeta } from './RoleBadge';
import useGameStore from '../store/gameStore';

const WINNER_META = {
  village: { icon: '🌾', title: 'DÂN LÀNG CHIẾN THẮNG!', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  wolf:    { icon: '🐺', title: 'MA SÓI CHIẾN THẮNG!',   color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  lovers:  { icon: '💕', title: 'TÌNH NHÂN CHIẾN THẮNG!', color: '#ec4899', bg: 'rgba(236,72,153,0.1)' },
};

export default function ResultModal({ onPlayAgain }) {
  const gameResult = useGameStore((s) => s.gameResult);
  const myPlayer = useGameStore((s) => s.myPlayer);

  if (!gameResult) return null;

  const winMeta = WINNER_META[gameResult.winner] || WINNER_META.village;
  const amIWinner = gameResult.players?.find((p) => p.id === myPlayer?.id)?.isWinner;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 2000,
      background: 'rgba(0,0,0,0.85)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      overflowY: 'auto',
    }}>
      <div style={{ width: '100%', maxWidth: '480px', animation: 'fadeSlideIn 0.5s ease both' }}>
        {/* Winner Banner */}
        <div style={{
          textAlign: 'center',
          padding: '32px 24px',
          background: winMeta.bg,
          border: `1px solid ${winMeta.color}40`,
          borderRadius: 'var(--radius-xl)',
          marginBottom: 20,
        }}>
          <div style={{ fontSize: '4rem', marginBottom: 12 }}>{winMeta.icon}</div>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(1.2rem, 5vw, 1.8rem)',
            fontWeight: 700,
            color: winMeta.color,
            marginBottom: 8,
            letterSpacing: '0.05em',
          }}>
            {winMeta.title}
          </div>
          <div style={{ color: 'var(--clr-text-muted)', fontSize: '0.9rem', marginBottom: 16 }}>
            {gameResult.reason}
          </div>
          <div style={{
            display: 'inline-block',
            padding: '8px 20px',
            borderRadius: 99,
            background: amIWinner ? winMeta.color + '22' : 'rgba(100,100,100,0.1)',
            border: `1px solid ${amIWinner ? winMeta.color : '#374151'}`,
            color: amIWinner ? winMeta.color : 'var(--clr-text-muted)',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}>
            {amIWinner ? '🏆 Bạn thắng!' : '💀 Bạn thua'}
          </div>
          <div style={{ marginTop: 12, color: 'var(--clr-text-dim)', fontSize: '0.8rem' }}>
            Trò chơi kéo dài {gameResult.rounds} vòng
          </div>
        </div>

        {/* Player Results */}
        <div className="glass-card" style={{ marginBottom: 20 }}>
          <div style={{
            fontSize: '0.75rem',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: 'var(--clr-text-muted)',
            marginBottom: 14,
          }}>
            Kết quả đầy đủ
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {gameResult.players?.map((player) => {
              const meta = getRoleMeta(player.role);
              return (
                <div key={player.id} style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  background: player.isWinner ? `${winMeta.color}11` : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${player.isWinner ? winMeta.color + '40' : 'var(--clr-border)'}`,
                  borderRadius: 10,
                }}>
                  <div className={`avatar avatar-sm ${!player.alive ? 'avatar-dead' : ''}`}>
                    {player.name[0]?.toUpperCase()}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      color: player.alive ? 'var(--clr-text)' : 'var(--clr-text-dim)',
                      textDecoration: !player.alive ? 'line-through' : 'none',
                    }}>
                      {player.name}
                      {player.id === myPlayer?.id && <span style={{ color: 'var(--clr-primary)', fontSize: '0.75rem', marginLeft: 6 }}>(Bạn)</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-muted)' }}>
                      {meta.icon} {meta.label}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {!player.alive && <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-dim)' }}>☠️</span>}
                    {player.isWinner && <span style={{ fontSize: '1rem' }}>🏆</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <button className="btn btn-primary btn-lg btn-full" onClick={onPlayAgain}>
          🔄 Chơi lại
        </button>
      </div>
    </div>
  );
}
