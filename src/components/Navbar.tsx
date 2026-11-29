import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Lock,
  Moon,
  Music,
  Pause,
  Play,
  SkipForward,
  Sun,
  Unlock,
  Upload,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useSound } from '../contexts/SoundContext';
import { useTheme } from '../contexts/ThemeContext';
import { useVault } from '../contexts/VaultContext';
import { LuminaLogo } from './LuminaLogo';
import type { ActiveView } from '../types';

interface NavbarProps {
  onOpenUpload: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'genie', label: 'Genie Scroll' },
  { id: 'carousel', label: '3D Carousel' },
  { id: 'coverflow', label: 'Coverflow' },
  { id: 'albums', label: 'Albums' },
  { id: 'private', label: 'Private' },
];

export function Navbar({ onOpenUpload }: NavbarProps) {
  const { activeView, setActiveView, privateUnlocked } = useVault();
  const { theme } = useTheme();
  const { syncThemeToProfile } = useAuth();
  const {
    musicEnabled,
    musicPlaying,
    tracks,
    currentTrackId,
    currentTrack,
    toggleMusic,
    selectTrack,
    nextTrack,
    playTabSwitch,
    playThemeToggle,
    playUploadOpen,
  } = useSound();

  const [musicMenuOpen, setMusicMenuOpen] = useState(false);
  const musicMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!musicMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (musicMenuRef.current && !musicMenuRef.current.contains(e.target as Node)) {
        setMusicMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMusicMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [musicMenuOpen]);

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    playThemeToggle(next === 'light');
    void syncThemeToProfile(next);
  };

  const handleSelectView = (id: ActiveView) => {
    if (id !== activeView) {
      playTabSwitch();
    }
    setActiveView(id);
  };

  const handleOpenUpload = () => {
    playUploadOpen();
    onOpenUpload();
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-black/95 border-b border-black/10 dark:border-white/15">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Animated Brand Logo with Sound */}
        <LuminaLogo onClick={() => setActiveView('home')} />

        {/* Zone 2: Navigation links */}
        <nav
          aria-label="Gallery views"
          className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeView === item.id || (item.id === 'albums' && activeView === 'gallery');
            const isPrivate = item.id === 'private';
            return (
              <button
                key={item.id}
                type="button"
                data-sound="custom"
                onClick={() => handleSelectView(item.id)}
                className={`relative py-1 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white rounded-sm ${
                  isActive
                    ? 'text-black dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {isPrivate &&
                  (privateUnlocked ? (
                    <Unlock className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  ))}
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-1 h-0.5 rounded-full bg-black dark:bg-white"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Background Music Selector, Solid Black/White Switch (left of Upload), & Upload Photos */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Peaceful Background Music Selector */}
          <div ref={musicMenuRef} className="relative">
            <button
              type="button"
              data-sound="custom"
              onClick={() => setMusicMenuOpen((v) => !v)}
              aria-expanded={musicMenuOpen}
              aria-haspopup="menu"
              aria-label={`Background music: ${currentTrack.name}`}
              title={`Music: ${currentTrack.name}`}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 h-9 sm:h-10 rounded-xl bg-white dark:bg-black border border-black/15 dark:border-white/20 text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-[0.97] transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
            >
              {musicEnabled && musicPlaying ? (
                <span className="flex items-end gap-[2.5px] h-3.5" aria-hidden="true">
                  {[0.55, 1, 0.72, 0.9].map((peak, idx) => (
                    <motion.span
                      key={idx}
                      className="w-[2.5px] rounded-full bg-black dark:bg-white"
                      animate={{
                        height: [
                          '4px',
                          `${Math.round(peak * 14)}px`,
                          '5px',
                          `${Math.round(peak * 11)}px`,
                          '4px',
                        ],
                      }}
                      transition={{
                        repeat: Infinity,
                        duration: 1.05 + idx * 0.18,
                        ease: 'easeInOut',
                      }}
                    />
                  ))}
                </span>
              ) : (
                <VolumeX className="w-4 h-4 text-neutral-500 dark:text-neutral-400 shrink-0" />
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-neutral-500 transition-transform duration-150 shrink-0 ${
                  musicMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {musicMenuOpen && (
              <div
                role="menu"
                aria-label="Background music tracks"
                className="absolute right-0 mt-2 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl glass-panel-strong p-3 shadow-2xl border border-black/15 dark:border-white/20 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/10 dark:border-white/12">
                  <div className="min-w-0 flex items-center gap-2">
                    <Music className="w-4 h-4 text-black dark:text-white shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-black dark:text-white truncate">
                        {currentTrack.name}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {musicEnabled && musicPlaying ? 'Playing softly' : 'Paused'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-sound="custom"
                      onClick={() => void toggleMusic()}
                      aria-label={musicEnabled && musicPlaying ? 'Pause music' : 'Play music'}
                      className="w-8 h-8 rounded-lg bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {musicEnabled && musicPlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 ml-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-sound="custom"
                      onClick={() => void nextTrack()}
                      aria-label="Next melody"
                      title="Next melody"
                      className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-black dark:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  {tracks.map((track) => {
                    const active = track.id === currentTrackId;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        data-sound="custom"
                        onClick={() => void selectTrack(track.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-black text-white dark:bg-white dark:text-black'
                            : 'text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{track.name}</div>
                          <div
                            className={`text-[11px] truncate ${
                              active
                                ? 'text-white/75 dark:text-black/70'
                                : 'text-neutral-500 dark:text-neutral-400'
                            }`}
                          >
                            {track.subtitle}
                          </div>
                        </div>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Solid Black / Solid White Theme Switch directly on the left of Upload Photos */}
          <button
            type="button"
            data-sound="custom"
            onClick={handleToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to solid white theme' : 'Switch to solid black theme'}
            title={theme === 'dark' ? 'Switch to solid white theme' : 'Switch to solid black theme'}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 h-9 sm:h-10 rounded-xl bg-white dark:bg-black border border-black/20 dark:border-white/25 text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-[0.97] text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-white shrink-0" />
                <span className="hidden sm:inline">White</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-black shrink-0" />
                <span className="hidden sm:inline">Black</span>
              </>
            )}
          </button>

          {/* Primary Upload Photos CTA */}
          <button
            type="button"
            data-sound="custom"
            onClick={handleOpenUpload}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 h-9 sm:h-10 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 active:scale-[0.98] text-white dark:text-black text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white focus-visible:ring-offset-2 dark:focus-visible:ring-offset-black"
          >
            <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Upload Photos</span>
          </button>
        </div>
      </div>

      {/* Compact mobile view switcher */}
      <nav
        aria-label="Mobile gallery views"
        className="md:hidden border-t border-black/8 dark:border-white/12 px-3 py-2 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar"
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            activeView === item.id || (item.id === 'albums' && activeView === 'gallery');
          const isPrivate = item.id === 'private';
          return (
            <button
              key={item.id}
              type="button"
              data-sound="custom"
              onClick={() => handleSelectView(item.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
              }`}
            >
              {isPrivate &&
                (privateUnlocked ? (
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                ))}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
