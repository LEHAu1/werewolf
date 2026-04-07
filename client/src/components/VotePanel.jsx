/**
 * VotePanel — Day phase voting UI with timer, tally, and confirm
 */
import { useState } from 'react';
import useGameStore from '../store/gameStore';
import socket from '../socket';

export default function VotePanel() {
  const players = useGameStore((s) => s.players);
  const myPlayer = useGameStore((s) => s.myPlayer);
  const dayVoteSummary = useGameStore((s) => s.dayVoteSummary);
  const myDayVote = useGameStore((s) => s.myDayVote);
  const setMyDayVote = useGameStore((s) => s.setMyDayVote);
  const phaseTimer = useGameStore((s) => s.phaseTimer);

  const [selected, setSelected] = useState(myDayVote);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const alivePlayers = players.filter((p) => p.alive && p.id !== myPlayer?.id);
  const maxVotes = dayVoteSummary.length > 0 ? Math.max(...dayVoteSummary.map((v) => v.count)) : 0;
  const totalVoted = dayVoteSummary.reduce((sum, v) => sum + v.count, 0);

  const handleVote = () => {
    if (!selected || !myPlayer?.alive) return;
    setLoading(true);
    setError('');
    socket.emit('vote_player', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) {
        setMyDayVote(selected);
      } else {
        setError(res?.error || 'Không thể vote');
      }
    });
  };

  const isTimerUrgent = phaseTimer !== null && phaseTimer <= 30;

  return (
    <div>
      {/* Timer */}
      {phaseTimer !== null && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          marginBottom: 20,
          padding: '10px',
          background: 'rgba(245,158,11,0.1)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid rgba(245,158,11,0.2)',
        }}>
          <span style={{ fontSize: '1.2rem' }}>⏱️</span>
          <span
            className={isTimerUrgent ? 'timer-urgent' : ''}
            style={{
              fontSize: '1.4rem',
              fontWeight: 700,
              fontFamily: 'var(--font-display)',
              color: isTimerUrgent ? 'var(--clr-danger)' : 'var(--clr-amber)',
            }}
          >
            {Math.floor(phaseTimer / 60).toString().padStart(2, '0')}:
            {(phaseTimer % 60).toString().padStart(2, '0')}
          </span>
          <span style={{ color: 'var(--clr-text-muted)', fontSize: '0.85rem' }}>
            còn lại
          </span>
        </div>
      )}

      {/* Current vote counts */}
      {dayVoteSummary.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{
            fontSize: '0.75rem',
            color: 'var(--clr-text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            marginBottom: 8,
          }}>
            Tình hình bỏ phiếu ({totalVoted} người đã vote)
          </div>
          {dayVoteSummary.map((v) => (
            <div key={v.id} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: '0.85rem' }}>{v.name}</span>
                <span style={{ fontSize: '0.85rem', color: 'var(--clr-text-muted)' }}>{v.count} phiếu</span>
              </div>
              <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 99, overflow: 'hidden' }}>
                <div
                  className="vote-bar-fill"
                  style={{ width: maxVotes > 0 ? `${(v.count / maxVotes) * 100}%` : '0%' }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--clr-border)', paddingTop: 16 }} />

      {/* Vote target selection */}
      {myPlayer?.alive ? (
        <>
          <div style={{
            fontSize: '0.85rem',
            color: 'var(--clr-text-muted)',
            marginBottom: 12,
            textAlign: 'center',
          }}>
            {myDayVote
              ? `✅ Bạn đã vote cho ${players.find((p) => p.id === myDayVote)?.name}. Bạn có thể đổi phiếu.`
              : '🗳️ Hãy chọn người bạn muốn treo cổ'
            }
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {alivePlayers.map((player) => (
              <button
                key={player.id}
                onClick={() => setSelected(player.id)}
                className={`player-card glass-card clickable ${selected === player.id ? 'selected targeted-wolf' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  border: `1px solid ${selected === player.id ? 'var(--clr-danger)' : 'var(--clr-border)'}`,
                  width: '100%',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div className="avatar avatar-sm">{player.name[0]?.toUpperCase()}</div>
                <span style={{ flex: 1, fontWeight: 500 }}>{player.name}</span>
                {selected === player.id && <span style={{ color: 'var(--clr-danger)' }}>☠️</span>}
              </button>
            ))}
          </div>

          {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}

          <button
            className="btn btn-danger btn-lg btn-full"
            onClick={handleVote}
            disabled={!selected || loading}
          >
            {loading ? <span className="spinner" /> : '⚖️ Xác nhận bỏ phiếu'}
          </button>
        </>
      ) : (
        <div style={{ textAlign: 'center', padding: '20px', color: 'var(--clr-text-muted)' }}>
          ☠️ Bạn đã chết. Chỉ có thể quan sát.
        </div>
      )}
    </div>
  );
}
