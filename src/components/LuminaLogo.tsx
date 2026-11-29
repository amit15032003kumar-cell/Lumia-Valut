import { useState } from 'react';
import { motion } from 'motion/react';
import { useSound } from '../contexts/SoundContext';

interface LuminaLogoProps {
  onClick: () => void;
}

export function LuminaLogo({ onClick }: LuminaLogoProps) {
  const { playLogoChime, playHoverTick, musicPlaying } = useSound();
  const [burstKey, setBurstKey] = useState(0);
  const [hovered, setHovered] = useState(false);

  const handleClick = () => {
    setBurstKey((k) => k + 1);
    playLogoChime();
    onClick();
  };

  return (
    <button
      type="button"
      data-sound="custom"
      onClick={handleClick}
      onMouseEnter={() => {
        setHovered(true);
        playHoverTick();
      }}
      onMouseLeave={() => setHovered(false)}
      aria-label="Lumina Vault Home"
      className="group relative inline-flex items-center gap-2.5 py-1 pr-1.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
    >
      {/* Animated Geometric Aperture Prism Emblem */}
      <span className="relative w-9 h-9 flex items-center justify-center shrink-0">
        {/* Click acoustic ripple wave */}
        {burstKey > 0 && (
          <motion.span
            key={burstKey}
            initial={{ scale: 0.75, opacity: 0.75 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-black dark:border-white pointer-events-none"
          />
        )}

        {/* Outer slow-orbiting optical ring */}
        <motion.svg
          viewBox="0 0 40 40"
          className="w-9 h-9 text-black dark:text-white overflow-visible"
          aria-hidden="true"
          animate={{
            scale: hovered ? 1.08 : 1,
          }}
          transition={{ type: 'spring', stiffness: 360, damping: 22 }}
        >
          {/* Dashed orbital ring */}
          <motion.circle
            cx="20"
            cy="20"
            r="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="16 8 4 8"
            strokeLinecap="round"
            opacity={0.78}
            animate={{ rotate: hovered ? 360 : 360 }}
            transition={{
              repeat: Infinity,
              ease: 'linear',
              duration: hovered ? 3.5 : musicPlaying ? 9 : 16,
            }}
            style={{ originX: '20px', originY: '20px' }}
          />

          {/* Inner counter-rotating prism aperture blades */}
          <motion.g
            key={`blades-${burstKey}`}
            initial={burstKey > 0 ? { rotate: -90, scale: 0.78 } : false}
            animate={{
              rotate: hovered ? 180 : 0,
              scale: hovered ? 1.06 : 1,
            }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }}
            style={{ originX: '20px', originY: '20px' }}
          >
            <polygon
              points="20,6 31,20 20,34 9,20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
              opacity={0.95}
            />
            <polygon
              points="20,10 28,20 20,30 12,20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinejoin="round"
              transform="rotate(45 20 20)"
              opacity={0.6}
            />
          </motion.g>

          {/* Center pulsing lens iris core */}
          <motion.circle
            cx="20"
            cy="20"
            r="3.2"
            fill="currentColor"
            animate={
              musicPlaying
                ? { scale: [1, 1.32, 0.95, 1.22, 1] }
                : { scale: hovered ? 1.25 : 1 }
            }
            transition={
              musicPlaying
                ? { repeat: Infinity, duration: 2.6, ease: 'easeInOut' }
                : { type: 'spring', stiffness: 320, damping: 20 }
            }
            style={{ originX: '20px', originY: '20px' }}
          />
        </motion.svg>
      </span>

      {/* Animated Wordmark */}
      <motion.span
        animate={{ x: hovered ? 1.5 : 0 }}
        transition={{ type: 'spring', stiffness: 340, damping: 24 }}
        className="font-display text-lg sm:text-xl font-semibold tracking-tight text-black dark:text-white whitespace-nowrap shrink-0"
      >
        Lumina Vault
      </motion.span>
    </button>
  );
}
