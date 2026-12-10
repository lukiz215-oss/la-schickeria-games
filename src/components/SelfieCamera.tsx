import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { fileToAvatar, videoToAvatar } from '../lib/avatar';

/** Vollbild-Kamera mit Frontkamera und rundem Sucher. Fällt auf die Foto-Auswahl zurück, wenn die Kamera nicht geht. */
export function SelfieCamera({ onShot, onClose }: { onShot: (dataUrl: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('nicht unterstützt');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play().catch(() => undefined);
        setReady(true);
      } catch (e: any) {
        setErr(e?.name === 'NotAllowedError' ? 'Kamera-Zugriff wurde nicht erlaubt. Du kannst ihn in den Browser-Einstellungen freigeben oder ein Foto auswählen.' : 'Die Kamera lässt sich hier nicht öffnen. Wähl stattdessen ein Foto aus.');
      }
    })();
    return () => { stopped = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  useEffect(() => {
    if (count == null) return;
    if (count === 0) {
      const v = video.current;
      if (v && v.videoWidth) onShot(videoToAvatar(v));
      setCount(null);
      return;
    }
    const t = setTimeout(() => setCount(count - 1), 700);
    return () => clearTimeout(t);
  }, [count]);

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { onShot(await fileToAvatar(f)); } catch { setErr('Das Foto konnte nicht gelesen werden.'); }
  };

  return createPortal(
    <div class="cam">
      <div class="cam-view">
        <video ref={video} playsInline muted autoPlay />
        {count != null && count > 0 && <div class="cam-count">{count}</div>}
        {!ready && !err && <p class="cam-hint">Kamera startet …</p>}
        {err && <p class="cam-hint">{err}</p>}
      </div>
      <div class="cam-bar">
        <button class="btn grey small" onClick={onClose}>Abbrechen</button>
        <button class="cam-shutter" disabled={!ready || count != null} onClick={() => setCount(3)} aria-label="Foto aufnehmen" />
        <label class="btn grey small">
          Galerie
          <input type="file" accept="image/*" hidden onChange={onFile} />
        </label>
      </div>
    </div>,
    document.body,
  );
}
