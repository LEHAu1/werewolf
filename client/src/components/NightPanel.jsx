/**
 * NightPanel — Night phase action UI
 * Renders role-specific actions for each player during the night phase.
 * Supports: Werewolf, Seer, Witch, Guard, Cupid, Villager (waiting).
 */
import { useState } from 'react';
import socket from '../socket';
import useGameStore from '../store/gameStore';

export default function NightPanel() {
  const myRole = useGameStore((s) => s.myRole);
  const myPlayer = useGameStore((s) => s.myPlayer);

  // Night role states
  const wolfInfo = useGameStore((s) => s.wolfInfo);
  const seerTargets = useGameStore((s) => s.seerTargets);
  const seerResult = useGameStore((s) => s.seerResult);
  const witchInfo = useGameStore((s) => s.witchInfo);
  const guardTargets = useGameStore((s) => s.guardTargets);
  const cupidTargets = useGameStore((s) => s.cupidTargets);
  const nightActionDone = useGameStore((s) => s.nightActionDone);
  const wolfVotes = useGameStore((s) => s.wolfVotes);
  const setNightActionDone = useGameStore((s) => s.setNightActionDone);
  const setSeerResult = useGameStore((s) => s.setSeerResult);

  // If dead, show spectator screen
  if (!myPlayer?.alive) {
    return <NightWaiting message="☠️ Bạn đã chết. Đang chờ bầy sói hành động..." dim />;
  }

  // Route to role-specific panel
  switch (myRole) {
    case 'Werewolf':
      return (
        <WolfPanel
          wolfInfo={wolfInfo}
          wolfVotes={wolfVotes}
          done={nightActionDone}
          myId={myPlayer?.id}
          onDone={() => setNightActionDone(true)}
        />
      );
    case 'Seer':
      return (
        <SeerPanel
          targets={seerTargets}
          result={seerResult}
          done={nightActionDone}
          onDone={() => setNightActionDone(true)}
          onSetResult={setSeerResult}
        />
      );
    case 'Witch':
      return (
        <WitchPanel
          witchInfo={witchInfo}
          done={nightActionDone}
          onDone={() => setNightActionDone(true)}
        />
      );
    case 'Guard':
      return (
        <GuardPanel
          targets={guardTargets}
          done={nightActionDone}
          onDone={() => setNightActionDone(true)}
        />
      );
    case 'Cupid':
      return (
        <CupidPanel
          targets={cupidTargets}
          done={nightActionDone}
          onDone={() => setNightActionDone(true)}
        />
      );
    default:
      return <NightWaiting message="🌙 Đêm xuống... Hãy nhắm mắt và chờ đợi." />;
  }
}

/* ─── Shared Waiting Screen ──────────────────────────────────────────────── */
function NightWaiting({ message, dim }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 20px',
      textAlign: 'center',
      gap: 16,
    }}>
      <div style={{ fontSize: '3.5rem', animation: 'pulse 2s ease infinite' }}>🌙</div>
      <p style={{ color: dim ? 'var(--clr-text-dim)' : 'var(--clr-text-muted)', fontSize: '0.95rem', lineHeight: 1.7, maxWidth: 280 }}>
        {message}
      </p>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{
            width: 6, height: 6,
            borderRadius: '50%',
            background: 'var(--clr-primary)',
            opacity: 0.6,
            animation: `bounce 1.4s ease ${i * 0.2}s infinite`,
          }} />
        ))}
      </div>
      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.6; }
          40% { transform: translateY(-8px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

/* ─── Player Select Button ───────────────────────────────────────────────── */
function PlayerBtn({ player, selected, onClick, accent, disabled, extraLabel }) {
  const colors = {
    red: { bg: 'rgba(239,68,68,0.15)', border: 'rgba(239,68,68,0.5)', glow: '0 0 12px rgba(239,68,68,0.3)' },
    cyan: { bg: 'rgba(6,182,212,0.15)', border: 'rgba(6,182,212,0.5)', glow: '0 0 12px rgba(6,182,212,0.3)' },
    emerald: { bg: 'rgba(16,185,129,0.15)', border: 'rgba(16,185,129,0.5)', glow: '0 0 12px rgba(16,185,129,0.3)' },
    pink: { bg: 'rgba(236,72,153,0.15)', border: 'rgba(236,72,153,0.5)', glow: '0 0 12px rgba(236,72,153,0.3)' },
  };
  const c = selected ? (colors[accent] || colors.red) : {};

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        background: selected ? (c.bg || 'rgba(168,85,247,0.15)') : 'rgba(255,255,255,0.04)',
        border: `1px solid ${selected ? (c.border || 'var(--clr-primary)') : 'var(--clr-border)'}`,
        borderRadius: 'var(--radius-md)',
        color: 'var(--clr-text)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        width: '100%',
        textAlign: 'left',
        transition: 'all 0.2s',
        boxShadow: selected ? (c.glow || 'none') : 'none',
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <div style={{
        width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
        background: selected ? (c.bg || 'rgba(168,85,247,0.2)') : 'rgba(255,255,255,0.07)',
        border: `1px solid ${selected ? (c.border || 'var(--clr-primary)') : 'transparent'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '0.8rem', fontWeight: 700,
        color: selected ? 'white' : 'var(--clr-text-muted)',
      }}>
        {player.name?.[0]?.toUpperCase() || '?'}
      </div>
      <span style={{ flex: 1, fontWeight: 500, fontSize: '0.9rem' }}>{player.name}</span>
      {extraLabel && (
        <span style={{ fontSize: '0.72rem', color: 'var(--clr-text-dim)', marginRight: 4 }}>{extraLabel}</span>
      )}
      {selected && <span style={{ fontSize: '1rem' }}>✓</span>}
    </button>
  );
}

/* ─── Role Panel Header ──────────────────────────────────────────────────── */
function RoleHeader({ emoji, title, subtitle, color }) {
  return (
    <div className="glass-card" style={{ textAlign: 'center', marginBottom: 16, borderColor: `${color}40` }}>
      <div style={{ fontSize: '2.5rem', marginBottom: 8 }}>{emoji}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, color }}>{title}</div>
      {subtitle && <div style={{ fontSize: '0.82rem', color: 'var(--clr-text-muted)', marginTop: 4 }}>{subtitle}</div>}
    </div>
  );
}

/* ─── Done Banner ────────────────────────────────────────────────────────── */
function DoneBanner({ message }) {
  return (
    <div className="alert alert-success" style={{ justifyContent: 'center', marginTop: 12, animation: 'fadeSlideIn 0.4s ease both' }}>
      ✅ {message}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   WOLF PANEL
════════════════════════════════════════════════════════════════════════════ */
function WolfPanel({ wolfInfo, wolfVotes, done, myId, onDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!wolfInfo) return <NightWaiting message="🐺 Đang kết nối với bầy sói..." />;

  const { wolves = [], targets = [] } = wolfInfo;

  const voteCounts = {};
  Object.values(wolfVotes || {}).forEach((targetId) => {
    voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
  });

  const myVoteTarget = wolfVotes?.[myId] || null;

  const handleVote = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('wolf_vote', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) onDone();
    });
  };

  return (
    <div className="page-enter">
      <RoleHeader
        emoji="🐺"
        title="Sói Đêm"
        subtitle={`Bầy sói có ${wolves.length} thành viên`}
        color="var(--clr-wolf)"
      />

      {/* Wolves list */}
      <div className="glass-card" style={{ marginBottom: 16, borderColor: 'rgba(239,68,68,0.2)' }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
          Đồng đội sói
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {wolves.map((w) => (
            <span key={w.id} className="badge badge-wolf">🐺 {w.name}</span>
          ))}
        </div>
      </div>

      {/* Target selection */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-muted)', marginBottom: 10, fontWeight: 500 }}>
          🎯 Chọn mục tiêu đêm nay:
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {targets.map((t) => (
            <PlayerBtn
              key={t.id}
              player={t}
              selected={selected === t.id}
              onClick={() => setSelected(t.id)}
              accent="red"
              disabled={done}
              extraLabel={voteCounts[t.id] ? `${voteCounts[t.id]} phiếu` : ''}
            />
          ))}
        </div>
      </div>

      {done ? (
        <DoneBanner message={`Đã bầu chọn! ${myVoteTarget ? '' : ''} Chờ sói khác quyết định...`} />
      ) : (
        <button
          className="btn btn-danger btn-full btn-lg"
          onClick={handleVote}
          disabled={!selected || loading}
        >
          {loading ? <span className="spinner" style={{ width: 18, height: 18 }} /> : '🐺 Xác nhận mục tiêu'}
        </button>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   SEER PANEL
════════════════════════════════════════════════════════════════════════════ */
function SeerPanel({ targets, result, done, onDone, onSetResult }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!targets && !result) return <NightWaiting message="🔮 Chờ đến lượt Tiên Tri..." />;

  const handleInvestigate = () => {
    if (!selected) return;
    setLoading(true);
    // BUG-04 FIX: server lắng nghe 'seer_check', không phải 'seer_investigate'
    // Kết quả sẽ đến qua socket event 'seer_result' → GamePage.jsx → store
    socket.emit('seer_check', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) {
        onDone();
        // Không set result ở đây — result đến qua socket.on('seer_result') trong GamePage
      }
    });
  };

  return (
    <div className="page-enter">
      <RoleHeader
        emoji="🔮"
        title="Tiên Tri"
        subtitle="Soi bói danh tính của một người chơi"
        color="var(--clr-seer)"
      />

      {result ? (
        <div className="glass-card" style={{
          textAlign: 'center',
          borderColor: result.isWolf ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.4)',
          background: result.isWolf ? 'rgba(239,68,68,0.07)' : 'rgba(16,185,129,0.07)',
          marginBottom: 16,
          animation: 'fadeSlideIn 0.5s ease',
        }}>
          <div style={{ fontSize: '3rem', marginBottom: 10 }}>{result.isWolf ? '🐺' : '✨'}</div>
          <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 4 }}>
            {result.targetName}
          </div>
          <div style={{
            fontSize: '0.85rem',
            color: result.isWolf ? 'var(--clr-danger-light)' : 'var(--clr-emerald-light)',
            fontWeight: 600,
          }}>
            {result.isWolf ? '⚠️ Là Sói!' : '✅ Không phải Sói'}
          </div>
          {result.role && (
            <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-dim)', marginTop: 6 }}>
              Vai: {result.role}
            </div>
          )}
        </div>
      ) : (
        <>
          <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-muted)', marginBottom: 10, fontWeight: 500 }}>
            🎯 Chọn người muốn soi:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
            {(targets || []).map((t) => (
              <PlayerBtn
                key={t.id}
                player={t}
                selected={selected === t.id}
                onClick={() => setSelected(t.id)}
                accent="cyan"
                disabled={done}
              />
            ))}
          </div>
          {done ? (
            <DoneBanner message="Đã soi bói xong. Chờ kết quả..." />
          ) : (
            <button
              className="btn btn-full btn-lg"
              onClick={handleInvestigate}
              disabled={!selected || loading}
              style={{ background: 'linear-gradient(135deg,#0891b2,var(--clr-seer))', color: 'white' }}
            >
              {loading ? <span className="spinner" style={{ width: 18, height: 18 }} /> : '🔮 Soi bói'}
            </button>
          )}
        </>
      )}

      {done && !result && <DoneBanner message="Đã gửi yêu cầu. Chờ kết quả..." />}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   WITCH PANEL
════════════════════════════════════════════════════════════════════════════ */
function WitchPanel({ witchInfo, done, onDone }) {
  const [killTarget, setKillTarget] = useState(null);
  const [loadingSave, setLoadingSave] = useState(false);
  const [loadingKill, setLoadingKill] = useState(false);
  const [saved, setSaved] = useState(false);
  const [killed, setKilled] = useState(false);

  if (!witchInfo) return <NightWaiting message="🧙‍♀️ Chờ đến lượt Phù Thủy..." />;

  const { wolfTarget, wolfTargetName, hasSavePotion, hasKillPotion, targets = [] } = witchInfo;

  const handleSave = () => {
    setLoadingSave(true);
    // BUG-05 FIX: server lắng nghe 'witch_action' với {action: 'save'}
    socket.emit('witch_action', { action: 'save' }, (res) => {
      setLoadingSave(false);
      if (res?.success) {
        setSaved(true);
      }
    });
  };

  const handleKill = () => {
    if (!killTarget) return;
    setLoadingKill(true);
    // BUG-05 FIX: server lắng nghe 'witch_action' với {action: 'kill', targetId}
    socket.emit('witch_action', { action: 'kill', targetId: killTarget }, (res) => {
      setLoadingKill(false);
      if (res?.success) {
        setKilled(true);
        onDone();
      }
    });
  };

  const handleSkip = () => {
    // BUG-05 FIX: server lắng nghe 'witch_action' với {action: 'skip'}
    socket.emit('witch_action', { action: 'skip' }, (res) => {
      if (res?.success) onDone();
    });
  };

  return (
    <div className="page-enter">
      <RoleHeader
        emoji="🧙‍♀️"
        title="Phù Thủy"
        subtitle="Bạn có quyền năng cứu người và giết người"
        color="var(--clr-witch)"
      />

      {/* Victim info */}
      <div className="glass-card" style={{
        marginBottom: 16,
        borderColor: 'rgba(239,68,68,0.3)',
        background: 'rgba(239,68,68,0.06)',
      }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
          Nạn nhân đêm nay
        </div>
        <div style={{ fontWeight: 600, color: 'var(--clr-danger-light)', fontSize: '1rem' }}>
          💀 {wolfTargetName || 'Không có ai bị cắn'}
        </div>
      </div>

      {/* Save potion */}
      {hasSavePotion && wolfTargetName && (
        <div className="glass-card" style={{ marginBottom: 12, borderColor: saved ? 'rgba(16,185,129,0.4)' : 'var(--clr-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--clr-emerald-light)' }}>
                💊 Thuốc cứu ({saved ? 'Đã dùng' : 'Còn 1'})
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-dim)', marginTop: 3 }}>
                Cứu {wolfTargetName} khỏi tay sói
              </div>
            </div>
            <button
              className="btn btn-success btn-sm"
              onClick={handleSave}
              disabled={saved || done || loadingSave}
              style={{ flexShrink: 0 }}
            >
              {loadingSave ? <span className="spinner" style={{ width: 14, height: 14 }} /> : saved ? '✓ Đã cứu' : 'Cứu'}
            </button>
          </div>
        </div>
      )}

      {/* Kill potion */}
      {hasKillPotion && (
        <div className="glass-card" style={{ marginBottom: 12, borderColor: killed ? 'rgba(239,68,68,0.4)' : 'var(--clr-border)' }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--clr-danger-light)', marginBottom: 8 }}>
            ☠️ Thuốc độc ({killed ? 'Đã dùng' : 'Còn 1'})
          </div>
          {!killed ? (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {targets.map((t) => (
                  <PlayerBtn
                    key={t.id}
                    player={t}
                    selected={killTarget === t.id}
                    onClick={() => setKillTarget(t.id)}
                    accent="red"
                    disabled={done || killed}
                  />
                ))}
              </div>
              <button
                className="btn btn-danger btn-full btn-sm"
                onClick={handleKill}
                disabled={!killTarget || done || killed || loadingKill}
              >
                {loadingKill ? <span className="spinner" style={{ width: 14, height: 14 }} /> : '☠️ Dùng thuốc độc'}
              </button>
            </>
          ) : (
            <div style={{ fontSize: '0.85rem', color: 'var(--clr-danger-light)' }}>✓ Thuốc độc đã được sử dụng</div>
          )}
        </div>
      )}

      {done ? (
        <DoneBanner message="Hành động đêm nay đã hoàn thành." />
      ) : (
        <button
          className="btn btn-ghost btn-full"
          onClick={handleSkip}
          style={{ marginTop: 8 }}
        >
          Bỏ qua / Kết thúc lượt
        </button>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   GUARD PANEL
════════════════════════════════════════════════════════════════════════════ */
function GuardPanel({ targets, done, onDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!targets) return <NightWaiting message="🛡️ Chờ đến lượt Bảo Vệ..." />;

  const handleProtect = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('guard_protect', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) onDone();
    });
  };

  return (
    <div className="page-enter">
      <RoleHeader
        emoji="🛡️"
        title="Bảo Vệ"
        subtitle="Chọn 1 người để bảo vệ thoát khỏi sói đêm nay"
        color="var(--clr-guard)"
      />

      <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-muted)', marginBottom: 10, fontWeight: 500 }}>
        🎯 Bảo vệ ai?
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
        {targets.map((t) => (
          <PlayerBtn
            key={t.id}
            player={t}
            selected={selected === t.id}
            onClick={() => setSelected(t.id)}
            accent="emerald"
            disabled={done}
          />
        ))}
      </div>

      {done ? (
        <DoneBanner message="Đã bảo vệ! Chúc họ may mắn." />
      ) : (
        <button
          className="btn btn-full btn-lg"
          onClick={handleProtect}
          disabled={!selected || loading}
          style={{ background: 'linear-gradient(135deg,#059669,var(--clr-emerald))', color: 'white' }}
        >
          {loading ? <span className="spinner" style={{ width: 18, height: 18 }} /> : '🛡️ Bảo vệ người này'}
        </button>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   CUPID PANEL
════════════════════════════════════════════════════════════════════════════ */
function CupidPanel({ targets, done, onDone }) {
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);

  if (!targets) return <NightWaiting message="💘 Chờ đến lượt Thần Tình Yêu..." />;

  const toggleSelect = (id) => {
    if (selected.includes(id)) {
      setSelected(selected.filter((s) => s !== id));
    } else if (selected.length < 2) {
      setSelected([...selected, id]);
    }
  };

  const handleLink = () => {
    if (selected.length !== 2) return;
    setLoading(true);
    // BUG-06 FIX: server lắng nghe 'cupid_select' với {lover1Id, lover2Id}
    // (server cũng hỗ trợ alias 'cupid_link' nhưng dùng đúng tên chuẩn vẫn tốt hơn)
    socket.emit('cupid_select', { lover1Id: selected[0], lover2Id: selected[1] }, (res) => {
      setLoading(false);
      if (res?.success) onDone();
    });
  };

  return (
    <div className="page-enter">
      <RoleHeader
        emoji="💘"
        title="Thần Tình Yêu"
        subtitle="Chọn 2 người để trở thành tình nhân của nhau"
        color="var(--clr-cupid)"
      />

      <div style={{
        fontSize: '0.8rem', fontWeight: 500,
        color: selected.length === 2 ? 'var(--clr-cupid)' : 'var(--clr-text-muted)',
        marginBottom: 10,
        transition: 'color 0.2s',
      }}>
        {selected.length === 0 && '💘 Chọn 2 người chơi (0/2)'}
        {selected.length === 1 && '💘 Chọn thêm 1 người nữa (1/2)'}
        {selected.length === 2 && '💕 Đã chọn đủ cặp đôi (2/2)'}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
        {(targets || []).map((t) => (
          <PlayerBtn
            key={t.id}
            player={t}
            selected={selected.includes(t.id)}
            onClick={() => toggleSelect(t.id)}
            accent="pink"
            disabled={done || (selected.length === 2 && !selected.includes(t.id))}
          />
        ))}
      </div>

      {done ? (
        <DoneBanner message="Tình yêu đã được kết nối! 💕" />
      ) : (
        <button
          className="btn btn-full btn-lg"
          onClick={handleLink}
          disabled={selected.length !== 2 || loading}
          style={{ background: 'linear-gradient(135deg,#be185d,var(--clr-cupid))', color: 'white' }}
        >
          {loading ? <span className="spinner" style={{ width: 18, height: 18 }} /> : '💘 Kết đôi tình nhân'}
        </button>
      )}
    </div>
  );
}
