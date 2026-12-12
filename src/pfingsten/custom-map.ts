/** Eigene Karte aus dem Editor, im Browser gespeichert. */
import type { StadtData } from './map';

const KEY = 'gildehausen.karte';
const ACTIVE = 'gildehausen.karteAktiv';

export function normalizeMap(d: StadtData): StadtData {
  // Firebase lässt leere Listen weg
  return { ...d, items: d.items ?? [], patrol: d.patrol ?? [], buildings: d.buildings ?? [], interiors: (d.interiors ?? []).map((i) => ({ ...i, items: i.items ?? [] })) };
}

export function loadCustomMap(onlyIfActive = false): StadtData | null {
  if (onlyIfActive && !isCustomMapActive()) return null;
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '');
    return d?.rows ? normalizeMap(d) : null;
  } catch {
    return null;
  }
}

export function saveCustomMap(d: StadtData) {
  localStorage.setItem(KEY, JSON.stringify(d));
}

export const isCustomMapActive = () => localStorage.getItem(ACTIVE) === '1' && !!localStorage.getItem(KEY);
export const setCustomMapActive = (on: boolean) => localStorage.setItem(ACTIVE, on ? '1' : '0');
