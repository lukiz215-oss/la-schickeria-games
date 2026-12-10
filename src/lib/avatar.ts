/** Verkleinert ein Foto auf ein quadratisches 128-px-JPEG (ca. 6 KB) und liefert es als Data-URL. */
export async function fileToAvatar(file: File, size = 128): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // Frontkamera-Selfies spiegeln, damit sie aussehen wie im Sucher.
  ctx.translate(size, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.72);
}

export const EMOJIS = [
  '🎩', '🥂', '🍾', '🍸', '🍹', '🍺', '🥃', '🍷',
  '😎', '🤩', '🥳', '😈', '🤠', '🧐', '😏', '🤑',
  '🦊', '🐯', '🦁', '🐸', '🐙', '🦄', '🐻', '🐼',
  '🔥', '⚡', '💎', '👑', '🎲', '🎯', '🎮', '🕹️',
  '🍕', '🌮', '🍩', '🍒', '🌶️', '🥨', '🚀', '💃',
];

/** Nimmt das aktuelle Kamerabild als gespiegeltes, quadratisches 128-px-JPEG auf. */
export function videoToAvatar(video: HTMLVideoElement, size = 128): string {
  const w = video.videoWidth, h = video.videoHeight;
  const side = Math.min(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(size, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.72);
}
