/**
 * PhaseOverlay — Full-screen animation when transitioning between Night / Day
 */
import { useEffect, useState } from 'react';
import '../styles/animations.css';

const STARS = Array.from({ length: 40 }, (_, i) => ({
  id: i,
  top: `${Math.random() * 100}%`,
  left: `${Math.random() * 100}%`,
  size: `${Math.random() * 2 + 1}px`,
  dur: `${Math.random() * 2 + 1}s`,
  delay: `${Math.random() * 2}s`,
}));

export default function PhaseOverlay({ phase, round, onHide }) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const hideTimer = setTimeout(() => {
      setExiting(true);
      setTimeout(() => onHide?.(), 500);
    }, 3500);

    return () => clearTimeout(hideTimer);
  }, [phase]);

  const isNight = phase === 'night';

  return (
    <div className={`phase-overlay ${isNight ? 'night' : 'day'} ${exiting ? 'exiting' : ''}`}>
      {/* Particles */}
      {isNight ? (
        <>
          {STARS.map((star) => (
            <div
              key={star.id}
              className="stars-particle"
              style={{
                top: star.top,
                left: star.left,
                width: star.size,
                height: star.size,
                '--dur': star.dur,
                animationDelay: star.delay,
              }}
            />
          ))}
        </>
      ) : (
        <div className="sun-glow" />
      )}

      {/* Main content */}
      <div style={{ position: 'relative', zIndex: 1, textAlign: 'center' }}>
        <div className="phase-icon">
          {isNight ? '🌕' : '☀️'}
        </div>
        <div className="phase-title">
          {isNight ? 'ĐÊM ĐẾN' : 'BÌNH MINH'}
        </div>
        <div className="phase-subtitle">
          {isNight
            ? `Đêm thứ ${round} — Làng chìm vào giấc ngủ...`
            : `Ngày ${round} — Mặt trời mọc, sự thật sẽ được phơi bày`
          }
        </div>
      </div>
    </div>
  );
}
