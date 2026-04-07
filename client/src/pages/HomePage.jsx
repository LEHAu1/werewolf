/**
 * HomePage — Create Room & Join Room
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import socket, { emitWhenConnected } from '../socket';
import useGameStore from '../store/gameStore';

// All available roles
const ALL_ROLES = [
  { id: 'Werewolf', icon: '🐺', label: 'Ma Sói', color: '#ef4444', desc: 'Giết dân mỗi đêm' },
  { id: 'Seer',     icon: '🔮', label: 'Tiên Tri', color: '#06b6d4', desc: 'Xem bản chất người khác' },
  { id: 'Witch',    icon: '🧙‍♀️', label: 'Phù Thủy', color: '#a855f7', desc: 'Bình cứu & bình độc' },
  { id: 'Guard',    icon: '🛡️', label: 'Hiệp Sĩ', color: '#10b981', desc: 'Bảo vệ 1 người mỗi đêm' },
  { id: 'Cupid',    icon: '💘', label: 'Thần Tình Yêu', color: '#ec4899', desc: 'Ghép đôi đêm đầu tiên' },
  { id: 'Villager', icon: '👨‍🌾', label: 'Dân Làng', color: '#94a3b8', desc: 'Vote treo cổ ban ngày' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { setMyPlayer, setRoom, setPlayers } = useGameStore();
  const [tab, setTab] = useState('join'); // 'create' | 'join'

  // ─── Join Form ─────────────────────────────────────────────────────────────
  const [joinData, setJoinData] = useState({ roomId: '', playerName: '' });
  const [joinError, setJoinError] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);

  // ─── Create Form ───────────────────────────────────────────────────────────
  const [createData, setCreateData] = useState({
    roomName: '',
    playerName: '',
    maxPlayers: 8,
  });
  const [roleConfig, setRoleConfig] = useState([
    { roleId: 'Werewolf', count: 2 },
    { roleId: 'Seer', count: 1 },
    { roleId: 'Witch', count: 1 },
    { roleId: 'Villager', count: 4 },
  ]);
  const [createError, setCreateError] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // ─── Join Room ─────────────────────────────────────────────────────────────
  const handleJoin = (e) => {
    e.preventDefault();
    setJoinError('');
    if (!joinData.roomId.trim() || !joinData.playerName.trim()) {
      return setJoinError('Vui lòng điền đầy đủ thông tin');
    }
    setJoinLoading(true);

    emitWhenConnected('join_room', {
      roomId: joinData.roomId.trim().toUpperCase(),
      playerName: joinData.playerName.trim(),
    }, (res) => {
      setJoinLoading(false);
      if (res?.success) {
        setMyPlayer(res.player);
        setRoom(res.room);
        setPlayers(res.room.players);
        navigate(`/room/${res.room.id}`);
      } else {
        setJoinError(res?.error || 'Không thể vào phòng');
      }
    });
  };

  // ─── Create Room ───────────────────────────────────────────────────────────
  const getRolesArray = () => {
    return roleConfig.flatMap(({ roleId, count }) =>
      Array(Math.max(0, count)).fill(roleId)
    );
  };

  const totalRoles = roleConfig.reduce((sum, r) => sum + r.count, 0);

  const handleCreate = (e) => {
    e.preventDefault();
    setCreateError('');
    if (!createData.roomName.trim() || !createData.playerName.trim()) {
      return setCreateError('Vui lòng điền đầy đủ thông tin');
    }
    if (totalRoles < 4) {
      return setCreateError('Cần ít nhất 4 roles để tạo phòng');
    }

    const wolves = roleConfig.find((r) => r.roleId === 'Werewolf')?.count || 0;
    const villagers = totalRoles - wolves;
    if (wolves === 0) return setCreateError('Cần ít nhất 1 Ma Sói');
    if (villagers <= wolves) return setCreateError('Số dân làng phải nhiều hơn số Ma Sói');

    setCreateLoading(true);

    emitWhenConnected('create_room', {
      roomName: createData.roomName.trim(),
      playerName: createData.playerName.trim(),
      maxPlayers: createData.maxPlayers,
      roles: getRolesArray(),
    }, (res) => {
      setCreateLoading(false);
      if (res?.success) {
        setMyPlayer(res.player);
        setRoom({ id: res.roomId, name: res.roomName, phase: 'waiting', hostId: res.player?.id });
        setPlayers([res.player]);
        navigate(`/room/${res.roomId}`);
      } else {
        setCreateError(res?.error || 'Không thể tạo phòng');
      }
    });
  };

  const updateRoleCount = (roleId, delta) => {
    setRoleConfig((prev) =>
      prev.map((r) =>
        r.roleId === roleId ? { ...r, count: Math.max(0, r.count + delta) } : r
      )
    );
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      {/* Stars background */}
      <div className="stars-bg" />

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: '440px' }}>
        {/* Hero */}
        <div style={{ textAlign: 'center', marginBottom: 40 }} className="page-enter">
          <div style={{ fontSize: '5rem', marginBottom: 16, filter: 'drop-shadow(0 0 30px rgba(168,85,247,0.5))' }}>🐺</div>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(1.8rem, 6vw, 2.8rem)',
            background: 'linear-gradient(135deg, #a855f7, #c084fc, #e879f9)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            marginBottom: 8,
          }}>
            MA SÓI ONLINE
          </h1>
          <p style={{ color: 'var(--clr-text-muted)', fontSize: '0.95rem' }}>
            Trò chơi ma sói multiplayer • Realtime • Local Network
          </p>
        </div>

        {/* Tab switcher */}
        <div style={{
          display: 'flex',
          background: 'rgba(255,255,255,0.05)',
          borderRadius: 'var(--radius-lg)',
          padding: 4,
          marginBottom: 24,
        }}>
          {[
            { id: 'join', label: '🚪 Vào phòng' },
            { id: 'create', label: '✨ Tạo phòng' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1,
                padding: '10px',
                border: 'none',
                borderRadius: 'calc(var(--radius-lg) - 4px)',
                background: tab === t.id ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : 'transparent',
                color: tab === t.id ? 'white' : 'var(--clr-text-muted)',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: tab === t.id ? '0 4px 12px rgba(168,85,247,0.3)' : 'none',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ─── JOIN FORM ──────────────────────────────────────────────────── */}
        {tab === 'join' && (
          <form className="glass page-enter" style={{ padding: 24 }} onSubmit={handleJoin}>
            <div className="input-group">
              <label className="label">Mã phòng</label>
              <input
                id="join-room-id"
                className="input"
                placeholder="Ví dụ: ABC123"
                value={joinData.roomId}
                onChange={(e) => setJoinData({ ...joinData, roomId: e.target.value.toUpperCase() })}
                maxLength={8}
                style={{ fontSize: '1.2rem', letterSpacing: '0.1em', textAlign: 'center', fontFamily: 'monospace' }}
              />
            </div>
            <div className="input-group">
              <label className="label">Tên của bạn</label>
              <input
                id="join-player-name"
                className="input"
                placeholder="Nhập tên hiển thị..."
                value={joinData.playerName}
                onChange={(e) => setJoinData({ ...joinData, playerName: e.target.value })}
                maxLength={24}
              />
            </div>

            {joinError && <div className="alert alert-error">{joinError}</div>}

            <button id="btn-join-room" type="submit" className="btn btn-primary btn-lg btn-full" disabled={joinLoading}>
              {joinLoading ? <><span className="spinner" /> Đang kết nối...</> : '🚪 Vào phòng'}
            </button>
          </form>
        )}

        {/* ─── CREATE FORM ────────────────────────────────────────────────── */}
        {tab === 'create' && (
          <form className="glass page-enter" style={{ padding: 24 }} onSubmit={handleCreate}>
            <div className="input-group">
              <label className="label">Tên phòng</label>
              <input
                id="create-room-name"
                className="input"
                placeholder="Ví dụ: Soi làng mình..."
                value={createData.roomName}
                onChange={(e) => setCreateData({ ...createData, roomName: e.target.value })}
                maxLength={40}
              />
            </div>
            <div className="input-group">
              <label className="label">Tên của bạn (Host)</label>
              <input
                id="host-player-name"
                className="input"
                placeholder="Nhập tên hiển thị..."
                value={createData.playerName}
                onChange={(e) => setCreateData({ ...createData, playerName: e.target.value })}
                maxLength={24}
              />
            </div>

            {/* Role configurator */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className="label">Cấu hình roles</span>
                <span style={{
                  fontSize: '0.8rem',
                  padding: '3px 10px',
                  borderRadius: 99,
                  background: totalRoles >= 4 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                  color: totalRoles >= 4 ? 'var(--clr-emerald)' : 'var(--clr-danger)',
                  border: `1px solid ${totalRoles >= 4 ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                }}>
                  Tổng: {totalRoles} người
                </span>
              </div>

              {ALL_ROLES.map((role) => {
                const config = roleConfig.find((r) => r.roleId === role.id);
                const count = config?.count || 0;
                return (
                  <div key={role.id} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    marginBottom: 8,
                    background: count > 0 ? `${role.color}11` : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${count > 0 ? role.color + '33' : 'var(--clr-border)'}`,
                    borderRadius: 10,
                    transition: 'all 0.2s',
                  }}>
                    <span style={{ fontSize: '1.3rem' }}>{role.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.875rem', fontWeight: 600, color: count > 0 ? role.color : 'var(--clr-text-muted)' }}>{role.label}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-dim)' }}>{role.desc}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button type="button" onClick={() => updateRoleCount(role.id, -1)}
                        className="btn btn-ghost" style={{ width: 30, height: 30, padding: 0, fontSize: '1rem', borderRadius: 8 }}
                        disabled={count === 0}>−</button>
                      <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 700, fontSize: '0.95rem', color: count > 0 ? role.color : 'var(--clr-text-dim)' }}>
                        {count}
                      </span>
                      <button type="button" onClick={() => updateRoleCount(role.id, 1)}
                        className="btn btn-ghost" style={{ width: 30, height: 30, padding: 0, fontSize: '1rem', borderRadius: 8 }}>+</button>
                    </div>
                  </div>
                );
              })}
            </div>

            {createError && <div className="alert alert-error">{createError}</div>}

            <button id="btn-create-room" type="submit" className="btn btn-primary btn-lg btn-full" disabled={createLoading}>
              {createLoading ? <><span className="spinner" /> Đang tạo...</> : '✨ Tạo phòng'}
            </button>
          </form>
        )}

        <div style={{ textAlign: 'center', marginTop: 20, color: 'var(--clr-text-dim)', fontSize: '0.78rem' }}>
          🌐 Chia sẻ link phòng để bạn bè cùng LAN tham gia
        </div>
      </div>
    </div>
  );
}
