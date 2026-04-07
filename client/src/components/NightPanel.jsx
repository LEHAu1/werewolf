/**
 * NightPanel — Role-specific night action UI
 * Each role sees a different interface during night phase
 */
import { useState } from 'react';
import useGameStore from '../store/gameStore';
import socket from '../socket';

export default function NightPanel() {
  const myRole = useGameStore((s) => s.myRole);
  const myPlayer = useGameStore((s) => s.myPlayer);
  const nightActionDone = useGameStore((s) => s.nightActionDone);
  const setNightActionDone = useGameStore((s) => s.setNightActionDone);
  const wolfInfo = useGameStore((s) => s.wolfInfo);
  const seerTargets = useGameStore((s) => s.seerTargets);
  const seerResult = useGameStore((s) => s.seerResult);
  const setSeerResult = useGameStore((s) => s.setSeerResult);
  const witchInfo = useGameStore((s) => s.witchInfo);
  const guardTargets = useGameStore((s) => s.guardTargets);
  const cupidTargets = useGameStore((s) => s.cupidTargets);
  const wolfVotes = useGameStore((s) => s.wolfVotes);
  const phaseTimer = useGameStore((s) => s.phaseTimer);

  const isAlive = myPlayer?.alive;

  if (!isAlive) {
    return (
      <NightWrapper title="☠️ Bạn đã chết">
        <p style={{ color: 'var(--clr-text-muted)', textAlign: 'center' }}>
          Linh hồn bạn lang thang trong đêm... Bạn chỉ có thể quan sát.
        </p>
      </NightWrapper>
    );
  }

  switch (myRole) {
    case 'Werewolf':
      return <WolfPanel wolfInfo={wolfInfo} wolfVotes={wolfVotes} nightActionDone={nightActionDone} setNightActionDone={setNightActionDone} phaseTimer={phaseTimer} />;
    case 'Seer':
      return <SeerPanel targets={seerTargets} result={seerResult} setSeerResult={setSeerResult} nightActionDone={nightActionDone} setNightActionDone={setNightActionDone} />;
    case 'Witch':
      return <WitchPanel info={witchInfo} nightActionDone={nightActionDone} setNightActionDone={setNightActionDone} />;
    case 'Guard':
      return <GuardPanel targets={guardTargets} nightActionDone={nightActionDone} setNightActionDone={setNightActionDone} />;
    case 'Cupid':
      return <CupidPanel targets={cupidTargets} nightActionDone={nightActionDone} setNightActionDone={setNightActionDone} />;
    default:
      return (
        <NightWrapper title="😴 Ngủ ngon">
          <div style={{ textAlign: 'center', fontSize: '3rem', marginBottom: 16 }}>💤</div>
          <p style={{ color: 'var(--clr-text-muted)', textAlign: 'center' }}>
            Bạn là Dân Làng. Hãy ngủ yên và chờ sáng mai...
          </p>
          <p style={{ color: 'var(--clr-text-dim)', textAlign: 'center', fontSize: '0.85rem', marginTop: 8 }}>
            Trong khi đó, Ma Sói đang âm mưu trong bóng tối 🐺
          </p>
        </NightWrapper>
      );
  }
}

// ─── Wrapper ─────────────────────────────────────────────────────────────────
function NightWrapper({ title, children, color = '#a855f7' }) {
  return (
    <div className="glass-card" style={{ textAlign: 'center' }}>
      <div style={{
        fontSize: '0.75rem',
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        color,
        fontWeight: 700,
        marginBottom: 16,
      }}>
        {title}
      </div>
      {children}
    </div>
  );
}

// ─── Wolf Panel ───────────────────────────────────────────────────────────────
function WolfPanel({ wolfInfo, wolfVotes, nightActionDone, setNightActionDone, phaseTimer }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const myPlayer = useGameStore((s) => s.myPlayer);

  const handleVote = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('wolf_vote', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) {
        setNightActionDone(true);
      } else {
        setError(res?.error || 'Không thể vote');
      }
    });
  };

  const votedCount = Object.keys(wolfVotes).length;
  const totalWolves = wolfInfo?.wolves?.length || 0;

  return (
    <NightWrapper title="🐺 Lượt của Ma Sói" color="#ef4444">
      {/* Wolf team */}
      {wolfInfo?.wolves && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239,68,68,0.1)', borderRadius: 10, border: '1px solid rgba(239,68,68,0.2)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--clr-danger-light)', marginBottom: 6 }}>Đồng đội Ma Sói</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {wolfInfo.wolves.map((w) => (
              <span key={w.id} style={{ padding: '3px 10px', background: 'rgba(239,68,68,0.15)', borderRadius: 99, fontSize: '0.85rem', color: 'var(--clr-danger-light)' }}>
                {w.name === myPlayer?.name ? '🐺 ' + w.name + ' (Bạn)' : '🐺 ' + w.name}
              </span>
            ))}
          </div>
        </div>
      )}

      <div style={{ fontSize: '0.85rem', color: 'var(--clr-text-muted)', marginBottom: 12 }}>
        {nightActionDone
          ? `✅ Bạn đã vote. Chờ đồng đội... (${votedCount}/${totalWolves} sói đã vote)`
          : 'Chọn nạn nhân đêm nay:'
        }
      </div>

      {/* Target list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {(wolfInfo?.targets || []).map((target) => (
          <button
            key={target.id}
            onClick={() => setSelected(target.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 14px',
              background: selected === target.id ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${selected === target.id ? '#ef4444' : 'var(--clr-border)'}`,
              borderRadius: 10,
              color: 'var(--clr-text)',
              cursor: 'pointer',
              width: '100%',
              textAlign: 'left',
              transition: 'all 0.2s',
            }}
          >
            <div className="avatar avatar-sm">{target.name[0]?.toUpperCase()}</div>
            <span style={{ flex: 1, fontWeight: 500 }}>{target.name}</span>
            {selected === target.id && <span>🩸</span>}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 10 }}>{error}</div>}

      <button
        className="btn btn-danger btn-full"
        onClick={handleVote}
        disabled={!selected || loading || nightActionDone}
      >
        {loading ? <span className="spinner" /> : nightActionDone ? '✅ Đã vote' : '🩸 Xác nhận giết'}
      </button>
    </NightWrapper>
  );
}

// ─── Seer Panel ───────────────────────────────────────────────────────────────
function SeerPanel({ targets, result, setSeerResult, nightActionDone, setNightActionDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleCheck = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('seer_check', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) setNightActionDone(true);
    });
  };

  return (
    <NightWrapper title="🔮 Tiên Tri — Xem bản chất" color="#06b6d4">
      {result ? (
        <div style={{ padding: '16px', background: result.isWolf ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', borderRadius: 12, border: `1px solid ${result.isWolf ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}` }}>
          <div style={{ fontSize: '2rem', marginBottom: 8 }}>{result.isWolf ? '🐺' : '👼'}</div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{result.targetName}</div>
          <div style={{ color: result.isWolf ? 'var(--clr-danger-light)' : 'var(--clr-emerald-light)', fontSize: '0.9rem' }}>
            {result.isWolf ? '⚠️ Là Ma Sói!' : '✅ Là người tốt lành'}
          </div>
          <div style={{ color: 'var(--clr-text-dim)', fontSize: '0.8rem', marginTop: 4 }}>
            Role: {result.role}
          </div>
        </div>
      ) : (
        <>
          <p style={{ color: 'var(--clr-text-muted)', marginBottom: 16, fontSize: '0.875rem' }}>
            Chọn 1 người để xem họ là Ma Sói hay Dân Làng:
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {(targets || []).map((t) => (
              <button key={t.id} onClick={() => setSelected(t.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: selected === t.id ? 'rgba(6,182,212,0.1)' : 'rgba(255,255,255,0.04)', border: `1px solid ${selected === t.id ? '#06b6d4' : 'var(--clr-border)'}`, borderRadius: 10, color: 'var(--clr-text)', cursor: 'pointer', width: '100%', textAlign: 'left' }}>
                <div className="avatar avatar-sm">{t.name[0]?.toUpperCase()}</div>
                <span style={{ flex: 1, fontWeight: 500 }}>{t.name}</span>
                {selected === t.id && <span style={{ color: '#06b6d4' }}>🔮</span>}
              </button>
            ))}
          </div>
          <button className="btn btn-full" onClick={handleCheck} disabled={!selected || loading || nightActionDone}
            style={{ background: 'linear-gradient(135deg, #0891b2, #06b6d4)', color: 'white' }}>
            {loading ? <span className="spinner" /> : '🔮 Soi bói'}
          </button>
        </>
      )}
    </NightWrapper>
  );
}

// ─── Witch Panel ──────────────────────────────────────────────────────────────
function WitchPanel({ info, nightActionDone, setNightActionDone }) {
  const [loading, setLoading] = useState(false);
  const [killTarget, setKillTarget] = useState(null);
  const [done, setDone] = useState(nightActionDone);

  const doAction = (action, targetId = null) => {
    setLoading(true);
    socket.emit('witch_action', { action, targetId }, (res) => {
      setLoading(false);
      if (res?.success) {
        setDone(true);
        setNightActionDone(true);
      }
    });
  };

  if (!info) return <NightWrapper title="🧙‍♀️ Phù Thủy — Chờ đợi..."><div className="spinner" style={{ margin: '0 auto' }} /></NightWrapper>;

  return (
    <NightWrapper title="🧙‍♀️ Phù Thủy — Hành động" color="#a855f7">
      {/* Wolf target info */}
      {info.wolfTarget && (
        <div style={{ marginBottom: 16, padding: '12px', background: 'rgba(239,68,68,0.1)', borderRadius: 10, border: '1px solid rgba(239,68,68,0.3)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--clr-danger-light)', marginBottom: 4 }}>🐺 Ma Sói định giết đêm nay:</div>
          <div style={{ fontWeight: 700, color: 'var(--clr-text)' }}>{info.wolfTargetName}</div>
        </div>
      )}

      {/* Potions */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        {info.hasSavePotion && info.wolfTarget && !done && (
          <button className="btn btn-success btn-full" onClick={() => doAction('save')} disabled={loading}>
            {loading ? <span className="spinner" /> : '💚 Cứu ' + info.wolfTargetName}
          </button>
        )}
        {!info.hasSavePotion && (
          <div style={{ flex: 1, padding: '10px', background: 'rgba(255,255,255,0.03)', borderRadius: 10, border: '1px solid var(--clr-border)', color: 'var(--clr-text-dim)', fontSize: '0.85rem', textAlign: 'center' }}>
            Đã dùng bình cứu
          </div>
        )}
      </div>

      {/* Kill potion */}
      {info.hasKillPotion && !done && (
        <>
          <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-muted)', marginBottom: 8 }}>🧪 Chọn người để dùng bình độc:</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '150px', overflowY: 'auto', marginBottom: 10 }}>
            {(info.targets || []).map((t) => (
              <button key={t.id} onClick={() => setKillTarget(t.id)}
                style={{ padding: '8px 12px', background: killTarget === t.id ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.04)', border: `1px solid ${killTarget === t.id ? '#ef4444' : 'var(--clr-border)'}`, borderRadius: 8, color: 'var(--clr-text)', cursor: 'pointer', textAlign: 'left', fontSize: '0.85rem' }}>
                {t.name} {killTarget === t.id ? '☠️' : ''}
              </button>
            ))}
          </div>
          {killTarget && <button className="btn btn-danger btn-full" onClick={() => doAction('kill', killTarget)} disabled={loading} style={{ marginBottom: 8 }}>☠️ Dùng bình độc</button>}
        </>
      )}

      {!done && (
        <button className="btn btn-ghost btn-full" onClick={() => doAction('skip')} disabled={loading}>
          ↩️ Bỏ qua (không làm gì)
        </button>
      )}

      {done && (
        <div className="alert alert-success" style={{ justifyContent: 'center' }}>✅ Đã thực hiện hành động đêm nay</div>
      )}
    </NightWrapper>
  );
}

// ─── Guard Panel ──────────────────────────────────────────────────────────────
function GuardPanel({ targets, nightActionDone, setNightActionDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleProtect = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('guard_protect', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) setNightActionDone(true);
    });
  };

  return (
    <NightWrapper title="🛡️ Hiệp Sĩ — Bảo vệ" color="#10b981">
      <p style={{ color: 'var(--clr-text-muted)', marginBottom: 16, fontSize: '0.875rem' }}>
        Chọn 1 người để bảo vệ khỏi Ma Sói đêm nay:
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {(targets || []).map((t) => (
          <button key={t.id} onClick={() => setSelected(t.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: selected === t.id ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.04)', border: `1px solid ${selected === t.id ? '#10b981' : 'var(--clr-border)'}`, borderRadius: 10, color: 'var(--clr-text)', cursor: 'pointer', width: '100%', textAlign: 'left' }}>
            <div className="avatar avatar-sm">{t.name[0]?.toUpperCase()}</div>
            <span style={{ flex: 1, fontWeight: 500 }}>{t.name}</span>
            {selected === t.id && <span>🛡️</span>}
          </button>
        ))}
      </div>
      {nightActionDone ? (
        <div className="alert alert-success" style={{ justifyContent: 'center' }}>✅ Đã bảo vệ thành công</div>
      ) : (
        <button className="btn btn-full btn-success" onClick={handleProtect} disabled={!selected || loading}>
          {loading ? <span className="spinner" /> : '🛡️ Bảo vệ'}
        </button>
      )}
    </NightWrapper>
  );
}

// ─── Cupid Panel ──────────────────────────────────────────────────────────────
function CupidPanel({ targets, nightActionDone, setNightActionDone }) {
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);

  const toggleSelect = (id) => {
    if (selected.includes(id)) {
      setSelected(selected.filter((s) => s !== id));
    } else if (selected.length < 2) {
      setSelected([...selected, id]);
    }
  };

  const handleSelect = () => {
    if (selected.length !== 2) return;
    setLoading(true);
    socket.emit('cupid_select', { lover1Id: selected[0], lover2Id: selected[1] }, (res) => {
      setLoading(false);
      if (res?.success) setNightActionDone(true);
    });
  };

  if (nightActionDone) {
    return (
      <NightWrapper title="💘 Thần Tình Yêu" color="#ec4899">
        <div style={{ fontSize: '3rem', marginBottom: 12 }}>💕</div>
        <div className="alert alert-success" style={{ justifyContent: 'center' }}>✅ Đã tạo cặp đôi thành công!</div>
      </NightWrapper>
    );
  }

  return (
    <NightWrapper title="💘 Thần Tình Yêu — Ghép đôi" color="#ec4899">
      <p style={{ color: 'var(--clr-text-muted)', marginBottom: 16, fontSize: '0.875rem' }}>
        Chọn 2 người để trở thành tình nhân. Khi 1 người chết, người kia cũng chết theo.
        <br/><span style={{ color: '#ec4899' }}>Đã chọn: {selected.length}/2</span>
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {(targets || []).map((t) => (
          <button key={t.id} onClick={() => toggleSelect(t.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: selected.includes(t.id) ? 'rgba(236,72,153,0.1)' : 'rgba(255,255,255,0.04)', border: `1px solid ${selected.includes(t.id) ? '#ec4899' : 'var(--clr-border)'}`, borderRadius: 10, color: 'var(--clr-text)', cursor: 'pointer', width: '100%', textAlign: 'left' }}>
            <div className="avatar avatar-sm">{t.name[0]?.toUpperCase()}</div>
            <span style={{ flex: 1, fontWeight: 500 }}>{t.name}</span>
            {selected.includes(t.id) && <span>💕</span>}
          </button>
        ))}
      </div>
      <button className="btn btn-full" onClick={handleSelect} disabled={selected.length !== 2 || loading}
        style={{ background: 'linear-gradient(135deg, #be185d, #ec4899)', color: 'white' }}>
        {loading ? <span className="spinner" /> : '💘 Ghép đôi'}
      </button>
    </NightWrapper>
  );
}
