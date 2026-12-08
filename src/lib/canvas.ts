import {
  getFilterConfig,
  getFrameStyleConfig,
  type BoothSession,
  type FilterId,
} from "./types";

const HALF_WIDTH = 540;
const HALF_HEIGHT = 680;

function applyPixelFilterFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filter: FilterId
) {
  if (filter === "color") return;
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (filter === "bw" || filter === "noir") {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const contrast = filter === "noir" ? 1.38 : 1.12;
      const brightness = filter === "noir" ? -8 : 6;
      const v = Math.max(0, Math.min(255, (lum - 128) * contrast + 128 + brightness));
      r = g = b = v;
    } else if (filter === "warm") {
      const nr = Math.min(255, r * 1.06 + 8);
      const ng = Math.min(255, g * 1.01 + 3);
      const nb = Math.max(0, b * 0.89);
      r = nr;
      g = ng;
      b = nb;
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }

  ctx.putImageData(imgData, 0, 0);
}

export function captureVideoHalfFrame(
  video: HTMLVideoElement,
  options: { mirror: boolean; filter: FilterId }
): string {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;

  const canvas = document.createElement("canvas");
  canvas.width = HALF_WIDTH;
  canvas.height = HALF_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // Compute object-cover crop rect from video to HALF_WIDTH x HALF_HEIGHT
  const targetRatio = HALF_WIDTH / HALF_HEIGHT;
  const videoRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  const filterCfg = getFilterConfig(options.filter);
  const supportsCanvasFilter = typeof ctx.filter === "string";

  ctx.save();
  if (supportsCanvasFilter) {
    ctx.filter = filterCfg.cssFilter;
  }
  if (options.mirror) {
    ctx.translate(HALF_WIDTH, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, HALF_WIDTH, HALF_HEIGHT);
  ctx.restore();

  // iOS Safari fallback if ctx.filter didn't apply
  if (!supportsCanvasFilter) {
    applyPixelFilterFallback(ctx, HALF_WIDTH, HALF_HEIGHT, options.filter);
  }

  return canvas.toDataURL("image/jpeg", 0.86);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  color: string
) {
  const spikes = 5;
  const innerRadius = outerRadius * 0.44;
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export async function renderPhotoStripCanvas(
  session: BoothSession,
  format: "strip" | "story" = "strip"
): Promise<HTMLCanvasElement> {
  const frame = getFrameStyleConfig(session.frameStyle);
  const leftImgs = await Promise.all(
    session.leftPhotos.slice(0, 4).map((url) => loadImage(url))
  );
  const rightImgs =
    session.rightPhotos.length >= 4
      ? await Promise.all(session.rightPhotos.slice(0, 4).map((url) => loadImage(url)))
      : [];

  // Render the core photostrip first
  const stripW = 1080;
  const padX = 48;
  const padTop = 52;
  const gapY = 26;
  const footerH = 186;
  const innerW = stripW - padX * 2; // 984
  const halfW = innerW / 2; // 492
  const slotH = 620;
  const stripH = padTop + slotH * 4 + gapY * 3 + footerH;

  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = stripW;
  stripCanvas.height = stripH;
  const ctx = stripCanvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // Background
  ctx.fillStyle = frame.bg;
  ctx.fillRect(0, 0, stripW, stripH);

  // Subtle outer hairline border
  ctx.strokeStyle = frame.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, stripW - 4, stripH - 4);

  // Draw 4 frames
  for (let i = 0; i < 4; i++) {
    const y = padTop + i * (slotH + gapY);

    ctx.fillStyle = frame.slotBg;
    ctx.fillRect(padX, y, innerW, slotH);

    if (leftImgs[i]) {
      drawCoverImage(ctx, leftImgs[i], padX, y, halfW, slotH);
    }
    if (rightImgs[i]) {
      drawCoverImage(ctx, rightImgs[i], padX + halfW, y, halfW, slotH);
    }

    // Subtle center seam
    ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    ctx.fillRect(padX + halfW - 1, y, 2, slotH);
  }

  // Footer typography
  const footerTop = padTop + slotH * 4 + gapY * 3;
  const dateObj = new Date(session.completedAt || session.createdAt);
  const dateLabel = dateObj
    .toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    })
    .toUpperCase();

  const leftTag = [session.creatorName, session.creatorCity]
    .filter(Boolean)
    .join(" · ");
  const rightTag = [session.partnerName, session.partnerCity]
    .filter(Boolean)
    .join(" · ");
  const pairLine =
    leftTag && rightTag
      ? `${leftTag}  ×  ${rightTag}`.toUpperCase()
      : leftTag || rightTag
        ? (leftTag || rightTag).toUpperCase()
        : "4 POSES  ·  1 SONG  ·  2 CITIES";

  drawStar(ctx, padX + 18, footerTop + 62, 16, frame.text);

  ctx.fillStyle = frame.text;
  ctx.font = "700 34px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("OTHER HALF", padX + 48, footerTop + 64);

  ctx.fillStyle = frame.subtext;
  ctx.font = "500 22px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
  ctx.fillText(pairLine, padX, footerTop + 118);

  ctx.textAlign = "right";
  ctx.fillText(dateLabel, stripW - padX, footerTop + 64);
  ctx.textAlign = "left";

  if (format === "strip") {
    return stripCanvas;
  }

  // Render 9:16 Instagram Story card (1080 x 1920)
  const storyW = 1080;
  const storyH = 1920;
  const storyCanvas = document.createElement("canvas");
  storyCanvas.width = storyW;
  storyCanvas.height = storyH;
  const sctx = storyCanvas.getContext("2d");
  if (!sctx) throw new Error("Canvas context unavailable");

  // Warm paper background
  sctx.fillStyle = "#f5f4f0";
  sctx.fillRect(0, 0, storyW, storyH);

  // Top editorial header
  drawStar(sctx, storyW / 2 - 125, 118, 16, "#111111");
  sctx.fillStyle = "#111111";
  sctx.font = "800 38px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
  sctx.textAlign = "center";
  sctx.textBaseline = "middle";
  sctx.fillText("OTHER HALF", storyW / 2 + 18, 120);

  sctx.fillStyle = "#6b665c";
  sctx.font = "600 22px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
  sctx.fillText("4 POSES  ·  1 SONG  ·  2 CITIES", storyW / 2, 168);

  // Place scaled photostrip centered with drop shadow
  const targetH = 1520;
  const targetW = (stripW / stripH) * targetH;
  const dx = (storyW - targetW) / 2;
  const dy = 225;

  sctx.save();
  sctx.shadowColor = "rgba(0, 0, 0, 0.22)";
  sctx.shadowBlur = 46;
  sctx.shadowOffsetY = 20;
  sctx.drawImage(stripCanvas, dx, dy, targetW, targetH);
  sctx.restore();

  // Bottom subtle watermark
  sctx.fillStyle = "#8a857a";
  sctx.font = "500 20px -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
  sctx.textAlign = "center";
  sctx.fillText(pairLine, storyW / 2, 1815);
  sctx.fillText(dateLabel, storyW / 2, 1852);

  return storyCanvas;
}

export async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to export image"));
      },
      "image/png",
      1
    );
  });
}

export async function downloadSessionStrip(
  session: BoothSession,
  format: "strip" | "story"
) {
  const canvas = await renderPhotoStripCanvas(session, format);
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `other-half-${session.id}-${format}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
