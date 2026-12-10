import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';

export const moveItem = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
};

/** Liste, die sich per Griff mit Maus oder Finger umsortieren lässt. */
export function SortableList<T>({ items, render, onChange, class: cls }: { items: T[]; render: (item: T, index: number, handle: ComponentChildren) => ComponentChildren; onChange: (next: T[]) => void; class?: string }) {
  const box = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const shown = drag ? moveItem(items, drag.from, drag.over) : items;

  const indexAt = (y: number) => {
    const lis = Array.from(box.current?.children ?? []) as HTMLElement[];
    for (let i = 0; i < lis.length; i++) {
      const r = lis[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return lis.length - 1;
  };

  const handle = (i: number) => (
    <span
      class="drag-handle"
      aria-label="Ziehen zum Verschieben"
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        navigator.vibrate?.(10);
        setDrag({ from: i, over: i });
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const over = Math.max(0, Math.min(items.length - 1, indexAt(e.clientY)));
        if (over !== drag.over) setDrag({ ...drag, over });
      }}
      onPointerUp={() => {
        if (drag && drag.from !== drag.over) onChange(moveItem(items, drag.from, drag.over));
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
    >
      ⠿
    </span>
  );

  return (
    <ol ref={box} class={`${cls ?? ''} ${drag ? 'sorting' : ''}`}>
      {shown.map((it, i) => (
        <li key={i} class={drag && i === drag.over ? 'dragging' : ''}>
          {render(it, i, handle(i))}
        </li>
      ))}
    </ol>
  );
}
