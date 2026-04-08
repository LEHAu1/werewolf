/**
 * GamePage — Main game screen
 * Handles all socket events during gameplay and renders phase-appropriate UI
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import socket from '../socket';
import useGameStore from '../store/gameStore';

import PlayerList from '../components/PlayerList';
import ChatBox from '../components/ChatBox';
import NightPanel from '../components/NightPanel';
import VotePanel from '../components/VotePanel';
import PhaseOverlay from '../components/PhaseOverlay';
import ResultModal from '../components/ResultModal';
import { RoleCard } from '../components/RoleBadge';

export default function GamePage() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  // Store state
  const myPlayer = useGameStore((s) => s.myPlayer);
  const myRole = useGameStore((s) => s.myRole);
  const myRoleInfo = useGameStore((s) => s.myRoleInfo);
  const myLover = useGameStore((s) => s.myLover);
  const room = useGameStore((s) => s.room);
  const players = useGameStore((s) => s.players);
  const phase = useGameStore((s) => s.phase);
  const round = useGameStore((s) => s.round);
  const phaseTimer = useGameStore((s) => s.phaseTimer);
  const dayDeaths = useGameStore((s) => s.dayDeaths);
  const dayVoteSummary = useGameStore((s) => s.dayVoteSummary);
  const gameResult = useGameStore((s) => s.gameResult);
  const loverDiedEvent = useGameStore((s) => s.loverDiedEvent);
  const showPhaseOverlay = useGameStore((s) => s.showPhaseOverlay);
  const phaseOverlayData = useGameStore((s) => s.phaseOverlayData);

  // Store actions
  const {
    setMyRole, setMyPlayer, setPlayers, updatePlayer, setRoom, updateRoom,
    setPhase, setRound, setPhaseTimer,
    setWolfInfo, setSeerTargets, setSeerResult, setWitchInfo, setGuardTargets, setCupidTargets,
    setWolfVotes, setNightActionDone,
    setDayDeaths, setDayVoteSummary, setMyDayVote, setExecutedPlayer,
    addMessage, setCurrentChannel,
    setGameResult, setMyLover, setLoverDiedEvent,
    showOverlay, hideOverlay, reset,
  } = useGameStore.getState();

  // Local UI state
  const [showRoleReveal, setShowRoleReveal] = useState(false);
  const [activeTab, setActiveTab] = useState('game');
  const [deathNotice, setDeathNotice] = useState(null);
  const [timerEndsAt, setTimerEndsAt] = useState(null);
  const [hunterPending, setHunterPending] = useState(false);
  const [chiefPending, setChiefPending] = useState(false);
  const [pendingTargets, setPendingTargets] = useState([]);

  // ─── Socket setup ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket.connected) socket.connect();

    // Role assignment
    socket.on('assign_role', (data) => {
      setMyRole(data.role, { description: data.description, team: data.team, teammates: data.teammates });
      setShowRoleReveal(true);
    });

    // Phase management is now handled globally in socket.js via 'phase_changed'
    // This component only listens for role-specific or game-event events.

    // Night role-specific events
    socket.on('wolf_info', (info) => setWolfInfo(info));
    socket.on('seer_turn', ({ targets }) => { setSeerTargets(targets); setSeerResult(null); });
    socket.on('seer_result', (result) => setSeerResult(result));
    socket.on('witch_turn', (info) => setWitchInfo(info));
    socket.on('guard_turn', ({ targets }) => setGuardTargets(targets));
    socket.on('cupid_turn', ({ players: p }) => setCupidTargets(p));
    socket.on('you_are_lovers', (data) => {
      setMyLover(data);
      // Add system message
      addMessage({
        id: Date.now(),
        channel: 'lover',
        playerName: '💕 Hệ thống',
        text: `${data.partnerName} là tình nhân của bạn! Nếu một trong hai chết, người còn lại cũng sẽ qua đời...`,
        timestamp: Date.now(),
      });
      setCurrentChannel('lover');
    });

    socket.on('wolf_vote_resolved', ({ targetId, targetName }) => {
      if (targetName) {
        addMessage({
          id: Date.now(),
          channel: 'wolf',
          playerName: '🐺 Sói đã chọn',
          text: `Đêm nay sẽ giết: ${targetName}`,
          timestamp: Date.now(),
        });
      }
    });

    socket.on('vote_update', (data) => {
      if (data.context === 'wolf_night') {
        setWolfVotes(data.votes || {});
      } else if (data.context === 'day_vote') {
        setDayVoteSummary(data.summary || []);
      }
    });

    // Phase-specific data is still received via these events

    socket.on('player_executed', ({ executed, noExecution }) => {
      setExecutedPlayer(executed || null);
      if (executed) {
        updatePlayer(executed.id, { alive: false, role: executed.role });
        setDeathNotice({ deaths: [executed], byVote: true });
        setTimeout(() => setDeathNotice(null), 4000);
      }
    });

    socket.on('lover_died', ({ died, reason }) => {
      setLoverDiedEvent({ died, reason });
      updatePlayer(died.id, { alive: false, role: died.role });
      setTimeout(() => setLoverDiedEvent(null), 5000);
    });

    // phase_timer is handled via endsAt in room state

    // Hunter death trigger
    socket.on('hunter_turn', ({ targets }) => {
      setHunterPending(true);
      setPendingTargets(targets);
    });

    // Village Chief transfer trigger
    socket.on('chief_must_transfer', ({ alivePlayers: ap }) => {
      setChiefPending(true);
      setPendingTargets(ap);
    });

    // Wolf new member (cursed player)
    socket.on('wolf_new_member', ({ id, name }) => {
      addMessage({ id: Date.now(), channel: 'wolf', playerName: '🌀 Hệ thống', text: `${name} đã bị nguyền và gia nhập phe Sói!`, timestamp: Date.now() });
    });

    // End game
    socket.on('end_game', (result) => {      setGameResult(result);
      setPhase('ended');
    });

    // Chat
    socket.on('new_message', (msg) => addMessage(msg));

    // Player updates handled via room_state
    // socket.on('player_left', ...), socket.on('player_joined', ...) moved to room_state

    return () => {
      socket.off('assign_role');
      socket.off('wolf_info');
      socket.off('seer_turn');
      socket.off('seer_result');
      socket.off('witch_turn');
      socket.off('guard_turn');
      socket.off('cupid_turn');
      socket.off('you_are_lovers');
      socket.off('wolf_vote_resolved');
      socket.off('vote_update');
      socket.off('player_executed');
      socket.off('lover_died');
      socket.off('end_game');
      socket.off('new_message');
      socket.off('player_left');
      socket.off('hunter_turn');
      socket.off('chief_must_transfer');
      socket.off('wolf_new_member');
    };
  }, []);

  // ─── Death Announcements ───────────────────────────────────────────────────
  useEffect(() => {
    const result = room?.lastNightResult;
    if (room?.subPhase === 'day_announce' && result) {
      // Cập nhật danh sách người chết
      setDayDeaths(result.killed || []);
      
      // Cập nhật trạng thái sống/chết cục bộ
      result.killed?.forEach((d) => updatePlayer(d.id, { alive: false, role: d.role }));
      
      // Hiển thị thông báo chết (Death Notice)
      if (result.killed?.length > 0 || result.saved?.length > 0) {
        setDeathNotice({ deaths: result.killed, saved: result.saved });
        setTimeout(() => setDeathNotice(null), 8000);
      }
    }
  }, [room?.subPhase, room?.lastNightResult]);

  // ─── Timer Synchronization ──────────────────────────────────────────────────
  // Timer hiện tại được server cập nhật mỗi giây qua room_state -> gameStore.phaseTimer

  // ─── Overlay Auto-trigger ──────────────────────────────────────────────────
  useEffect(() => {
    if (phase === 'night') {
      showOverlay({ phase: 'night', round });
      setNightActionDone(false);
      setCurrentChannel('public');
    } else if (phase === 'day') {
      showOverlay({ phase: 'day', round });
      setCurrentChannel('public');
    }
  }, [phase, round, showOverlay, setNightActionDone, setCurrentChannel]);

  // Determine available chat channels
  const getChatChannels = () => {
    const channels = ['public'];
    if (myRole === 'Werewolf') channels.push('wolf');
    if (myLover) channels.push('lover');
    if (!myPlayer?.alive) channels.push('ghost');
    return channels;
  };

  // ─── Role Reveal Screen ────────────────────────────────────────────────────
  if (showRoleReveal && myRole) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <div className="stars-bg" />
        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', width: '100%', maxWidth: '380px' }}>
          <div style={{ color: 'var(--clr-text-muted)', fontSize: '0.85rem', marginBottom: 24, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            Game đã bắt đầu • Role của bạn là
          </div>
          <div className="glass" style={{ padding: 32, marginBottom: 24 }}>
            <RoleCard role={myRole} description={myRoleInfo?.description} teammates={myRoleInfo?.teammates || []} />
          </div>
          {myLover && (
            <div className="glass-card" style={{ marginBottom: 16, textAlign: 'center', borderColor: 'rgba(236,72,153,0.3)' }}>
              💕 Tình nhân của bạn: <strong>{myLover.partnerName}</strong>
            </div>
          )}
          <button className="btn btn-primary btn-lg btn-full" onClick={() => setShowRoleReveal(false)}>
            Bắt đầu chơi →
          </button>
        </div>
      </div>
    );
  }

  // ─── Phase Overlay ─────────────────────────────────────────────────────────
  if (showPhaseOverlay && phaseOverlayData) {
    return (
      <PhaseOverlay
        phase={phaseOverlayData.phase}
        round={phaseOverlayData.round}
        onHide={() => hideOverlay()}
      />
    );
  }

  // ─── End Game ──────────────────────────────────────────────────────────────
  if (gameResult) {
    return (
      <ResultModal
        onPlayAgain={() => {
          reset();
          navigate('/');
        }}
      />
    );
  }

  // ─── Hunter Shot Modal ────────────────────────────────────────────────────
  if (hunterPending) {
    return (
      <HunterModal targets={pendingTargets} onDone={() => { setHunterPending(false); setPendingTargets([]); }} />
    );
  }

  // ─── Chief Transfer Modal ─────────────────────────────────────────────────
  if (chiefPending) {
    return (
      <ChiefModal targets={pendingTargets} onDone={() => { setChiefPending(false); setPendingTargets([]); }} />
    );
  }

  // ─── Main Game UI ──────────────────────────────────────────────────────────
  const alivePlayers = players.filter((p) => p.alive);

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--clr-bg)' }}>

      {/* ─── Top Bar ──────────────────────────────────────────────────────── */}
      <div style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        background: 'rgba(5,5,8,0.9)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid var(--clr-border)',
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}>
        {/* Phase indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: phase === 'night' ? '#a855f7' : '#f59e0b',
            boxShadow: `0 0 8px ${phase === 'night' ? '#a855f7' : '#f59e0b'}`,
          }} />
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.9rem' }}>
            {phase === 'night' ? `Đêm ${round}` : `Ngày ${round}`}
          </span>
        </div>

        {/* Timer */}
        {phaseTimer !== null && (
          <div className={phaseTimer <= 30 ? 'timer-urgent' : ''} style={{
            fontFamily: 'monospace',
            fontSize: '1rem',
            fontWeight: 700,
            color: phaseTimer <= 30 ? 'var(--clr-danger)' : 'var(--clr-amber)',
          }}>
            {Math.floor(phaseTimer / 60).toString().padStart(2, '0')}:{(phaseTimer % 60).toString().padStart(2, '0')}
          </div>
        )}

        {/* My role badge */}
        {myRole && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-dim)' }}>
              {myPlayer?.alive ? '' : '☠️'}
            </span>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--clr-text-muted)' }}>
              {myRole}
            </span>
          </div>
        )}
      </div>

      {/* ─── Death Notice ─────────────────────────────────────────────────── */}
      {deathNotice && (
        <div style={{
          padding: '12px 16px',
          background: 'rgba(239,68,68,0.15)',
          borderBottom: '1px solid rgba(239,68,68,0.3)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}>
          {deathNotice.deaths?.map((d) => (
            <div key={d.id} className="death-announcement">
              <div style={{ fontWeight: 600 }}>
                {deathNotice.byVote ? '⚖️ Treo cổ:' : '🌙 Trong đêm qua:'} {d.name} đã chết
              </div>
              {d.role && (
                <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-muted)', marginTop: 2 }}>
                  Họ là {d.role}
                </div>
              )}
            </div>
          ))}
          {deathNotice.saved?.map?.((s) => (
            <div key={s.id} style={{
              padding: '8px 12px',
              background: 'rgba(16,185,129,0.1)',
              borderRadius: 8,
              border: '1px solid rgba(16,185,129,0.2)',
              fontSize: '0.85rem',
              color: 'var(--clr-emerald-light)',
            }}>
              💚 {s.name} đã được cứu!
            </div>
          ))}
        </div>
      )}

      {deathNotice && loverDiedEvent && (
        <div style={{ padding: '12px 16px', background: 'rgba(236,72,153,0.1)', borderBottom: '1px solid rgba(236,72,153,0.3)' }}>
          <div style={{ color: '#f9a8d4', fontWeight: 600 }}>💔 {loverDiedEvent.reason}</div>
        </div>
      )}

      {/* ─── Mobile Tab Bar ───────────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        background: 'rgba(10,10,18,0.8)',
        borderBottom: '1px solid var(--clr-border)',
        flexShrink: 0,
      }}>
        {[
          { id: 'game', label: phase === 'night' ? '🌙 Hành động' : '☀️ Bỏ phiếu' },
          { id: 'players', label: `👥 (${alivePlayers.length})` },
          { id: 'chat', label: '💬 Chat' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1,
              padding: '12px 8px',
              background: activeTab === tab.id ? 'rgba(168,85,247,0.1)' : 'transparent',
              border: 'none',
              borderBottom: activeTab === tab.id ? '2px solid var(--clr-primary)' : '2px solid transparent',
              color: activeTab === tab.id ? 'var(--clr-primary-light)' : 'var(--clr-text-dim)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── Main Content ─────────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>

        {/* Game Panel — Night actions or Day vote */}
        {activeTab === 'game' && (
          <div className="page-enter">
            {phase === 'night' ? (
              <NightPanel />
            ) : phase === 'day' ? (
              <VotePanel />
            ) : (
              <div className="glass-card" style={{ textAlign: 'center', padding: '32px' }}>
                <div style={{ fontSize: '3rem', marginBottom: 12 }}>⏳</div>
                <div style={{ color: 'var(--clr-text-muted)' }}>Chờ game bắt đầu...</div>
              </div>
            )}
          </div>
        )}

        {/* Players */}
        {activeTab === 'players' && (
          <div className="page-enter">
            {/* My role card */}
            {myRole && (
              <div className="glass-card" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ fontSize: '2rem' }}>
                  {{ Werewolf: '🐺', Seer: '🔮', Witch: '🧙‍♀️', Guard: '🛡️', Cupid: '💘', Hunter: '🏹', Villager: '👨‍🌾' }[myRole] || '❓'}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Bạn là {myRole}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-muted)' }}>
                    {myPlayer?.alive ? '💚 Đang sống' : '☠️ Đã chết'}
                    {myLover && ` • 💕 Tình nhân: ${myLover.partnerName}`}
                  </div>
                </div>
              </div>
            )}
            <PlayerList
              players={players}
              myId={myPlayer?.id}
              phase={phase}
              votes={dayVoteSummary}
              lovers={[myLover?.partnerId].filter(Boolean)}
            />
          </div>
        )}

        {/* Chat */}
        {activeTab === 'chat' && (
          <div className="page-enter" style={{ height: 'calc(100dvh - 200px)' }}>
            <ChatBox availableChannels={getChatChannels()} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Hunter Modal ─────────────────────────────────────────────────────────────
function HunterModal({ targets, onDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const handleShoot = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('hunter_target', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) onDone();
    });
  };
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'rgba(0,0,0,0.9)' }}>
      <div className="glass" style={{ padding: 28, width: '100%', maxWidth: 400, textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', marginBottom: 12 }}>🏹</div>
        <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: 8, color: '#f59e0b' }}>Thợ Săn — Bạn đã chết!</h2>
        <p style={{ color: 'var(--clr-text-muted)', marginBottom: 20, fontSize: '0.9rem' }}>Chọn 1 người để kéo chết theo bạn:</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          {targets.map((t) => (
            <button key={t.id} onClick={() => setSelected(t.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: selected === t.id ? 'rgba(245,158,11,0.15)' : 'rgba(255,255,255,0.04)', border: `1px solid ${selected === t.id ? '#f59e0b' : 'var(--clr-border)'}`, borderRadius: 10, color: 'var(--clr-text)', cursor: 'pointer', width: '100%', textAlign: 'left' }}>
              <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700 }}>{t.name[0]?.toUpperCase()}</div>
              <span style={{ flex: 1, fontWeight: 500 }}>{t.name}</span>
              {selected === t.id && <span>🏹</span>}
            </button>
          ))}
        </div>
        <button className="btn btn-full" onClick={handleShoot} disabled={!selected || loading}
          style={{ background: 'linear-gradient(135deg,#d97706,#f59e0b)', color: '#1c1200' }}>
          {loading ? <span className="spinner" /> : '🏹 Bắn'}
        </button>
      </div>
    </div>
  );
}

// ─── Chief Transfer Modal ──────────────────────────────────────────────────────
function ChiefModal({ targets, onDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const handleTransfer = () => {
    if (!selected) return;
    setLoading(true);
    socket.emit('chief_transfer', { targetId: selected }, (res) => {
      setLoading(false);
      if (res?.success) onDone();
    });
  };
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'rgba(0,0,0,0.9)' }}>
      <div className="glass" style={{ padding: 28, width: '100%', maxWidth: 400, textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', marginBottom: 12 }}>👑</div>
        <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: 8, color: '#fcd34d' }}>Trưởng Làng — Truyền quyền</h2>
        <p style={{ color: 'var(--clr-text-muted)', marginBottom: 20, fontSize: '0.9rem' }}>Bạn đã chết. Chọn người kế nhiệm Trưởng Làng:</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          {targets.map((t) => (
            <button key={t.id} onClick={() => setSelected(t.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: selected === t.id ? 'rgba(252,211,77,0.15)' : 'rgba(255,255,255,0.04)', border: `1px solid ${selected === t.id ? '#fcd34d' : 'var(--clr-border)'}`, borderRadius: 10, color: 'var(--clr-text)', cursor: 'pointer', width: '100%', textAlign: 'left' }}>
              <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700 }}>{t.name[0]?.toUpperCase()}</div>
              <span style={{ flex: 1, fontWeight: 500 }}>{t.name}</span>
              {selected === t.id && <span>👑</span>}
            </button>
          ))}
        </div>
        <button className="btn btn-full" onClick={handleTransfer} disabled={!selected || loading}
          style={{ background: 'linear-gradient(135deg,#b45309,#fcd34d)', color: '#1c1200' }}>
          {loading ? <span className="spinner" /> : '👑 Truyền quyền'}
        </button>
      </div>
    </div>
  );
}
