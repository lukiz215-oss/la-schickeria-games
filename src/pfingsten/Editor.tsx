/**
 * Karteneditor für Gildehausen: Satellitenbild als Vorlage einlegen und die Stadt darüber malen.
 * Gespeichert wird im Browser; „Im Spiel testen“ nutzt die Karte sofort, Export erzeugt eine Datei fürs Repo.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { itemSprite, paintMap } from './art';
import { bfs, type Building, DEFAULT_STADT, INTERIORS, type ItemKind, MAPS, setStadt, type StadtData, walkableChar } from './map';
import { ITEM_INFO } from './engine';
import { PhotoDesigner } from './PhotoDesigner';
import { dominantColor } from './photo';
import { loadCustomMap, saveCustomMap, setCustomMapActive } from './custom-map';
import './pfingsten.css';

type Tool = 'paint' | 'rect' | 'building' | 'item' | 'patrol' | 'spawn' | 'hand';

const PALETTE: { c: string; name: string; color: string }[] = [
  { c: 'H', name: 'Häuser', color: '#9c4a2f' },
  { c: ',', name: 'Pflaster', color: '#b9b0a3' },
  { c: '#', name: 'Straße', color: '#6e6964' },
  { c: 'm', name: 'Marktplatz', color: '#cdc2ae' },
  { c: 'a', name: 'Asphalt', color: '#4a4c51' },
  { c: 'g', name: 'Wiese', color: '#5c9a44' },
  { c: 'W', name: 'Wasser', color: '#2f6f9a' },
  { c: 'T', name: 'Baum', color: '#2c6a2c' },
  { c: 'X', name: 'Schirm-Tisch', color: '#2563a8' },
  { c: 'U', name: 'Marktpumpe (2×2)', color: '#3f8fc4' },
  { c: 'M', name: 'Gildebaum', color: '#f4f1ea' },
  { c: 'J', name: 'Fahnenmast', color: '#c8102e' },
  { c: 'K', name: 'Dixi-Klo', color: '#163a8a' },
  { c: 'C', name: 'Auto (2 hoch)', color: '#c62828' },
];

const STYLES: { id: Building['style']; name: string }[] = [
  { id: 'lokal', name: 'Kneipe allgemein' },
  { id: 'brasserie', name: 'Brasserie (grün, Gold)' },
  { id: 'zorbas', name: 'Zorbas (weiß, blau)' },
  { id: 'rathaus', name: 'Rathaus (Treppengiebel)' },
  { id: 'neuesrathaus', name: 'Stadthaus (Klinker, Glas)' },
  { id: 'zelt', name: 'Festzelt' },
  { id: 'kino', name: 'Kino' },
  { id: 'fischbude', name: 'Fischbude' },
  { id: 'pommesbude', name: 'Pommesbude' },
  { id: 'bank', name: 'V-Bank (Glücksrad, Quiz)' },
  { id: 'buehne', name: 'Bühne mit Band' },
  { id: 'bude', name: 'Jahrmarktsbude' },
];

const ITEM_KINDS = Object.keys(ITEM_INFO) as ItemKind[];

const clone = (d: StadtData): StadtData => JSON.parse(JSON.stringify(d));

export function Editor() {
  const [data, setData] = useState<StadtData>(() => clone(loadCustomMap() ?? DEFAULT_STADT));
  const [tool, setTool] = useState<Tool>('paint');
  const [brush, setBrush] = useState(',');
  const [size, setSize] = useState(1);
  const [style, setStyle] = useState<Building['style']>('lokal');
  const [itemKind, setItemKind] = useState<ItemKind>('bier');
  const [sel, setSel] = useState<number | null>(null);
  const [doorMode, setDoorMode] = useState(false);
  const [bg, setBg] = useState<{ img: HTMLImageElement; opacity: number; x: number; y: number; scale: number } | null>(null);
  const [zoom, setZoom] = useState(14); // CSS-Pixel je Kachel
  const [saved, setSaved] = useState('');
  const [newW, setNewW] = useState(String(data.w));
  const [newH, setNewH] = useState(String(data.h));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const undo = useRef<string[]>([]);
  const view = useRef({ panX: 20, panY: 20 });
  const drag = useRef<{ kind: 'paint' | 'rect' | 'building' | 'pan'; sx: number; sy: number; x: number; y: number; px: number; py: number } | null>(null);
  const [, redraw] = useState(0);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    const onResize = () => redraw((n) => n + 1);
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.title = 'Karteneditor · Gildehausen';
    return () => setStadt(loadActiveOrDefault());
  }, []);

  // Statische Kartengrafik neu zeichnen, wenn sich die Daten ändern
  const base = useMemo(() => {
    setStadt(data);
    return paintMap(MAPS.stadt);
  }, [data]);

  const commit = (next: StadtData) => {
    undo.current.push(JSON.stringify(dataRef.current));
    if (undo.current.length > 60) undo.current.shift();
    setData(next);
    setSaved('');
  };
  const doUndo = () => {
    const prev = undo.current.pop();
    if (prev) setData(JSON.parse(prev));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        doUndo();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const warnings = useMemo(() => validate(data), [data]);

  /* ---------------- Zeichnen ---------------- */
  useEffect(() => {
    const c = canvasRef.current!;
    const wrap = wrapRef.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = wrap.clientWidth * dpr;
    c.height = wrap.clientHeight * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, c.width, c.height);
    const { panX, panY } = view.current;
    const Z = zoom;
    ctx.drawImage(base, panX, panY, data.w * Z, data.h * Z);
    if (bg) {
      ctx.globalAlpha = bg.opacity;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bg.img, panX + bg.x * Z, panY + bg.y * Z, bg.img.width * bg.scale * (Z / 16), bg.img.height * bg.scale * (Z / 16));
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
    }
    // Raster
    if (Z >= 10) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= data.w; x++) {
        ctx.moveTo(panX + x * Z + 0.5, panY);
        ctx.lineTo(panX + x * Z + 0.5, panY + data.h * Z);
      }
      for (let y = 0; y <= data.h; y++) {
        ctx.moveTo(panX, panY + y * Z + 0.5);
        ctx.lineTo(panX + data.w * Z, panY + y * Z + 0.5);
      }
      ctx.stroke();
    }
    // Gebäude
    ctx.font = `700 ${Math.max(10, Z * 0.7)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    data.buildings.forEach((b, i) => {
      ctx.strokeStyle = i === sel ? '#e9c46a' : 'rgba(233,196,106,0.5)';
      ctx.lineWidth = i === sel ? 3 : 1.5;
      ctx.strokeRect(panX + b.x * Z, panY + b.y * Z, b.w * Z, b.h * Z);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      const tw = ctx.measureText(b.name).width + 10;
      ctx.fillRect(panX + (b.x + b.w / 2) * Z - tw / 2, panY + b.y * Z + 2, tw, Z * 0.9 + 4);
      ctx.fillStyle = '#f6dfa0';
      ctx.fillText(b.name, panX + (b.x + b.w / 2) * Z, panY + b.y * Z + Z * 0.8);
      if (b.door) {
        ctx.fillStyle = b.interior ? '#30d158' : '#ff453a';
        ctx.fillRect(panX + b.door.x * Z + Z * 0.25, panY + b.door.y * Z + Z * 0.25, Z * 0.5, Z * 0.5);
      }
    });
    // Gegenstände
    for (const it of data.items) ctx.drawImage(itemSprite(it.kind), panX + it.x * Z, panY + it.y * Z, Z, Z);
    // Streife
    if (data.patrol.length) {
      const m = MAPS.stadt;
      for (let i = 0; i < data.patrol.length; i++) {
        const p = data.patrol[i];
        const q = data.patrol[(i + 1) % data.patrol.length];
        const ok = segmentWalkable(m.tiles, p, q);
        ctx.strokeStyle = ok ? 'rgba(80,160,255,0.9)' : '#ff453a';
        ctx.lineWidth = 3;
        ctx.setLineDash(i === data.patrol.length - 1 ? [6, 6] : []);
        ctx.beginPath();
        ctx.moveTo(panX + (p[0] + 0.5) * Z, panY + (p[1] + 0.5) * Z);
        ctx.lineTo(panX + (q[0] + 0.5) * Z, panY + (q[1] + 0.5) * Z);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      data.patrol.forEach((p, i) => {
        ctx.fillStyle = '#1f4fb4';
        ctx.beginPath();
        ctx.arc(panX + (p[0] + 0.5) * Z, panY + (p[1] + 0.5) * Z, Math.max(4, Z * 0.3), 0, Math.PI * 2);
        ctx.fill();
        if (i === 0) {
          ctx.fillStyle = '#fff';
          ctx.fillText('🚨', panX + (p[0] + 0.5) * Z, panY + (p[1] - 0.2) * Z);
        }
      });
    }
    // Startpunkt
    ctx.fillStyle = '#30d158';
    ctx.beginPath();
    ctx.arc(panX + (data.spawn.x + 0.5) * Z, panY + (data.spawn.y + 0.5) * Z, Math.max(5, Z * 0.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText('Start', panX + (data.spawn.x + 0.5) * Z, panY + (data.spawn.y - 0.3) * Z);
    // Vorschau beim Ziehen
    const d = drag.current;
    if (d && (d.kind === 'rect' || d.kind === 'building')) {
      const x0 = Math.min(d.sx, d.x);
      const y0 = Math.min(d.sy, d.y);
      ctx.strokeStyle = '#fff';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(panX + x0 * Z, panY + y0 * Z, (Math.abs(d.x - d.sx) + 1) * Z, (Math.abs(d.y - d.sy) + 1) * Z);
      ctx.setLineDash([]);
    }
  });

  /* ---------------- Eingabe ---------------- */
  const cell = (e: PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left - view.current.panX) / zoom), y: Math.floor((e.clientY - r.top - view.current.panY) / zoom) };
  };
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < data.w && y < data.h;

  const paintAt = (d: StadtData, x: number, y: number) => {
    const rows = d.rows.map((r) => r.split(''));
    const n = brush === 'U' ? 2 : size;
    for (let dy = 0; dy < n; dy++)
      for (let dx = 0; dx < n; dx++) {
        const X = x + dx;
        const Y = y + dy;
        if (inside(X, Y)) rows[Y][X] = brush;
      }
    d.rows = rows.map((r) => r.join(''));
  };

  const onDown = (e: PointerEvent) => {
    const c = canvasRef.current!;
    c.setPointerCapture(e.pointerId);
    const { x, y } = cell(e);
    const base = { sx: x, sy: y, x, y, px: e.clientX, py: e.clientY };
    if (tool === 'hand' || e.button === 1 || e.button === 2) {
      drag.current = { kind: 'pan', ...base };
      return;
    }
    if (!inside(x, y)) return;
    if (tool === 'paint') {
      const next = clone(data);
      paintAt(next, x, y);
      commit(next);
      drag.current = { kind: 'paint', ...base };
    } else if (tool === 'rect') drag.current = { kind: 'rect', ...base };
    else if (tool === 'building') {
      if (doorMode && sel !== null) {
        const b = data.buildings[sel];
        if (x >= b.x && x < b.x + b.w && (y === b.y || y === b.y + b.h - 1)) {
          const next = clone(data);
          next.buildings[sel].door = { x, y };
          if (!next.buildings[sel].interior) next.buildings[sel].interior = 'brasserie';
          commit(next);
          setDoorMode(false);
        }
        return;
      }
      const hit = data.buildings.findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
      if (hit >= 0) {
        setSel(hit);
        return;
      }
      drag.current = { kind: 'building', ...base };
    } else if (tool === 'item') {
      const next = clone(data);
      const i = next.items.findIndex((it) => it.x === x && it.y === y);
      if (i >= 0) next.items.splice(i, 1);
      else next.items.push({ x, y, kind: itemKind });
      commit(next);
    } else if (tool === 'patrol') {
      const next = clone(data);
      next.patrol.push([x, y]);
      commit(next);
    } else if (tool === 'spawn') {
      commit({ ...clone(data), spawn: { x, y } });
    }
  };

  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'pan') {
      view.current.panX += e.clientX - d.px;
      view.current.panY += e.clientY - d.py;
      d.px = e.clientX;
      d.py = e.clientY;
      redraw((n) => n + 1);
      return;
    }
    const { x, y } = cell(e);
    if (x === d.x && y === d.y) return;
    d.x = x;
    d.y = y;
    if (d.kind === 'paint' && inside(x, y)) {
      const next = clone(dataRef.current);
      paintAt(next, x, y);
      setData(next);
    } else redraw((n) => n + 1);
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const x0 = Math.max(0, Math.min(d.sx, d.x));
    const y0 = Math.max(0, Math.min(d.sy, d.y));
    const x1 = Math.min(data.w - 1, Math.max(d.sx, d.x));
    const y1 = Math.min(data.h - 1, Math.max(d.sy, d.y));
    if (d.kind === 'rect') {
      const next = clone(data);
      const rows = next.rows.map((r) => r.split(''));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) rows[y][x] = brush;
      next.rows = rows.map((r) => r.join(''));
      commit(next);
    } else if (d.kind === 'building') {
      if (x1 - x0 < 1 || y1 - y0 < 1) return redraw((n) => n + 1);
      const next = clone(data);
      const name = STYLES.find((s) => s.id === style)!.name.split(' (')[0];
      next.buildings.push({ id: 'b' + Date.now().toString(36), name, style, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
      commit(next);
      setSel(next.buildings.length - 1);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const r = canvasRef.current!.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const nz = Math.max(4, Math.min(48, Math.round(zoom * (e.deltaY < 0 ? 1.15 : 0.87))));
    view.current.panX = mx - ((mx - view.current.panX) * nz) / zoom;
    view.current.panY = my - ((my - view.current.panY) * nz) / zoom;
    setZoom(nz);
  };

  const zoomBy = (f: number) => {
    const nz = Math.max(4, Math.min(48, Math.round(zoom * f)));
    setZoom(nz);
  };

  /* ---------------- Gebäude bearbeiten ---------------- */
  const b = sel !== null ? data.buildings[sel] : null;
  const updB = (patch: Partial<Building>) => {
    if (sel === null) return;
    const next = clone(data);
    next.buildings[sel] = { ...next.buildings[sel], ...patch };
    const nb = next.buildings[sel];
    if (nb.door && (nb.door.x < nb.x || nb.door.x >= nb.x + nb.w || (nb.door.y !== nb.y && nb.door.y !== nb.y + nb.h - 1))) delete nb.door;
    commit(next);
  };

  /** Dachfarbe aus dem Vorlagenbild unter dem ausgewählten Gebäude */
  const bgRoof = () => {
    if (!bg || !b) return null;
    const k = 16 / bg.scale; // Bildpixel je Kachel
    const sx = (b.x - bg.x) * k;
    const sy = (b.y - bg.y) * k;
    const sw = b.w * k;
    const sh = Math.max(1, b.h - 2) * k; // untere Reihen sind eher Fassade/Schatten
    if (sx + sw <= 0 || sy + sh <= 0 || sx >= bg.img.width || sy >= bg.img.height) return null;
    const cx = Math.max(0, sx);
    const cy = Math.max(0, sy);
    return dominantColor(bg.img, cx, cy, Math.min(bg.img.width, sx + sw) - cx, Math.min(bg.img.height, sy + sh) - cy);
  };

  /* ---------------- Datei & Speichern ---------------- */
  const save = () => {
    saveCustomMap(data);
    setSaved('Gespeichert');
  };
  const testInGame = () => {
    saveCustomMap(data);
    setCustomMapActive(true);
    location.hash = '#/gildehausen';
  };
  const exportFile = () => {
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gildehausen-karte.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importFile = (f: File) => {
    f.text().then((t) => {
      try {
        const d = JSON.parse(t) as StadtData;
        if (!d.rows || !d.w) throw new Error();
        commit({ ...d, items: d.items ?? [], patrol: d.patrol ?? [], buildings: d.buildings ?? [] });
      } catch {
        alert('Das ist keine Gildehausen-Karte.');
      }
    });
  };
  const loadBg = (f: File) => {
    const img = new Image();
    img.onload = () => {
      // Startgröße: Bildbreite = Kartenbreite
      setBg({ img, opacity: 0.5, x: 0, y: 0, scale: (data.w * 16) / img.width });
    };
    img.src = URL.createObjectURL(f);
  };
  const resize = () => {
    const w = Math.max(20, Math.min(200, parseInt(newW) || data.w));
    const h = Math.max(20, Math.min(200, parseInt(newH) || data.h));
    const next = clone(data);
    next.rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => data.rows[y]?.[x] ?? 'H').join(''));
    next.w = w;
    next.h = h;
    next.items = next.items.filter((it) => it.x < w && it.y < h);
    next.buildings = next.buildings.filter((bb) => bb.x + bb.w <= w && bb.y + bb.h <= h);
    next.patrol = next.patrol.filter(([x, y]) => x < w && y < h);
    commit(next);
  };

  const toolBtn = (t: Tool, label: string) => (
    <button
      class={tool === t ? 'on' : ''}
      onClick={() => {
        setTool(t);
        setDoorMode(false);
      }}
    >
      {label}
    </button>
  );

  return (
    <main class="ed">
      <aside class="ed-side">
        <div class="ed-head">
          <a href="#/gildehausen" class="pf-back">
            ‹ Spiel
          </a>
          <b>Karteneditor</b>
        </div>

        <section>
          <span class="label">Vorlage (Satellitenbild, Skizze)</span>
          <input type="file" accept="image/*" onChange={(e) => (e.target as HTMLInputElement).files?.[0] && loadBg((e.target as HTMLInputElement).files![0])} />
          {bg && (
            <>
              <Slider label="Deckkraft" min={0} max={1} step={0.05} value={bg.opacity} onInput={(v) => setBg({ ...bg, opacity: v })} />
              <Slider label="Größe" min={0.05} max={4} step={0.01} value={bg.scale} onInput={(v) => setBg({ ...bg, scale: v })} />
              <Slider label="Links/rechts" min={-60} max={60} step={0.25} value={bg.x} onInput={(v) => setBg({ ...bg, x: v })} />
              <Slider label="Hoch/runter" min={-60} max={60} step={0.25} value={bg.y} onInput={(v) => setBg({ ...bg, y: v })} />
            </>
          )}
        </section>

        <section>
          <span class="label">Werkzeug</span>
          <div class="ed-tools">
            {toolBtn('paint', '🖌 Malen')}
            {toolBtn('rect', '▭ Fläche')}
            {toolBtn('building', '🏠 Gebäude')}
            {toolBtn('item', '🍺 Getränke')}
            {toolBtn('patrol', '🚨 Streife')}
            {toolBtn('spawn', '🟢 Start')}
            {toolBtn('hand', '✋ Schieben')}
          </div>
        </section>

        {(tool === 'paint' || tool === 'rect') && (
          <section>
            <span class="label">Boden</span>
            <div class="ed-palette">
              {PALETTE.map((p) => (
                <button key={p.c} class={brush === p.c ? 'on' : ''} onClick={() => setBrush(p.c)}>
                  <i style={{ background: p.color }} />
                  {p.name}
                </button>
              ))}
            </div>
            {tool === 'paint' && <Slider label="Pinselgröße" min={1} max={4} step={1} value={size} onInput={setSize} />}
          </section>
        )}

        {tool === 'building' && (
          <section>
            <span class="label">Neues Gebäude: aufziehen</span>
            <select value={style} onChange={(e) => setStyle((e.target as HTMLSelectElement).value as Building['style'])}>
              {STYLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {b && (
              <div class="ed-building">
                <span class="label">Ausgewählt</span>
                <input value={b.name} onChange={(e) => updB({ name: (e.target as HTMLInputElement).value })} />
                <select value={b.style} onChange={(e) => updB({ style: (e.target as HTMLSelectElement).value as Building['style'] })}>
                  {STYLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <label>
                  Innenraum
                  <select value={b.interior ?? ''} onChange={(e) => updB({ interior: ((e.target as HTMLSelectElement).value || undefined) as Building['interior'] })}>
                    <option value="">keiner (nicht begehbar)</option>
                    {INTERIORS.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div class="ed-nums">
                  {(['x', 'y', 'w', 'h'] as const).map((k) => (
                    <label key={k}>
                      {k}
                      <input type="number" value={b[k]} onChange={(e) => updB({ [k]: Math.max(k === 'w' || k === 'h' ? 1 : 0, parseInt((e.target as HTMLInputElement).value) || 0) })} />
                    </label>
                  ))}
                </div>
                <button class={doorMode ? 'btn gold small' : 'btn grey small'} onClick={() => setDoorMode(!doorMode)}>
                  {doorMode ? 'Klick auf obere oder untere Gebäudekante' : b.door ? 'Tür versetzen' : 'Tür setzen'}
                </button>
                <button
                  class="btn red small"
                  onClick={() => {
                    const next = clone(data);
                    next.buildings.splice(sel!, 1);
                    commit(next);
                    setSel(null);
                  }}
                >
                  Gebäude löschen
                </button>
                <PhotoDesigner b={b} bgRoof={bgRoof} onLook={(look) => updB({ look })} />
              </div>
            )}
          </section>
        )}

        {tool === 'item' && (
          <section>
            <span class="label">Klick setzt, Klick auf vorhandenes löscht</span>
            <div class="ed-palette">
              {ITEM_KINDS.map((k) => (
                <button key={k} class={itemKind === k ? 'on' : ''} onClick={() => setItemKind(k)}>
                  {ITEM_INFO[k].emoji} {ITEM_INFO[k].name.replace('Niete: ', '')}
                </button>
              ))}
            </div>
          </section>
        )}

        {tool === 'patrol' && (
          <section>
            <span class="label">Klicks setzen die Runde der Streife, sie läuft im Kreis. Rote Strecken führen durch Häuser.</span>
            <div class="ed-row">
              <button class="btn grey small" onClick={() => commit({ ...clone(data), patrol: data.patrol.slice(0, -1) })}>
                Letzten Punkt weg
              </button>
              <button class="btn grey small" onClick={() => commit({ ...clone(data), patrol: [] })}>
                Alle löschen
              </button>
            </div>
          </section>
        )}

        <section>
          <span class="label">Karte</span>
          <div class="ed-row">
            <button class="btn grey small" onClick={() => zoomBy(1.25)}>
              +
            </button>
            <button class="btn grey small" onClick={() => zoomBy(0.8)}>
              −
            </button>
            <button class="btn grey small" onClick={doUndo}>
              ↶ Rückgängig
            </button>
          </div>
          <div class="ed-row">
            <label>
              Breite <input type="number" value={newW} onInput={(e) => setNewW((e.target as HTMLInputElement).value)} />
            </label>
            <label>
              Höhe <input type="number" value={newH} onInput={(e) => setNewH((e.target as HTMLInputElement).value)} />
            </label>
            <button class="btn grey small" onClick={resize}>
              Ändern
            </button>
          </div>
        </section>

        {warnings.length > 0 && (
          <section class="ed-warn">
            <span class="label">Hinweise</span>
            {warnings.slice(0, 6).map((w) => (
              <p key={w}>⚠️ {w}</p>
            ))}
          </section>
        )}

        <section>
          <button class="btn gold" onClick={testInGame}>
            Speichern und im Spiel testen
          </button>
          <div class="ed-row">
            <button class="btn grey small" onClick={save}>
              Speichern
            </button>
            <button class="btn grey small" onClick={exportFile}>
              Datei exportieren
            </button>
            <label class="btn grey small">
              Datei laden
              <input type="file" accept=".json,application/json" hidden onChange={(e) => (e.target as HTMLInputElement).files?.[0] && importFile((e.target as HTMLInputElement).files![0])} />
            </label>
          </div>
          <button
            class="btn grey small"
            onClick={() => {
              if (confirm('Deine Karte durch die Standardkarte ersetzen?')) commit(clone(DEFAULT_STADT));
            }}
          >
            Standardkarte laden
          </button>
          {saved && <p class="hint">{saved}</p>}
        </section>
      </aside>
      <div class="ed-canvas" ref={wrapRef}>
        <canvas ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} onContextMenu={(e) => e.preventDefault()} />
      </div>
    </main>
  );
}

function Slider({ label, min, max, step, value, onInput }: { label: string; min: number; max: number; step: number; value: number; onInput: (v: number) => void }) {
  return (
    <label class="ed-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onInput={(e) => onInput(parseFloat((e.target as HTMLInputElement).value))} />
    </label>
  );
}

function segmentWalkable(t: string[][], p: [number, number], q: [number, number]) {
  const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 3) || 1;
  for (let i = 0; i <= n; i++) {
    const x = Math.floor(p[0] + 0.5 + ((q[0] - p[0]) * i) / n);
    const y = Math.floor(p[1] + 0.5 + ((q[1] - p[1]) * i) / n);
    if (!walkableChar(t[y]?.[x])) return false;
  }
  return true;
}

/** Prüft die Karte auf typische Fehler (nicht erreichbare Türen, Biere im Haus …). */
function validate(d: StadtData): string[] {
  setStadt(d);
  const m = MAPS.stadt;
  const out: string[] = [];
  if (!walkableChar(m.tiles[d.spawn.y]?.[d.spawn.x])) out.push('Der Startpunkt liegt nicht auf begehbarem Boden.');
  const { dist } = bfs(m, d.spawn.x, d.spawn.y);
  const reach = (x: number, y: number) => dist[y * m.w + x] >= 0;
  for (const b of d.buildings) {
    if (b.interior && !b.door) out.push(`${b.name}: hat einen Innenraum, aber keine Tür.`);
    if (b.door && b.interior && !reach(b.door.x, b.door.y)) out.push(`${b.name}: Tür ist vom Start aus nicht erreichbar.`);
  }
  let lost = 0;
  for (const it of d.items) {
    const ok = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => walkableChar(m.tiles[it.y + dy]?.[it.x + dx]) && reach(it.x + dx, it.y + dy));
    if (!ok) lost++;
  }
  if (lost) out.push(`${lost} Getränk(e) sind nicht erreichbar.`);
  for (let i = 0; i < d.patrol.length; i++) if (!segmentWalkable(m.tiles, d.patrol[i], d.patrol[(i + 1) % d.patrol.length])) {
    out.push('Die Streife läuft durch Häuser (rote Strecke).');
    break;
  }
  if (!m.wc.length) out.push('Draußen gibt es kein Dixi-Klo.');
  return out;
}

function loadActiveOrDefault(): StadtData {
  return loadCustomMap(true) ?? DEFAULT_STADT;
}
