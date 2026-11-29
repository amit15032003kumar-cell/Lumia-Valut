import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  MUSIC_TRACKS,
  soundEngine,
  type MusicTrackId,
  type MusicTrackInfo,
} from '../lib/soundEngine';

const MUSIC_STORAGE_KEY = 'lumina-vault-music-enabled';
const SFX_STORAGE_KEY = 'lumina-vault-sfx-enabled';
const TRACK_STORAGE_KEY = 'lumina-vault-music-track';

interface SoundContextValue {
  musicEnabled: boolean;
  musicPlaying: boolean;
  sfxEnabled: boolean;
  tracks: MusicTrackInfo[];
  currentTrackId: MusicTrackId;
  currentTrack: MusicTrackInfo;
  toggleMusic: () => Promise<void>;
  selectTrack: (trackId: MusicTrackId) => Promise<void>;
  nextTrack: () => Promise<void>;
  toggleSfx: () => void;
  playClick: () => void;
  playHoverTick: () => void;
  playTabSwitch: () => void;
  playThemeToggle: (toLight: boolean) => void;
  playLogoChime: () => void;
  playUploadOpen: () => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

function readStoredBoolean(key: string, defaultValue: boolean): boolean {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return defaultValue;
}

function readStoredTrack(): MusicTrackId {
  if (typeof window === 'undefined') return 'kyoto-peace';
  try {
    const val = localStorage.getItem(TRACK_STORAGE_KEY);
    if (val && MUSIC_TRACKS.some((t) => t.id === val)) {
      return val as MusicTrackId;
    }
  } catch {
    // ignore
  }
  return 'kyoto-peace';
}

export function SoundProvider({ children }: { children: React.ReactNode }) {
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() =>
    readStoredBoolean(MUSIC_STORAGE_KEY, true)
  );
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() =>
    readStoredBoolean(SFX_STORAGE_KEY, true)
  );
  const [currentTrackId, setCurrentTrackId] = useState<MusicTrackId>(() => readStoredTrack());
  const [musicPlaying, setMusicPlaying] = useState(false);

  const currentTrack = useMemo(
    () => MUSIC_TRACKS.find((t) => t.id === currentTrackId) ?? MUSIC_TRACKS[0],
    [currentTrackId]
  );

  // Sync SFX mute setting to engine
  useEffect(() => {
    soundEngine.setSfxEnabled(sfxEnabled);
    try {
      localStorage.setItem(SFX_STORAGE_KEY, String(sfxEnabled));
    } catch {
      // ignore
    }
  }, [sfxEnabled]);

  // Sync selected music track to engine
  useEffect(() => {
    soundEngine.setTrack(currentTrackId);
    try {
      localStorage.setItem(TRACK_STORAGE_KEY, currentTrackId);
    } catch {
      // ignore
    }
  }, [currentTrackId]);

  // Attempt background music playback on app open; if browser autoplay policy defers,
  // start smoothly on the very first user gesture anywhere in the app.
  useEffect(() => {
    try {
      localStorage.setItem(MUSIC_STORAGE_KEY, String(musicEnabled));
    } catch {
      // ignore
    }

    if (!musicEnabled) {
      soundEngine.stopMusic();
      setMusicPlaying(false);
      return;
    }

    let cancelled = false;

    const tryStart = async (): Promise<boolean> => {
      const started = await soundEngine.startMusic(currentTrackId);
      if (!cancelled && started) {
        setMusicPlaying(true);
      }
      return started;
    };

    const onFirstGesture = () => {
      void tryStart().then((started) => {
        if (started) {
          window.removeEventListener('pointerdown', onFirstGesture, true);
          window.removeEventListener('keydown', onFirstGesture, true);
        }
      });
    };

    void tryStart().then((started) => {
      if (!started && !cancelled) {
        window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
        window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
      }
    });

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };
  }, [musicEnabled, currentTrackId]);

  // Global tactile click sound effects across all interactive UI controls
  useEffect(() => {
    if (!sfxEnabled) return;

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button, a, select, summary, [role="button"], input[type="checkbox"], input[type="range"]'
      ) as HTMLElement | null;
      if (!interactive) return;
      if (interactive.hasAttribute('disabled')) return;
      if (interactive.dataset.sound === 'custom' || interactive.dataset.sound === 'none') return;
      soundEngine.playClick();
    };

    document.addEventListener('click', handleGlobalClick, { capture: true });
    return () => document.removeEventListener('click', handleGlobalClick, { capture: true });
  }, [sfxEnabled]);

  const toggleMusic = useCallback(async () => {
    soundEngine.playClick();
    if (musicEnabled && musicPlaying) {
      setMusicEnabled(false);
      soundEngine.stopMusic();
      setMusicPlaying(false);
    } else {
      setMusicEnabled(true);
      const started = await soundEngine.startMusic(currentTrackId);
      setMusicPlaying(started);
    }
  }, [currentTrackId, musicEnabled, musicPlaying]);

  const selectTrack = useCallback(async (trackId: MusicTrackId) => {
    soundEngine.playTabSwitch();
    setCurrentTrackId(trackId);
    setMusicEnabled(true);
    const started = await soundEngine.startMusic(trackId);
    setMusicPlaying(started);
  }, []);

  const nextTrack = useCallback(async () => {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === currentTrackId);
    const next = MUSIC_TRACKS[(idx + 1) % MUSIC_TRACKS.length];
    await selectTrack(next.id);
  }, [currentTrackId, selectTrack]);

  const toggleSfx = useCallback(() => {
    setSfxEnabled((prev) => {
      const next = !prev;
      soundEngine.setSfxEnabled(next);
      if (next) {
        soundEngine.playClick();
      }
      return next;
    });
  }, []);

  const playClick = useCallback(() => soundEngine.playClick(), []);
  const playHoverTick = useCallback(() => soundEngine.playHoverTick(), []);
  const playTabSwitch = useCallback(() => soundEngine.playTabSwitch(), []);
  const playThemeToggle = useCallback((toLight: boolean) => soundEngine.playThemeToggle(toLight), []);
  const playLogoChime = useCallback(() => soundEngine.playLogoChime(), []);
  const playUploadOpen = useCallback(() => soundEngine.playUploadOpen(), []);

  return (
    <SoundContext.Provider
      value={{
        musicEnabled,
        musicPlaying,
        sfxEnabled,
        tracks: MUSIC_TRACKS,
        currentTrackId,
        currentTrack,
        toggleMusic,
        selectTrack,
        nextTrack,
        toggleSfx,
        playClick,
        playHoverTick,
        playTabSwitch,
        playThemeToggle,
        playLogoChime,
        playUploadOpen,
      }}
    >
      {children}
    </SoundContext.Provider>
  );
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    throw new Error('useSound must be used inside SoundProvider');
  }
  return ctx;
}
