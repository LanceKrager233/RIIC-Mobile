import type { Sheet } from "./shift-sheet";

type Artwork = Map<string, HTMLImageElement>;

// Never export an account avatar, login QR or remote URL. The phone contains
// the same operator artwork as the roster. Names remain usable without it.
async function loadArt(sheet: Sheet, signal: AbortSignal) {
  const art: Artwork = new Map();
  const icons = new Set(sheet.rooms.flatMap(room => room.lines.flatMap(line =>
    line.crew.map(person => person.icon))));
  await Promise.all(Array.from(icons, src => {
    if (!src || !/^\/images\/game\/[a-zA-Z0-9_/-]+\.(?:png|webp|jpg)$/.test(src)) return;
    return new Promise<void>(resolve => {
      const icon = new Image();
      const finish = () => {
        clearTimeout(limit);
        icon.onload = icon.onerror = null;
        signal.removeEventListener("abort", stop);
        resolve();
      };
      const stop = () => { finish(); icon.removeAttribute("src"); };
      const limit = window.setTimeout(stop, 3200);
      signal.addEventListener("abort", stop, { once: true });
      icon.onload = () => { if (icon.naturalWidth > 0) art.set(src, icon); finish(); };
      icon.onerror = finish;
      icon.referrerPolicy = "no-referrer";
      icon.src = src;
    });
  }));
  return art;
}

export async function paintSheet(sheet: Sheet, dark: boolean, signal: AbortSignal) {
  const art = await loadArt(sheet, signal);
  if (signal.aborted) return;
  const row = art.size ? 134 : 86;
  const blockHeight = 78 + row * 2 + 12;
  const bodyHeight = sheet.rooms.reduce((height, room) => height + blockHeight + (room.note ? 48 : 0) + 18, 0);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 158 + bodyHeight + (sheet.warning ? 133 : 90);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw Error("Canvas unavailable");
  const ctx = context;
  const ink = dark ? "#f4f5f6" : "#1a1d21";
  const muted = dark ? "#bac2ca" : "#555e69";
  const line = dark ? "#3c4148" : "#d9dde1";
  const card = dark ? "#26292d" : "#ffffff";
  const paper = dark ? "#171a1e" : "#f0f2f4";
  const yellow = "#ffda29";
  const charcoal = "#191b1e";
  function rect(x: number, y: number, w: number, h: number, fill: string, radius = 0) {
    ctx.fillStyle = fill;
    if (!radius) { ctx.fillRect(x, y, w, h); return; }
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
    ctx.fill();
  }
  function label(text: string, x: number, y: number, size: number, width: number,
                 color = ink, weight = 600, align: CanvasTextAlign = "left") {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.font = weight + " " + size + "px system-ui, sans-serif";
    ctx.fillText(text, x, y, width);
  }
  rect(0, 0, canvas.width, canvas.height, paper);
  rect(38, 44, 12, 80, yellow);
  label("RIIC   /   ENDFIELD", 74, 53, 25, 640, muted, 700);
  label(sheet.title, 72, 103, 52, 674, ink, 750);
  rect(796, 48, 248, 72, yellow, 16);
  label(sheet.mode, 920, 85, 33, 218, charcoal, 750, "center");
  let top = 158;
  for (const room of sheet.rooms) {
    const total = blockHeight + (room.note ? 48 : 0);
    rect(32, top, 1016, total, card, 25);
    label(room.label, 64, top + 43, 38, 395, ink, 700);
    label(room.production, 1014, top + 43, 30, 541, muted, 550, "right");
    rect(64, top + 77, 952, 2, line);
    for (const [index, shift] of room.lines.entries()) {
      const start = top + 78 + index * row;
      const mid = start + row / 2;
      if (index) rect(64, start, 952, 2, line);
      const badge = shift.shift.length === 1 ? 68 : 130;
      rect(64, mid - 29, badge, 58, index ? paper : yellow, 12);
      label(shift.shift, 64 + badge / 2, mid, 32, badge - 14, index ? ink : charcoal, 750, "center");
      label(shift.time, 79 + badge, mid, 31, 290 - badge, ink, 650);
      if (shift.note) label(shift.note, 700, mid, 30, 610, muted, 450, "center");
      const cell = 654 / Math.max(shift.crew.length, 1);
      for (const [i, person] of shift.crew.entries()) {
        const x = 367 + cell * (i + .5);
        const portrait = person.icon && art.get(person.icon);
        if (portrait) {
          const side = Math.min(74, Math.max(1, cell - 6));
          const scale = Math.min(side / portrait.width, side / portrait.height);
          const w = scale * portrait.width, h = scale * portrait.height;
          ctx.drawImage(portrait, x - w / 2, mid - 18 - h / 2, w, h);
        } else if (art.size) {
          rect(x - 31, mid - 50, 62, 62, paper, 31);
          label(person.empty ? "–" : person.label.slice(0, 1), x, mid - 18, 31, 54, muted, 600, "center");
        }
        label(person.label, x, mid + (art.size ? 40 : 0), 32, Math.max(1, cell - 12),
          person.empty ? muted : ink, person.empty ? 450 : 550, "center");
      }
    }
    if (room.note) label(room.note, 64, top + total - 35, 29, 952, muted);
    top += total + 18;
  }
  label(sheet.caption, 42, top + 34, 30, 770, ink, 650);
  label("RIIC", 1038, top + 34, 29, 180, muted, 750, "right");
  if (sheet.warning) label(sheet.warning, 42, top + 82, 29, 996, muted, 500);
  try {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob || !blob.size || blob.type !== "image/png" || blob.size > 8 * 1024 * 1024)
          reject(Error("PNG unavailable"));
        else resolve(blob);
      }, "image/png");
    });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
