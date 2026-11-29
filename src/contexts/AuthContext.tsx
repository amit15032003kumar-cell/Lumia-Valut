import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  clearVerifiedProfiles,
  ensureUserProfile,
  saveUserPrivatePin,
  saveUserThemePreference,
} from '../lib/vaultService';
import { clearUserSessionCaches } from '../lib/localCache';
import {
  clearGuestPinCredential,
  createPinCredential,
  loadGuestPinCredential,
  saveGuestPinCredential,
  verifyPinCredential,
} from '../lib/pinSecurity';
import { useTheme } from './ThemeContext';
import type { PinCredential, ThemeMode } from '../types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  hasPinSet: boolean;
  pinLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  switchGmailAccount: () => Promise<void>;
  signOutVault: () => Promise<void>;
  syncThemeToProfile: (next: ThemeMode) => Promise<void>;
  savePrivatePin: (pin: string) => Promise<void>;
  verifyPrivatePin: (pin: string) => Promise<boolean>;
  resetPinViaGmail: () => Promise<boolean>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { theme, setTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudPinCredential, setCloudPinCredential] = useState<PinCredential | null>(null);
  const [guestPinCredential, setGuestPinCredential] = useState<PinCredential | null>(() =>
    loadGuestPinCredential()
  );
  const [pinLoading, setPinLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser) {
        try {
          const profile = await ensureUserProfile(nextUser, theme);
          setTheme(profile.theme);
          setCloudPinCredential(profile.pinCredential);
          setUser(nextUser);
          setAuthError(null);
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
          setUser(nextUser);
          setAuthError(
            err instanceof Error
              ? 'Signed in with Gmail, but could not sync profile preferences.'
              : 'Profile sync failed.'
          );
        }
      } else {
        setUser(null);
        setCloudPinCredential(null);
      }
      setAuthReady(true);
    });

    return unsubscribe;
    // Intentionally run once on mount; theme inside callback is initial bootstrap only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setAuthError('Could not complete Gmail sign-in. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const switchGmailAccount = useCallback(async () => {
    await signInWithGoogle();
  }, [signInWithGoogle]);

  const signOutVault = useCallback(async () => {
    setAuthError(null);
    clearVerifiedProfiles();
    await clearUserSessionCaches();
    await signOut(auth);
  }, []);

  const syncThemeToProfile = useCallback(
    async (next: ThemeMode) => {
      setTheme(next);
      if (user) {
        try {
          await saveUserThemePreference(user.uid, next);
        } catch {
          // Theme is already persisted locally
        }
      }
    },
    [setTheme, user]
  );

  const activePinCredential = user ? cloudPinCredential : guestPinCredential;

  const savePrivatePin = useCallback(
    async (pin: string) => {
      setPinLoading(true);
      try {
        const credential = await createPinCredential(pin);
        if (user) {
          await saveUserPrivatePin(user.uid, credential);
          setCloudPinCredential(credential);
        } else {
          saveGuestPinCredential(credential);
          setGuestPinCredential(credential);
        }
      } finally {
        setPinLoading(false);
      }
    },
    [user]
  );

  const verifyPrivatePin = useCallback(
    async (pin: string): Promise<boolean> => {
      return verifyPinCredential(pin, activePinCredential);
    },
    [activePinCredential]
  );

  const resetPinViaGmail = useCallback(async (): Promise<boolean> => {
    setPinLoading(true);
    setAuthError(null);
    try {
      if (user) {
        await reauthenticateWithPopup(user, googleProvider);
        await saveUserPrivatePin(user.uid, null);
        setCloudPinCredential(null);
        return true;
      } else {
        await signInWithPopup(auth, googleProvider);
        clearGuestPinCredential();
        setGuestPinCredential(null);
        return true;
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked. Please allow popups to verify your Gmail account.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError('Could not verify your Gmail account to reset the PIN.');
      }
      return false;
    } finally {
      setPinLoading(false);
    }
  }, [user]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        hasPinSet: Boolean(activePinCredential),
        pinLoading,
        signInWithGoogle,
        switchGmailAccount,
        signOutVault,
        syncThemeToProfile,
        savePrivatePin,
        verifyPrivatePin,
        resetPinViaGmail,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
