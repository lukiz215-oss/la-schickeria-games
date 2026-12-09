import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, ref, onValue } from 'firebase/database';
import { firebaseConfig } from './firebase-config';

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);

// Lokaler Test: `VITE_EMULATOR=1 npm run dev` nutzt die Firebase-Emulatoren statt der echten Datenbank.
if (import.meta.env.VITE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
}

/** Meldet das Gerät anonym an und liefert seine feste ID (bleibt im Browser gespeichert). */
export async function ensureUid(): Promise<string> {
  // Erst warten, bis eine gespeicherte Anmeldung wiederhergestellt ist, sonst bekäme das Gerät nach jedem Neuladen eine neue ID.
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const cred = await signInAnonymously(auth);
  return cred.user.uid;
}

/** Differenz zwischen Gerätezeit und Server-Zeit, damit alle Countdowns gleichzeitig enden. */
let serverOffset = 0;
onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
  serverOffset = snap.val() ?? 0;
});
export const serverNow = () => Date.now() + serverOffset;
