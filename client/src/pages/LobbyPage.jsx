/**
 * LobbyPage — Waiting room before game starts
 * Shows player list, join link, host controls
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import socket, { emitWhenConnected } from '../socket';
import useGameStore from '../store/gameStore';

export default function LobbyPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const myPlayer = useGameStore((s) => s.myPlayer);
  const room = useGameStore((s) => s.room);
  const players = useGameStore((s) => s.players);
  const setPlayers = useGameStore((s) => s.setPlayers);
  const addPlayer = useGameStore((s) => s.addPlayer);
  const removePlayer = useGameStore((s) => s.removePlayer);
  const updatePlayer = useGameStore((s) => s.updatePlayer);
  const setRoom = useGameStore((s) => s.setRoom);
  const updateRoom = useGameStore((s) => s.updateRoom);
  const setMyPlayer = useGameStore((s) => s.setMyPlayer);

  const [copied, setCopied] = useState(false);
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joined, setJoined] = useState(!!myPlayer);

  const isHost = myPlayer?.id === room?.hostId;
  const joinUrl = `${window.location.origin}/room/${roomId}`;

  // ─── Join from direct URL (not via HomePage) ──────────────────────────────
  useEffect(() => {
    if (!myPlayer && roomId) {
      // Direct URL join — show name input
    } else if (!socket.connected) {
      socket.connect();
    }
  }, []);

  // ─── Socket events ────────────────────────────────────────────────────────
  useEffect(() => {
    socket.on('player_joined', ({ player }) => {
      addPlayer(player);
    });

    socket.on('player_left', ({ playerId, newHostId }) => {
      removePlayer(playerId);
      if (newHostId && room) {
        updateRoom({ hostId: newHostId });
        updatePlayer(newHostId, { isHost: true });
        if (socket.id === newHostId) {
          setMyPlayer({ ...myPlayer, isHost: true });
        }
      }
    });

    socket.on('game_started', () => {
      navigate(`/game/${roomId}`);
    });

    return () => {
      socket.off('player_joined');
      socket.off('player_left');
      socket.off('game_started');
    };
  }, [room, myPlayer]);

  // ─── Direct URL join ────────────────────────────────────────────────
  const handleDirectJoin = (e) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setStartError('');
    setJoinLoading(true);

    emitWhenConnected('join_room', {
      roomId: roomId.toUpperCase(),
      playerName: nameInput.trim(),
    }, (res) => {
      setJoinLoading(false);
      if (res?.success) {
        setMyPlayer(res.player);
        setRoom(res.room);
        setPlayers(res.room.players);
        setJoined(true);
      } else {
        setStartError(res?.error || 'Không thể vào phòng');
      }
    });
  };

  // ─── Start game ───────────────────────────────────────────────────────────
  const handleStartGame = () => {
    setStartError('');
    setStarting(true);
    socket.emit('start_game', {}, (res) => {
      setStarting(false);
      if (!res?.success) {
        setStartError(res?.error || 'Không thể bắt đầu game');
      }
    });
  };

  const copyLink = () => {
    navigator.clipboard.writeText(joinUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // ─── Direct URL — show name picker ────────────────────────────────────────
  if (!joined) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <div className="stars-bg" />
        <div className="glass page-enter" style={{ padding: 28, width: '100%', maxWidth: '400px', position: 'relative', zIndex: 1 }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div style={{ fontSize: '3rem', marginBottom: 12 }}>🚪</div>
            <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: 8 }}>Vào phòng</h2>
            <div style={{
              display: 'inline-block',
              padding: '4px 14px',
              borderRadius: 99,
              background: 'rgba(168,85,247,0.15)',
              color: 'var(--clr-primary-light)',
              fontSize: '0.85rem',
              fontFamily: 'monospace',
              letterSpacing: '0.1em',
            }}>{roomId}</div>
          </div>
          <form onSubmit={handleDirectJoin}>
            <div className="input-group">
              <label className="label">Tên của bạn</label>
              <input className="input" placeholder="Nhập tên..." value={nameInput}
                onChange={(e) => setNameInput(e.target.value)} maxLength={24} autoFocus />
            </div>
            {startError && <div className="alert alert-error">{startError}</div>}
            <button type="submit" className="btn btn-primary btn-full" disabled={!nameInput.trim() || joinLoading}>
              {joinLoading ? <><span className="spinner" style={{ width: 18, height: 18 }} /> Đang kết nối...</> : 'Vào phòng'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100dvh', padding: '20px 16px' }}>
      <div className="stars-bg" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: '520px', margin: '0 auto' }}>
        {/* Header */}
        <div className="page-enter" style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 8 }}>🏠</div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', isColor: 'var(--clr-text)' }}>
            {room?.name || 'Lobby'}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 }}>
            <div className="pulse-dot" />
            <span style={{ color: 'var(--clr-text-muted)', fontSize: '0.85rem' }}>
              Chờ người chơi... ({players.length}/{room?.maxPlayers || '?'})
            </span>
          </div>
        </div>

        {/* Join Link */}
        <div className="glass-card" style={{ marginBottom: 16 }}>
          <div className="label" style={{ marginBottom: 8 }}>🔗 Link tham gia</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{
              flex: 1,
              padding: '10px 14px',
              background: 'rgba(255,255,255,0.04)',
              borderRadius: 10,
              border: '1px solid var(--clr-border)',
              fontSize: '0.8rem',
              color: 'var(--clr-text-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {joinUrl}
            </div>
            <button className="btn btn-primary" onClick={copyLink} id="btn-copy-link">
              {copied ? '✅' : '📋'}
            </button>
          </div>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'var(--clr-text-dim)', fontSize: '0.8rem' }}>Mã phòng:</span>
            <span style={{
              fontFamily: 'monospace',
              fontSize: '1.2rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              color: 'var(--clr-primary-light)',
            }}>
              {roomId}
            </span>
          </div>
        </div>

        {/* Players */}
        <div className="glass-card" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div className="label">👥 Người chơi</div>
            <div style={{
              fontSize: '0.8rem',
              padding: '3px 10px',
              borderRadius: 99,
              background: 'rgba(168,85,247,0.1)',
              color: 'var(--clr-primary-light)',
              border: '1px solid rgba(168,85,247,0.2)',
            }}>
              {players.length} / {room?.maxPlayers || '?'}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {players.map((player) => (
              <div key={player.id} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 12px',
                background: player.id === myPlayer?.id ? 'rgba(168,85,247,0.08)' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${player.id === myPlayer?.id ? 'rgba(168,85,247,0.3)' : 'var(--clr-border)'}`,
                borderRadius: 10,
                transition: 'all 0.3s ease',
                animation: 'fadeSlideIn 0.3s ease both',
              }}>
                <div className="avatar avatar-sm">
                  {player.name[0]?.toUpperCase()}
                </div>
                <span style={{ flex: 1, fontWeight: 500, fontSize: '0.9rem' }}>{player.name}</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {player.isHost && (
                    <span className="badge" style={{ background: 'rgba(245,158,11,0.15)', color: '#fcd34d', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.65rem' }}>
                      👑 Host
                    </span>
                  )}
                  {player.id === myPlayer?.id && (
                    <span className="badge" style={{ background: 'rgba(168,85,247,0.15)', color: 'var(--clr-primary-light)', border: '1px solid rgba(168,85,247,0.3)', fontSize: '0.65rem' }}>
                      Bạn
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {players.length < 4 && (
            <div className="alert alert-info" style={{ marginTop: 12 }}>
              ℹ️ Cần thêm {4 - players.length} người nữa để bắt đầu
            </div>
          )}
        </div>

        {/* Start button (host only) */}
        {isHost ? (
          <div>
            {startError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{startError}</div>}
            <button
              id="btn-start-game"
              className="btn btn-primary btn-lg btn-full"
              onClick={handleStartGame}
              disabled={players.length < 4 || starting}
              style={{ marginBottom: 12 }}
            >
              {starting
                ? <><span className="spinner" /> Đang bắt đầu...</>
                : `🎮 Bắt đầu game (${players.length} người)`
              }
            </button>
            <p style={{ textAlign: 'center', color: 'var(--clr-text-dim)', fontSize: '0.8rem' }}>
              Roles sẽ được chia ngẫu nhiên khi game bắt đầu
            </p>
          </div>
        ) : (
          <div className="glass-card" style={{ textAlign: 'center', padding: '20px' }}>
            <div style={{ fontSize: '2rem', marginBottom: 8 }}>⏳</div>
            <div style={{ color: 'var(--clr-text-muted)', fontSize: '0.9rem' }}>
              Chờ host bắt đầu game...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
