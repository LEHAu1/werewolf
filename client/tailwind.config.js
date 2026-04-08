/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Cinzel', 'serif'],
        body: ['Inter', 'sans-serif'],
      },
      colors: {
        wolf: '#ef4444',
        seer: '#06b6d4',
        witch: '#a855f7',
        guard: '#10b981',
        cupid: '#ec4899',
        hunter: '#f59e0b',
        villager: '#94a3b8',
        chief: '#fcd34d',
        angel: '#e0f2fe',
        scientist: '#a3e635',
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease both',
        'slide-up': 'slideUp 0.4s ease both',
        'pulse-glow': 'pulseGlow 2s ease infinite',
        'card-flip': 'cardFlip 0.6s ease both',
        'night-fall': 'nightFall 1.5s ease both',
        'day-break': 'dayBreak 1.5s ease both',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        pulseGlow: { '0%,100%': { boxShadow: '0 0 8px rgba(168,85,247,0.3)' }, '50%': { boxShadow: '0 0 24px rgba(168,85,247,0.7)' } },
        cardFlip: { '0%': { transform: 'rotateY(90deg)', opacity: 0 }, '100%': { transform: 'rotateY(0deg)', opacity: 1 } },
        nightFall: { from: { background: 'rgba(0,0,0,0)' }, to: { background: 'rgba(5,10,30,0.97)' } },
        dayBreak: { from: { background: 'rgba(5,10,30,0.97)' }, to: { background: 'rgba(0,0,0,0)' } },
      },
    },
  },
  plugins: [],
};
