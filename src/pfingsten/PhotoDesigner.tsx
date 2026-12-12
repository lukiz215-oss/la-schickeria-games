/**
 * Karteneditor: Aussehen eines Gebäudes aus Fotos entwerfen.
 * Fassadenfoto rein, Zuschnitt anpassen, zwischen Pixel-Foto und gezeichneter Variante wählen, Farben nachjustieren.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { buildingPreview } from './art';
import type { Building, BuildingLook } from './map';
import { analyzeFacade, autoCrop, type Crop, defaultLook, dominantColor, facadeHeight, loadImage, pixelFacade } from './photo';

interface Props {
  b: Building;
  /** Dachfarbe aus dem Vorlagenbild unter dem Gebäude, falls eins eingelegt ist */
  bgRoof: () => string | null;
  onLook: (look: BuildingLook | undefined) => void;
}

export function PhotoDesigner({ b, bgRoof, onLook }: Props) {
  const [photo, setPhoto] = useState<{ img: HTMLImageElement; crop: Crop } | null>(null);
  const [roofImg, setRoofImg] = useState<HTMLImageElement | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const first = useRef(true);
  const look = b.look;

  // Anderes Gebäude gewählt: Fotos vergessen
  useEffect(() => {
    setPhoto(null);
    setRoofImg(null);
    setPalette([]);
  }, [b.id]);

  const roofColor = () => (roofImg ? dominantColor(roofImg) : null) ?? bgRoof();

  // Foto oder Zuschnitt geändert: neu auswerten (kurz verzögert, damit Schieberegler flüssig bleiben)
  useEffect(() => {
    if (!photo) return;
    if (first.current) first.current = false;
    const t = setTimeout(() => {
      const a = analyzeFacade(photo.img, photo.crop, b, roofColor());
      setPalette(a.palette);
      // Schon gewählter Modus und Dachart bleiben erhalten
      onLook({ ...a.look, mode: look?.mode ?? 'foto', roofKind: look?.roofKind ?? a.look.roofKind, sign: look?.sign ?? a.look.sign });
      setBusy('');
    }, 120);
    return () => clearTimeout(t);
  }, [photo, roofImg]);

  const onFacade = async (f: File) => {
    setBusy('Foto wird ausgewertet …');
    try {
      const img = await loadImage(f);
      setPhoto({ img, crop: autoCrop(img) });
    } catch {
      setBusy('Das Foto ließ sich nicht öffnen.');
    }
  };
  const onRoof = async (f: File) => {
    try {
      const img = await loadImage(f);
      setRoofImg(img);
      if (!photo && look) onLook({ ...look, roof: dominantColor(img) ?? look.roof });
    } catch {
      /* ignorieren */
    }
  };

  const set = (patch: Partial<BuildingLook>) => look && onLook({ ...look, ...patch });

  // Gebäudegröße geändert: Pixel-Fassade passend neu rechnen
  useEffect(() => {
    if (!look) return;
    const want = facadeHeight(b, photo ? photo.img.width / photo.img.height : 1.6);
    if (photo && look.px && (look.px.w !== b.w * 16 || look.fh > b.h * 16)) {
      const fh = Math.min(look.fh, want);
      onLook({ ...look, fh, px: pixelFacade(photo.img, photo.crop, b.w, fh) });
    } else if (look.fh > b.h * 16) onLook({ ...look, fh: want });
  }, [b.w, b.h]);

  const previews = useMemo(() => {
    if (!look) return null;
    const mk = (mode: BuildingLook['mode']) => buildingPreview({ ...b, look: { ...look, mode } }).toDataURL();
    return { foto: look.px ? mk('foto') : null, stil: mk('stil') };
  }, [look, b.w, b.h, b.door?.x, b.door?.y, b.name]);

  const cropBox = photo && (
    <div class="ed-photo">
      <img src={photo.img.src} alt="Fassadenfoto" />
      <div
        class="ed-crop"
        style={{
          top: photo.crop.top * 100 + '%',
          bottom: photo.crop.bottom * 100 + '%',
          left: photo.crop.left * 100 + '%',
          right: photo.crop.right * 100 + '%',
        }}
      />
    </div>
  );
  const cropSlider = (k: keyof Crop, label: string) =>
    photo && (
      <label class="ed-slider">
        <span>{label}</span>
        <input
          type="range"
          min={0}
          max={0.6}
          step={0.01}
          value={photo.crop[k]}
          onInput={(e) => setPhoto({ ...photo, crop: { ...photo.crop, [k]: parseFloat((e.target as HTMLInputElement).value) } })}
        />
      </label>
    );

  return (
    <div class="ed-designer">
      <span class="label">📷 Aussehen aus Fotos</span>
      <label>
        Fassadenfoto (von vorn, möglichst gerade)
        <input type="file" accept="image/*" onChange={(e) => (e.target as HTMLInputElement).files?.[0] && onFacade((e.target as HTMLInputElement).files![0])} />
      </label>
      <label>
        Dachfoto (optional, sonst Dachfarbe aus dem Vorlagenbild)
        <input type="file" accept="image/*" onChange={(e) => (e.target as HTMLInputElement).files?.[0] && onRoof((e.target as HTMLInputElement).files![0])} />
      </label>
      {busy && <p class="ed-hint">{busy}</p>}
      {photo && (
        <>
          {cropBox}
          <p class="ed-hint">Der goldene Rahmen ist der Teil, der zur Fassade wird. Himmel und Boden am besten wegschneiden.</p>
          {cropSlider('top', 'Oben weg')}
          {cropSlider('bottom', 'Unten weg')}
          {cropSlider('left', 'Links weg')}
          {cropSlider('right', 'Rechts weg')}
          {palette.length > 0 && (
            <div class="ed-swatches" title="Erkannte Farben">
              {palette.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </div>
          )}
        </>
      )}

      {!look && (
        <button class="btn grey small" onClick={() => onLook({ ...defaultLook(b), roof: bgRoof() ?? defaultLook(b).roof })}>
          Ohne Foto selbst gestalten
        </button>
      )}

      {look && previews && (
        <>
          <span class="label">Entwurf wählen</span>
          <div class="ed-drafts">
            {previews.foto && (
              <button class={look.mode === 'foto' ? 'on' : ''} onClick={() => set({ mode: 'foto' })}>
                <img src={previews.foto} alt="" />
                <span>Pixel-Foto</span>
              </button>
            )}
            <button class={look.mode === 'stil' ? 'on' : ''} onClick={() => set({ mode: 'stil' })}>
              <img src={previews.stil} alt="" />
              <span>Gezeichnet</span>
            </button>
          </div>

          <span class="label">Nachjustieren</span>
          <div class="ed-colors">
            <Color label="Dach" value={look.roof} onChange={(v) => set({ roof: v })} />
            {look.mode === 'stil' && (
              <>
                <Color label="Wand" value={look.wall} onChange={(v) => set({ wall: v })} />
                <Color label="Rahmen" value={look.trim} onChange={(v) => set({ trim: v })} />
                <Color label="Fenster" value={look.win} onChange={(v) => set({ win: v })} />
              </>
            )}
            <Color label="Tür" value={look.door} onChange={(v) => set({ door: v })} />
          </div>
          <label>
            Dach
            <select value={look.roofKind} onChange={(e) => set({ roofKind: (e.target as HTMLSelectElement).value as BuildingLook['roofKind'] })}>
              <option value="ziegel">Ziegel</option>
              <option value="schiefer">Schiefer</option>
              <option value="flach">Flachdach</option>
            </select>
          </label>
          {look.mode === 'stil' && (
            <label class="ed-slider">
              <span>Fensterachsen: {look.cols}</span>
              <input type="range" min={1} max={Math.max(1, Math.floor((b.w * 16) / 12))} step={1} value={look.cols} onInput={(e) => set({ cols: parseInt((e.target as HTMLInputElement).value) })} />
            </label>
          )}
          <label class="ed-slider">
            <span>Fassadenhöhe</span>
            <input
              type="range"
              min={16}
              max={Math.max(16, Math.min(64, b.h * 16 - (b.h >= 2 ? 10 : 0)))}
              step={2}
              value={look.fh}
              onChange={(e) => {
                const fh = parseInt((e.target as HTMLInputElement).value);
                set({ fh, px: photo ? pixelFacade(photo.img, photo.crop, b.w, fh) : look.px && { ...look.px } });
              }}
            />
          </label>
          <label class="ed-check">
            <input type="checkbox" checked={!!look.awning} onChange={(e) => set({ awning: (e.target as HTMLInputElement).checked ? look.awning ?? '#c62828' : undefined })} />
            Markise über der Tür
            {look.awning && <input type="color" value={look.awning} onInput={(e) => set({ awning: (e.target as HTMLInputElement).value })} />}
          </label>
          {look.mode === 'stil' && (
            <label class="ed-check">
              <input type="checkbox" checked={!!look.sign} onChange={(e) => set({ sign: (e.target as HTMLInputElement).checked })} />
              Schild über den Fenstern
            </label>
          )}
          <button class="btn grey small" onClick={() => onLook(undefined)}>
            Eigenes Aussehen entfernen (zurück zur Stilvorlage)
          </button>
        </>
      )}
    </div>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label class="ed-color">
      <input type="color" value={value} onChange={(e) => onChange((e.target as HTMLInputElement).value)} />
      {label}
    </label>
  );
}
