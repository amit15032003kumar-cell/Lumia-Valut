import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckSquare,
  Delete,
  Grid,
  KeyRound,
  Lock,
  Mail,
  Orbit,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isValidPinFormat } from '../lib/pinSecurity';
import { FloatingPhotoCard } from './FloatingPhotoCard';
import { CylindricalCarousel } from './CylindricalCarousel';
import type { AlbumRecord, PhotoRecord } from '../types';

interface PrivateVaultViewProps {
  photos: PhotoRecord[];
  totalPrivateCount: number;
  albums: AlbumRecord[];
  unlocked: boolean;
  selectedIds: Set<string>;
  selectionMode: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onInspect: (photo: PhotoRecord) => void;
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (photoId: string) => void;
  onMoveToAlbum: (photoId: string, albumId: string) => void;
  onRestoreToMain: (photoId: string) => void;
  onOpenPrivateUpload: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const MAX_PIN_LENGTH = 6;
const MIN_PIN_LENGTH = 4;

export function PrivateVaultView({
  photos,
  totalPrivateCount,
  albums,
  unlocked,
  selectedIds,
  selectionMode,
  onUnlock,
  onLock,
  onToggleSelect,
  onSelectAll,
  onInspect,
  onDownload,
  onDelete,
  onMoveToAlbum,
  onRestoreToMain,
  onOpenPrivateUpload,
}: PrivateVaultViewProps) {
  const {
    user,
    signingIn,
    hasPinSet,
    pinLoading,
    signInWithGoogle,
    savePrivatePin,
    verifyPrivatePin,
    resetPinViaGmail,
  } = useAuth();

  // 'unlock' | 'setup-first' | 'setup-confirm' | 'change-current'
  const [pinFlow, setPinFlow] = useState<'unlock' | 'setup-first' | 'setup-confirm' | 'change-current'>(
    hasPinSet ? 'unlock' : 'setup-first'
  );
  const [pinInput, setPinInput] = useState('');
  const [firstPinDraft, setFirstPinDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [changingPinModal, setChangingPinModal] = useState(false);
  const [privateDisplayMode, setPrivateDisplayMode] = useState<'grid' | '3d'>('grid');

  // Keep flow synced if user signs in / switches Gmail account with or without a PIN
  useEffect(() => {
    if (!unlocked) {
      setPinFlow(hasPinSet ? 'unlock' : 'setup-first');
      setPinInput('');
      setFirstPinDraft('');
      setErrorMsg(null);
      setStatusMsg(null);
    }
  }, [hasPinSet, unlocked, user?.uid]);

  // Cooldown countdown ticker
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownLeft(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeft(remaining);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const triggerError = useCallback((msg: string) => {
    setErrorMsg(msg);
    setStatusMsg(null);
    setShakeCount((c) => c + 1);
    setPinInput('');
  }, []);

  const handleSubmitPin = useCallback(
    async (valueToCheck?: string) => {
      const candidate = valueToCheck ?? pinInput;
      if (cooldownLeft > 0) return;

      if (!isValidPinFormat(candidate)) {
        triggerError(`Enter a ${MIN_PIN_LENGTH} to ${MAX_PIN_LENGTH} digit PIN.`);
        return;
      }

      if (pinFlow === 'unlock') {
        const ok = await verifyPrivatePin(candidate);
        if (ok) {
          setFailedAttempts(0);
          setErrorMsg(null);
          setPinInput('');
          onUnlock();
        } else {
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          if (nextAttempts >= 5) {
            setCooldownUntil(Date.now() + 30_000);
            setFailedAttempts(0);
            triggerError('Too many wrong attempts. Please wait 30 seconds or reset with Gmail.');
          } else {
            triggerError(`Incorrect PIN (${5 - nextAttempts} attempts left).`);
          }
        }
        return;
      }

      if (pinFlow === 'change-current') {
        const ok = await verifyPrivatePin(candidate);
        if (ok) {
          setErrorMsg(null);
          setPinInput('');
          setPinFlow('setup-first');
          setStatusMsg('Current PIN verified. Enter your new 4–6 digit PIN.');
        } else {
          triggerError('Current PIN is incorrect.');
        }
        return;
      }

      if (pinFlow === 'setup-first') {
        setFirstPinDraft(candidate);
        setPinInput('');
        setErrorMsg(null);
        setStatusMsg('Re-enter the same PIN to confirm.');
        setPinFlow('setup-confirm');
        return;
      }

      if (pinFlow === 'setup-confirm') {
        if (candidate !== firstPinDraft) {
          setFirstPinDraft('');
          setPinFlow('setup-first');
          triggerError('PINs did not match. Please enter your new PIN again.');
          return;
        }
        try {
          await savePrivatePin(candidate);
          setPinInput('');
          setFirstPinDraft('');
          setErrorMsg(null);
          setStatusMsg(null);
          setChangingPinModal(false);
          onUnlock();
        } catch (err) {
          triggerError(err instanceof Error ? err.message : 'Could not save PIN.');
        }
      }
    },
    [
      cooldownLeft,
      failedAttempts,
      firstPinDraft,
      onUnlock,
      pinFlow,
      pinInput,
      savePrivatePin,
      triggerError,
      verifyPrivatePin,
    ]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (cooldownLeft > 0 || pinLoading) return;
      setErrorMsg(null);
      setPinInput((prev) => {
        if (prev.length >= MAX_PIN_LENGTH) return prev;
        return prev + digit;
      });
    },
    [cooldownLeft, pinLoading]
  );

  const handleBackspace = useCallback(() => {
    setErrorMsg(null);
    setPinInput((prev) => prev.slice(0, -1));
  }, []);

  // Physical keyboard support when PIN pad is active
  const showPinPad = !unlocked || changingPinModal;
  useEffect(() => {
    if (!showPinPad) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void handleSubmitPin();
      } else if (e.key === 'Escape' && changingPinModal) {
        setChangingPinModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, changingPinModal, handleBackspace, handleSubmitPin, showPinPad]);

  const handleResetViaGmail = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const verified = await resetPinViaGmail();
    if (verified) {
      setPinFlow('setup-first');
      setPinInput('');
      setFirstPinDraft('');
      setFailedAttempts(0);
      setCooldownUntil(0);
      setStatusMsg('Gmail verified. Set a new 4–6 digit PIN to unlock your Private Vault.');
    }
  };

  const openChangePin = () => {
    setPinInput('');
    setFirstPinDraft('');
    setErrorMsg(null);
    setStatusMsg('Enter your current PIN to change it.');
    setPinFlow('change-current');
    setChangingPinModal(true);
  };

  const renderPinCard = (isModal = false) => {
    const title =
      pinFlow === 'unlock'
        ? 'Unlock Private Vault'
        : pinFlow === 'change-current'
        ? 'Verify Current PIN'
        : pinFlow === 'setup-confirm'
        ? 'Confirm Your Lock PIN'
        : hasPinSet && changingPinModal
        ? 'Set New Lock PIN'
        : 'Create Private Lock PIN';

    const subtitle =
      pinFlow === 'unlock'
        ? totalPrivateCount > 0
          ? `${totalPrivateCount} personal ${totalPrivateCount === 1 ? 'photo is' : 'photos are'} locked behind your PIN.`
          : 'Enter your 4–6 digit PIN to open your personal photo vault.'
        : pinFlow === 'change-current'
        ? 'Confirm your existing PIN before choosing a new one.'
        : pinFlow === 'setup-confirm'
        ? 'Enter your chosen PIN a second time to save it.'
        : 'Protect personal photographs in a hidden section accessible only with your PIN.';

    return (
      <motion.div
        key={shakeCount}
        animate={shakeCount > 0 ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.38 }}
        className={`glass-panel-strong rounded-3xl p-6 sm:p-8 w-full max-w-md mx-auto shadow-2xl space-y-6 ${
          isModal ? '' : 'mt-4'
        }`}
      >
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-black dark:bg-white text-white dark:text-black flex items-center justify-center mx-auto">
            {pinFlow === 'unlock' ? <Lock className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
          </div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-black dark:text-white">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* Connected Gmail Indicator */}
        <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-black/10 dark:border-white/12 px-4 py-3 flex items-center justify-between gap-3">
          {user ? (
            <div className="min-w-0 flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-black dark:text-white shrink-0" />
              <div className="min-w-0 text-left">
                <div className="text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-medium">
                  Synced Gmail Vault
                </div>
                <div className="text-xs font-medium text-black dark:text-white truncate">
                  {user.email}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="min-w-0 text-left">
                <div className="text-xs font-medium text-black dark:text-white">
                  Connect Gmail to sync PIN & photos
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Private uploads stay tied to your Gmail account
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                className="px-3 h-8 rounded-lg bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-medium shrink-0 cursor-pointer disabled:opacity-60"
              >
                {signingIn ? '...' : 'Connect'}
              </button>
            </>
          )}
        </div>

        {/* PIN Dot Indicators */}
        <div className="space-y-2">
          <div
            aria-label={`PIN entered: ${pinInput.length} digits`}
            className="flex items-center justify-center gap-3 py-2"
          >
            {Array.from({ length: MAX_PIN_LENGTH }).map((_, idx) => {
              const filled = idx < pinInput.length;
              const isRequiredSlot = idx < MIN_PIN_LENGTH;
              return (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                    filled
                      ? 'bg-black border-black dark:bg-white dark:border-white scale-110'
                      : isRequiredSlot
                      ? 'border-black/40 dark:border-white/45 bg-transparent'
                      : 'border-black/15 dark:border-white/18 bg-transparent'
                  }`}
                />
              );
            })}
          </div>
          <p className="text-center text-[11px] font-mono-num text-neutral-500 dark:text-neutral-400">
            {pinInput.length === 0
              ? '4 to 6 digits · tap keypad or type on keyboard'
              : `${pinInput.length} / ${MAX_PIN_LENGTH} digits`}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-600/12 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 text-center">
            {errorMsg}
          </div>
        )}

        {statusMsg && !errorMsg && (
          <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/12 dark:border-white/15 px-3.5 py-2.5 text-xs text-black dark:text-white text-center">
            {statusMsg}
          </div>
        )}

        {/* Tactile Monochrome Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5 max-w-[270px] mx-auto">
          {KEYPAD_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={cooldownLeft > 0 || pinLoading}
              onClick={() => appendDigit(digit)}
              className="h-14 rounded-2xl bg-neutral-100 hover:bg-neutral-200 active:scale-95 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-black/10 dark:border-white/15 text-xl font-display font-semibold text-black dark:text-white transition-all cursor-pointer disabled:opacity-40"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={pinInput.length === 0 || pinLoading}
            onClick={() => setPinInput('')}
            aria-label="Clear PIN"
            className="h-14 rounded-2xl bg-white hover:bg-neutral-100 dark:bg-black dark:hover:bg-neutral-900 border border-black/10 dark:border-white/15 text-xs font-medium text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer disabled:opacity-40"
          >
            Clear
          </button>

          <button
            type="button"
            disabled={cooldownLeft > 0 || pinLoading}
            onClick={() => appendDigit('0')}
            className="h-14 rounded-2xl bg-neutral-100 hover:bg-neutral-200 active:scale-95 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-black/10 dark:border-white/15 text-xl font-display font-semibold text-black dark:text-white transition-all cursor-pointer disabled:opacity-40"
          >
            0
          </button>

          <button
            type="button"
            disabled={pinInput.length === 0 || pinLoading}
            onClick={handleBackspace}
            aria-label="Backspace"
            className="h-14 rounded-2xl bg-white hover:bg-neutral-100 dark:bg-black dark:hover:bg-neutral-900 border border-black/10 dark:border-white/15 flex items-center justify-center text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Submit / Confirm CTA */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={pinInput.length < MIN_PIN_LENGTH || cooldownLeft > 0 || pinLoading}
            onClick={() => void handleSubmitPin()}
            className="w-full h-12 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40"
          >
            {cooldownLeft > 0
              ? `Try again in ${cooldownLeft}s`
              : pinLoading
              ? 'Verifying...'
              : pinFlow === 'unlock'
              ? 'Unlock Private Vault'
              : pinFlow === 'setup-first'
              ? 'Continue'
              : pinFlow === 'setup-confirm'
              ? 'Save Lock PIN & Open'
              : 'Verify Current PIN'}
          </button>

          {pinFlow === 'unlock' && (
            <button
              type="button"
              onClick={() => void handleResetViaGmail()}
              disabled={pinLoading}
              className="w-full h-10 rounded-xl bg-transparent hover:bg-black/5 dark:hover:bg-white/10 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {user
                  ? `Forgot PIN? Verify ${user.email} to reset`
                  : 'Forgot PIN? Verify with Gmail to reset'}
              </span>
            </button>
          )}

          {isModal && (
            <button
              type="button"
              onClick={() => setChangingPinModal(false)}
              className="w-full h-10 rounded-xl text-xs font-medium text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </motion.div>
    );
  };

  if (!unlocked) {
    return (
      <section
        aria-label="Private Vault Lock Screen"
        className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20"
      >
        {renderPinCard(false)}
      </section>
    );
  }

  return (
    <section
      aria-label="Unlocked Personal Private Vault"
      className="relative max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28"
    >
      {/* Unlocked Private Header Bar */}
      <div className="max-w-[1440px] mx-auto glass-panel rounded-2xl p-4 sm:px-6 sm:py-5 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-8 h-8 rounded-xl bg-black dark:bg-white text-white dark:text-black flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-black dark:text-white">
              Personal Private Vault
            </h1>
            <span className="text-xs font-mono-num text-neutral-500 dark:text-neutral-400">
              {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
            {user
              ? `PIN-protected personal photos private to ${user.email}. Auto-locks when switching tabs or after 3 minutes idle.`
              : 'PIN-protected local preview. Connect your Gmail account so personal photos stay saved privately.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {photos.length > 0 && (
            <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/10 dark:border-white/15">
              <button
                type="button"
                onClick={() => setPrivateDisplayMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  privateDisplayMode === 'grid'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5 shrink-0" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setPrivateDisplayMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  privateDisplayMode === '3d'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                <Orbit className="w-3.5 h-3.5 shrink-0" />
                <span>3D Cylinder</span>
              </button>
            </div>
          )}

          {photos.length > 0 && (
            <button
              type="button"
              onClick={onSelectAll}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white whitespace-nowrap transition-colors cursor-pointer"
            >
              <CheckSquare className="w-4 h-4 shrink-0" />
              <span>Select All</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPrivateUpload}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Add Personal Photos</span>
          </button>

          <button
            type="button"
            onClick={openChangePin}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white whitespace-nowrap transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>Change PIN</span>
          </button>

          <button
            type="button"
            onClick={onLock}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/20 dark:border-white/25 text-xs sm:text-sm font-medium text-black dark:text-white whitespace-nowrap transition-colors cursor-pointer"
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>Lock Now</span>
          </button>
        </div>
      </div>

      {/* Empty State or Unlocked Content */}
      {photos.length === 0 ? (
        <div className="max-w-xl mx-auto glass-panel rounded-3xl p-10 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-black/8 dark:bg-white/12 text-black dark:text-white flex items-center justify-center mx-auto">
            <Unlock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-display font-semibold text-black dark:text-white">
            Your Private Vault is empty
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Drag and drop personal photos right onto this screen, upload them below, or lock any existing photo from your main gallery into this PIN-protected space.
          </p>
          <button
            type="button"
            onClick={onOpenPrivateUpload}
            className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Personal Photos</span>
          </button>
        </div>
      ) : privateDisplayMode === '3d' ? (
        <CylindricalCarousel
          photos={photos}
          albums={albums}
          selectedIds={selectedIds}
          selectionMode={selectionMode}
          onToggleSelect={onToggleSelect}
          onInspect={onInspect}
          onDownload={onDownload}
          onDelete={onDelete}
          onTogglePrivate={(photoId) => onRestoreToMain(photoId)}
          isPrivateVault
          onOpenUpload={onOpenPrivateUpload}
          heading="Private 3D Cylindrical Stage"
          subtitle="Orbit your PIN-protected personal photos in 3D space."
        />
      ) : (
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-start">
          {photos.map((photo, index) => (
            <FloatingPhotoCard
              key={photo.id}
              photo={photo}
              index={index}
              albums={albums}
              selected={selectedIds.has(photo.id)}
              selectionMode={selectionMode}
              onToggleSelect={onToggleSelect}
              onInspect={onInspect}
              onDownload={onDownload}
              onDelete={onDelete}
              onMoveToAlbum={onMoveToAlbum}
              onTogglePrivate={(id) => onRestoreToMain(id)}
              isPrivateCard
            />
          ))}
        </div>
      )}

      {/* Change PIN Modal */}
      {changingPinModal && (
        <div
          onClick={() => setChangingPinModal(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md">
            {renderPinCard(true)}
          </div>
        </div>
      )}
    </section>
  );
}
