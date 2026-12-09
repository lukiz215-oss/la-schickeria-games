import { useEffect, useState } from 'preact/hooks';
import { onValue, ref } from 'firebase/database';
import { db, ensureUid } from './firebase';

/** Live-Wert eines Pfads in der Datenbank. `undefined` = lädt noch, `null` = existiert nicht. */
export function useDb<T>(path: string | null): T | null | undefined {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (!path) {
      setValue(undefined);
      return;
    }
    setValue(undefined);
    return onValue(
      ref(db, path),
      (snap) => setValue(snap.exists() ? (snap.val() as T) : null),
      () => setValue(null),
    );
  }, [path]);
  return value;
}

/** Feste Geräte-ID nach anonymer Anmeldung. */
export function useUid(): string | null {
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => {
    ensureUid().then(setUid);
  }, []);
  return uid;
}

/** Hält das Display wach (Big Screen, Host), solange die Seite sichtbar ist. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = await navigator.wakeLock?.request('screen');
      } catch {
        /* nicht unterstützt oder abgelehnt */
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && request();
    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release();
    };
  }, []);
}
