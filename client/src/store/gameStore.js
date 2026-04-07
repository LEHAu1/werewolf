/**
 * Global Zustand Store — Ma Sói Game State
 */
import { create } from 'zustand';

const useGameStore = create((set, get) => ({
  // ─── Connection ───────────────────────────────────────────────────────────
  connected: false,
  setConnected: (connected) => set({ connected }),

  // ─── Player (me) ─────────────────────────────────────────────────────────
  myPlayer: null, // { id, name, role, alive, isHost }
  setMyPlayer: (player) => set({ myPlayer: player }),
  updateMyPlayer: (patch) =>
    set((state) => ({ myPlayer: state.myPlayer ? { ...state.myPlayer, ...patch } : null })),

  // Role info
  myRole: null,      // role string 'Werewolf' etc.
  myRoleInfo: null,  // { description, team, teammates? }
  setMyRole: (role, roleInfo) => set({ myRole: role, myRoleInfo: roleInfo }),

  // Lovers
  myLover: null, // { partnerId, partnerName }
  setMyLover: (lover) => set({ myLover: lover }),

  // ─── Room ─────────────────────────────────────────────────────────────────
  room: null,  // { id, name, phase, hostId, maxPlayers }
  setRoom: (room) => set({ room }),
  updateRoom: (patch) =>
    set((state) => ({ room: state.room ? { ...state.room, ...patch } : null })),

  // ─── Players ─────────────────────────────────────────────────────────────
  players: [],  // [{ id, name, alive, isHost, role? }]
  setPlayers: (players) => set({ players }),
  addPlayer: (player) =>
    set((state) => {
      if (state.players.find((p) => p.id === player.id)) return {};
      return { players: [...state.players, player] };
    }),
  removePlayer: (playerId) =>
    set((state) => ({ players: state.players.filter((p) => p.id !== playerId) })),
  updatePlayer: (playerId, patch) =>
    set((state) => ({
      players: state.players.map((p) => (p.id === playerId ? { ...p, ...patch } : p)),
    })),

  // ─── Phase ────────────────────────────────────────────────────────────────
  phase: 'waiting',  // 'waiting' | 'night' | 'day' | 'ended'
  setPhase: (phase) => set({ phase }),
  round: 0,
  setRound: (round) => set({ round }),

  // Phase timer
  phaseTimer: null,
  setPhaseTimer: (seconds) => set({ phaseTimer: seconds }),

  // ─── Night info ───────────────────────────────────────────────────────────
  wolfInfo: null,    // { wolves[], targets[] }
  setWolfInfo: (info) => set({ wolfInfo: info }),
  seerTargets: null, // [{ id, name }]
  setSeerTargets: (targets) => set({ seerTargets: targets }),
  seerResult: null,  // { targetName, role, isWolf }
  setSeerResult: (result) => set({ seerResult: result }),
  witchInfo: null,   // { wolfTarget, wolfTargetName, hasSavePotion, hasKillPotion, targets[] }
  setWitchInfo: (info) => set({ witchInfo: info }),
  guardTargets: null,
  setGuardTargets: (targets) => set({ guardTargets: targets }),
  cupidTargets: null,
  setCupidTargets: (targets) => set({ cupidTargets: targets }),

  // Track what night actions this player has done
  nightActionDone: false,
  setNightActionDone: (done) => set({ nightActionDone: done }),

  // Wolf votes summary { voterId: targetId }
  wolfVotes: {},
  setWolfVotes: (votes) => set({ wolfVotes: votes }),

  // ─── Day ──────────────────────────────────────────────────────────────────
  dayDeaths: [],    // [{ id, name, role }]
  setDayDeaths: (deaths) => set({ dayDeaths: deaths }),

  dayVoteSummary: [],  // [{ id, name, count }]
  setDayVoteSummary: (summary) => set({ dayVoteSummary: summary }),
  myDayVote: null,
  setMyDayVote: (id) => set({ myDayVote: id }),

  executedPlayer: null,
  setExecutedPlayer: (player) => set({ executedPlayer: player }),

  // ─── Chat ─────────────────────────────────────────────────────────────────
  messages: {
    public: [],
    wolf: [],
    lover: [],
    ghost: [],
  },
  addMessage: (message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [message.channel]: [...(state.messages[message.channel] || []), message],
      },
    })),
  currentChannel: 'public',
  setCurrentChannel: (channel) => set({ currentChannel: channel }),

  // ─── Game Result ──────────────────────────────────────────────────────────
  gameResult: null,  // { winner, reason, players[], rounds }
  setGameResult: (result) => set({ gameResult: result }),

  // Lover announcement
  loverDiedEvent: null,
  setLoverDiedEvent: (event) => set({ loverDiedEvent: event }),

  // ─── Phase Overlay ────────────────────────────────────────────────────────
  showPhaseOverlay: false,
  phaseOverlayData: null,
  showOverlay: (data) => set({ showPhaseOverlay: true, phaseOverlayData: data }),
  hideOverlay: () => set({ showPhaseOverlay: false, phaseOverlayData: null }),

  // ─── Reset ────────────────────────────────────────────────────────────────
  reset: () =>
    set({
      myPlayer: null,
      myRole: null,
      myRoleInfo: null,
      myLover: null,
      room: null,
      players: [],
      phase: 'waiting',
      round: 0,
      phaseTimer: null,
      wolfInfo: null,
      seerTargets: null,
      seerResult: null,
      witchInfo: null,
      guardTargets: null,
      cupidTargets: null,
      nightActionDone: false,
      wolfVotes: {},
      dayDeaths: [],
      dayVoteSummary: [],
      myDayVote: null,
      executedPlayer: null,
      messages: { public: [], wolf: [], lover: [], ghost: [] },
      currentChannel: 'public',
      gameResult: null,
      loverDiedEvent: null,
    }),
}));

export default useGameStore;
