/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: '#F6F8FC',
        surface: '#FFFFFF',
        elevated: '#F8FAFC',
      },
      animation: {
        'orb-float': 'orbFloat 12s ease-in-out infinite alternate',
        'orb-float-reverse': 'orbFloatReverse 15s ease-in-out infinite alternate',
        'pop-in': 'popIn 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both',
        'slide-pop': 'slidePop 0.38s cubic-bezier(0.34, 1.56, 0.64, 1) both',
        'radar-ping': 'radarPing 1.8s cubic-bezier(0, 0, 0.2, 1) infinite',
        'scan-wave': 'scanWave 3.6s ease-in-out infinite',
        'gradient-x': 'gradientX 5s ease infinite',
        'float-gentle': 'floatGentle 3.2s ease-in-out infinite',
        'sheen': 'sheen 2.6s ease-in-out infinite',
        'eq-1': 'eqBar 0.9s ease-in-out infinite',
        'eq-2': 'eqBar 0.75s ease-in-out 0.15s infinite',
        'eq-3': 'eqBar 1.05s ease-in-out 0.3s infinite',
        'eq-4': 'eqBar 0.85s ease-in-out 0.45s infinite',
        'grid-drift': 'gridDrift 18s linear infinite',
        'beam-sweep': 'beamSweep 14s ease-in-out infinite',
      },
      keyframes: {
        orbFloat: {
          '0%': { transform: 'translate(0px, 0px) scale(1) rotate(0deg)' },
          '50%': { transform: 'translate(55px, -35px) scale(1.12) rotate(8deg)' },
          '100%': { transform: 'translate(-30px, 30px) scale(0.95) rotate(-6deg)' },
        },
        orbFloatReverse: {
          '0%': { transform: 'translate(0px, 0px) scale(1.05)' },
          '50%': { transform: 'translate(-60px, 40px) scale(0.92)' },
          '100%': { transform: 'translate(40px, -25px) scale(1.1)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'translateY(14px) scale(0.96)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        slidePop: {
          '0%': { opacity: '0', transform: 'translateX(-12px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        radarPing: {
          '0%': { transform: 'scale(1)', opacity: '0.8' },
          '80%, 100%': { transform: 'scale(2.5)', opacity: '0' },
        },
        scanWave: {
          '0%': { transform: 'translateY(-15%)', opacity: '0' },
          '20%': { opacity: '0.6' },
          '80%': { opacity: '0.6' },
          '100%': { transform: 'translateY(115%)', opacity: '0' },
        },
        gradientX: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        floatGentle: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-3px)' },
        },
        sheen: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(220%)' },
        },
        eqBar: {
          '0%, 100%': { transform: 'scaleY(0.32)' },
          '50%': { transform: 'scaleY(1)' },
        },
        gridDrift: {
          '0%': { transform: 'translate3d(0px, 0px, 0)' },
          '100%': { transform: 'translate3d(26px, 26px, 0)' },
        },
        beamSweep: {
          '0%': { transform: 'translateX(-40%) rotate(12deg)', opacity: '0.25' },
          '50%': { transform: 'translateX(190%) rotate(12deg)', opacity: '0.65' },
          '100%': { transform: 'translateX(-40%) rotate(12deg)', opacity: '0.25' },
        },
      },
    },
  },
  plugins: [],
};
