/**
 * ChatBox — Multi-channel chat UI
 */
import { useState, useEffect, useRef } from 'react';
import useGameStore from '../store/gameStore';
import socket from '../socket';

const CHANNEL_META = {
  public:  { label: '🌍 Công khai', color: '#94a3b8', desc: 'Tất cả mọi người' },
  wolf:    { label: '🐺 Sói Chat', color: '#ef4444', desc: 'Chỉ Ma Sói' },
  lover:   { label: '💕 Tình nhân', color: '#ec4899', desc: 'Chỉ cặp đôi bạn' },
  ghost:   { label: '👻 Ma', color: '#6b7280', desc: 'Người đã chết' },
};

export default function ChatBox({ availableChannels = ['public'], compact = false }) {
  const messages = useGameStore((s) => s.messages);
  const currentChannel = useGameStore((s) => s.currentChannel);
  const setCurrentChannel = useGameStore((s) => s.setCurrentChannel);
  const myPlayer = useGameStore((s) => s.myPlayer);
  const phase = useGameStore((s) => s.phase);

  const [input, setInput] = useState('');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages[currentChannel]?.length]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    socket.emit('send_message', { channel: currentChannel, text: input.trim() });
    setInput('');
    inputRef.current?.focus();
  };

  const channelMessages = messages[currentChannel] || [];
  const canChat = availableChannels.includes(currentChannel);
  const isPublicDisabled = currentChannel === 'public' && phase === 'night';

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: compact ? '300px' : '100%',
      background: 'rgba(10,10,20,0.6)',
      backdropFilter: 'blur(12px)',
      border: '1px solid var(--clr-border)',
      borderRadius: 'var(--radius-lg)',
      overflow: 'hidden',
    }}>
      {/* Channel Tabs */}
      <div style={{
        display: 'flex',
        borderBottom: '1px solid var(--clr-border)',
        overflowX: 'auto',
        flexShrink: 0,
      }}>
        {availableChannels.map((ch) => {
          const meta = CHANNEL_META[ch];
          const isActive = currentChannel === ch;
          const unread = messages[ch]?.length || 0;
          return (
            <button
              key={ch}
              onClick={() => setCurrentChannel(ch)}
              style={{
                padding: '10px 14px',
                background: isActive ? 'rgba(255,255,255,0.07)' : 'transparent',
                border: 'none',
                borderBottom: isActive ? `2px solid ${meta.color}` : '2px solid transparent',
                color: isActive ? meta.color : 'var(--clr-text-dim)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s ease',
                flexShrink: 0,
              }}
            >
              {meta.label}
              {unread > 0 && !isActive && (
                <span style={{
                  marginLeft: 5,
                  background: meta.color,
                  color: 'white',
                  borderRadius: '99px',
                  fontSize: '0.65rem',
                  padding: '1px 5px',
                }}>
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Messages */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}>
        {channelMessages.length === 0 ? (
          <div style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--clr-text-dim)',
            fontSize: '0.85rem',
            flexDirection: 'column',
            gap: 8,
          }}>
            <span style={{ fontSize: '2rem' }}>
              {CHANNEL_META[currentChannel]?.label?.split(' ')[0]}
            </span>
            <span>Chưa có tin nhắn</span>
          </div>
        ) : (
          channelMessages.map((msg) => {
            const isMe = msg.playerId === myPlayer?.id;
            return (
              <div
                key={msg.id}
                className="chat-message"
                style={{
                  display: 'flex',
                  flexDirection: isMe ? 'row-reverse' : 'row',
                  gap: 8,
                  alignItems: 'flex-end',
                }}
              >
                {/* Avatar */}
                {!isMe && (
                  <div className="avatar avatar-sm" style={{ flexShrink: 0, fontSize: '0.7rem' }}>
                    {msg.playerName?.[0]?.toUpperCase()}
                  </div>
                )}

                <div style={{ maxWidth: '75%' }}>
                  {!isMe && (
                    <div style={{
                      fontSize: '0.7rem',
                      color: 'var(--clr-text-dim)',
                      marginBottom: 3,
                      paddingLeft: 4,
                    }}>
                      {msg.playerName}
                    </div>
                  )}
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: isMe ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
                    background: isMe
                      ? 'linear-gradient(135deg, #7c3aed, #a855f7)'
                      : 'rgba(255,255,255,0.07)',
                    color: 'var(--clr-text)',
                    fontSize: '0.875rem',
                    lineHeight: 1.5,
                    wordBreak: 'break-word',
                    boxShadow: isMe ? '0 2px 10px rgba(168,85,247,0.2)' : 'none',
                  }}>
                    {msg.text}
                  </div>
                  <div style={{
                    fontSize: '0.65rem',
                    color: 'var(--clr-text-dim)',
                    marginTop: 3,
                    textAlign: isMe ? 'right' : 'left',
                    paddingLeft: isMe ? 0 : 4,
                    paddingRight: isMe ? 4 : 0,
                  }}>
                    {new Date(msg.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSend}
        style={{
          padding: '10px 12px',
          borderTop: '1px solid var(--clr-border)',
          display: 'flex',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="input"
          placeholder={
            !canChat ? 'Không có quyền chat kênh này' :
            isPublicDisabled ? 'Ban đêm không được chat công khai' :
            `Nhắn tin vào ${CHANNEL_META[currentChannel]?.label}...`
          }
          disabled={!canChat || isPublicDisabled}
          maxLength={500}
          style={{ flex: 1, fontSize: '0.875rem', padding: '8px 12px' }}
        />
        <button
          type="submit"
          className="btn btn-primary btn-icon"
          disabled={!input.trim() || !canChat || isPublicDisabled}
          style={{ width: 40, height: 40, borderRadius: 10 }}
        >
          ➤
        </button>
      </form>
    </div>
  );
}
