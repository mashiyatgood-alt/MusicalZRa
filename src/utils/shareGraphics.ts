import { ListeningReport, ReportPeriod, Track } from '../types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let end = clean.length;
  while (end > 1 && ctx.measureText(`${clean.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${clean.slice(0, end)}…`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        lines.push(truncateText(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateText(ctx, current, maxWidth));
  return lines.slice(0, maxLines);
}

async function loadImageSafe(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  let objectUrl: string | null = null;
  try {
    const fetchUrl = url.startsWith('http')
      ? `/api/music/download-cover?url=${encodeURIComponent(url)}`
      : url;
    const res = await fetch(fetchUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    objectUrl = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = objectUrl!;
    });
    return img;
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      setTimeout(() => URL.revokeObjectURL(objectUrl!), 4000);
    }
  }
}

function drawCoverThumbnail(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  radius: number,
  fallbackLetter: string
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.clip();
  if (img) {
    const scale = Math.max(size / img.width, size / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, '#FF3358');
    grad.addColorStop(1, '#26142A');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(size * 0.42)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallbackLetter.toUpperCase() || '♪', x + size / 2, y + size / 2);
  }
  ctx.restore();
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate image blob'));
    }, 'image/png');
  });
}

export async function renderTrackPosterBlob(
  track: Track,
  senderName: string,
  originLabel: string
): Promise<Blob> {
  const W = 1080;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const coverImg = await loadImageSafe(track.coverUrl);

  // Obsidian backdrop
  ctx.fillStyle = '#09090D';
  ctx.fillRect(0, 0, W, H);

  // Subtle crimson + twilight ambient glows
  const glow1 = ctx.createRadialGradient(540, 420, 40, 540, 420, 560);
  glow1.addColorStop(0, 'rgba(255, 51, 88, 0.30)');
  glow1.addColorStop(0.55, 'rgba(130, 32, 68, 0.14)');
  glow1.addColorStop(1, 'rgba(9, 9, 13, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  // Outer card surface
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 40);
  ctx.fillStyle = 'rgba(18, 18, 24, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.stroke();

  // Header brand badge
  drawRoundedRect(ctx, 96, 96, 56, 56, 16);
  ctx.fillStyle = '#FF3358';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♪', 124, 125);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ZUNELORA', 170, 114);
  ctx.fillStyle = '#9E9EA9';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BEYOND THE SOUND · TAP LINK TO LISTEN', 170, 144);

  // Large centered Cover Art
  const artSize = 560;
  const artX = (W - artSize) / 2;
  const artY = 210;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, artX, artY, artSize, artSize, 32);
  ctx.fillStyle = '#14141B';
  ctx.fill();
  ctx.restore();

  drawCoverThumbnail(ctx, coverImg, artX, artY, artSize, 32, track.title[0] || 'G');
  drawRoundedRect(ctx, artX, artY, artSize, artSize, 32);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  // Song Title & Artist
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 50px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  const titleLines = wrapTextLines(ctx, track.title, W - 200, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, 815 + idx * 60);
  });

  const artistY = 815 + Math.max(1, titleLines.length) * 60 + 16;
  ctx.fillStyle = '#FF6B84';
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, track.artist, W - 200), W / 2, artistY);

  const metaLine = [track.album, track.genre, track.duration].filter(Boolean).join('  ·  ');
  ctx.fillStyle = '#8E8E9B';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, metaLine, W - 200), W / 2, artistY + 48);

  // Decorative studio waveform
  const waveY = 1045;
  const barCount = 34;
  const barW = 12;
  const barGap = 12;
  const totalWaveW = barCount * barW + (barCount - 1) * barGap;
  const startWaveX = (W - totalWaveW) / 2;
  for (let i = 0; i < barCount; i++) {
    const h = 14 + Math.round(Math.abs(Math.sin(i * 0.48 + 0.7)) * 34);
    drawRoundedRect(ctx, startWaveX + i * (barW + barGap), waveY - h / 2, barW, h, 6);
    ctx.fillStyle = i % 3 === 0 ? '#FF3358' : 'rgba(255, 255, 255, 0.25)';
    ctx.fill();
  }

  // Bottom attribution strip ("Sent from ZUNELORA · Shared by ...")
  drawRoundedRect(ctx, 96, 1105, W - 192, 92, 22);
  ctx.fillStyle = 'rgba(255, 51, 88, 0.12)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 51, 88, 0.35)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    truncateText(ctx, `Sent by ${senderName || 'Music Lover'} from ZUNELORA`, W - 360),
    126,
    1138
  );
  ctx.fillStyle = '#B8B8C6';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, `▶ Tap link to listen · ${originLabel}`, W - 360), 126, 1170);

  return canvasToPngBlob(canvas);
}

export async function renderListeningReportChartBlob(
  report: ListeningReport,
  period: ReportPeriod,
  listenerName: string,
  originLabel: string
): Promise<Blob> {
  const W = 1200;
  const H = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const formatDurationShort = (secs: number) => {
    if (!secs || secs <= 0) return '0m';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
  };

  const periodTitle =
    period === 'week' ? 'Weekly Sound Report' : period === 'month' ? '30-Day Sound Report' : 'Yearly Sound Report';

  // Fetch up to 4 track covers + 4 artist covers in parallel cleanly
  const topTracks = report.topTracks.slice(0, 4);
  const topArtists = report.topArtists.slice(0, 4);
  const topGenres = report.topGenres.slice(0, 4);

  const [trackImgs, artistImgs] = await Promise.all([
    Promise.all(topTracks.map((t) => loadImageSafe(t.coverUrl))),
    Promise.all(topArtists.map((a) => loadImageSafe(a.coverUrl))),
  ]);

  // Obsidian Background + Radial Crimson Aura
  ctx.fillStyle = '#08080C';
  ctx.fillRect(0, 0, W, H);
  const bgGlow = ctx.createRadialGradient(240, 180, 40, 240, 180, 720);
  bgGlow.addColorStop(0, 'rgba(255, 51, 88, 0.24)');
  bgGlow.addColorStop(1, 'rgba(8, 8, 12, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, W, H);

  // Outer Frame
  drawRoundedRect(ctx, 40, 40, W - 80, H - 80, 36);
  ctx.fillStyle = 'rgba(18, 18, 24, 0.94)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.stroke();

  // Header
  drawRoundedRect(ctx, 84, 82, 54, 54, 15);
  ctx.fillStyle = '#FF3358';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♪', 111, 110);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, `${listenerName}'s ${periodTitle}`, 740), 156, 80);
  ctx.fillStyle = '#9E9EA9';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ZUNELORA Audio Analytics · Beyond the Sound.', 156, 124);

  // Period Chip on right
  drawRoundedRect(ctx, W - 260, 86, 176, 48, 14);
  ctx.fillStyle = 'rgba(255, 51, 88, 0.16)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 51, 88, 0.45)';
  ctx.stroke();
  ctx.fillStyle = '#FF6B84';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(period === 'week' ? 'LAST 7 DAYS' : period === 'month' ? 'LAST 30 DAYS' : 'FULL YEAR', W - 172, 110);

  // =========================================================================
  // PART 1: 4 KPI Summary Cards
  // =========================================================================
  const kpiY = 178;
  const kpiGap = 20;
  const kpiW = (W - 168 - kpiGap * 3) / 4;
  const kpiH = 148;
  const kpis = [
    {
      label: 'TIME LISTENED',
      value: formatDurationShort(report.totalSeconds),
      sub: `${report.uniqueTracks} unique songs`,
      accent: false,
    },
    {
      label: 'TOTAL PLAYS',
      value: String(report.totalPlays),
      sub: `${report.uniqueArtists} artists heard`,
      accent: false,
    },
    {
      label: 'ACTIVE STREAK',
      value: `${report.streakDays} ${report.streakDays === 1 ? 'day' : 'days'}`,
      sub: 'Consecutive listening',
      accent: false,
    },
    {
      label: 'PEAK SESSION',
      value: report.peakWindow,
      sub: 'Most active hours',
      accent: true,
    },
  ];

  kpis.forEach((item, idx) => {
    const x = 84 + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 20);
    ctx.fillStyle = '#0D0D13';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#9E9EA9';
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(item.label, x + 22, kpiY + 22);

    ctx.fillStyle = item.accent ? '#FF6B84' : '#FFFFFF';
    ctx.font = '800 34px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, item.value, kpiW - 40), x + 22, kpiY + 56);

    ctx.fillStyle = '#73737E';
    ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, item.sub, kpiW - 40), x + 22, kpiY + 106);
  });

  // =========================================================================
  // PART 2: Activity Bar Chart
  // =========================================================================
  const chartY = 356;
  const chartH = 310;
  const chartW = W - 168;
  drawRoundedRect(ctx, 84, chartY, chartW, chartH, 24);
  ctx.fillStyle = '#0D0D13';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    period === 'week' ? 'Activity Chart · Last 7 Days' : period === 'month' ? 'Activity Chart · 30-Day Breakdown' : 'Activity Chart · Recent Months',
    112,
    chartY + 24
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8E8E9B';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText('Plays per period', W - 112, chartY + 26);

  const buckets = report.dailyBuckets.length > 0
    ? report.dailyBuckets
    : [{ label: 'Mon', plays: 0, minutes: 0 }, { label: 'Tue', plays: 0, minutes: 0 }, { label: 'Wed', plays: 0, minutes: 0 }, { label: 'Thu', plays: 0, minutes: 0 }, { label: 'Fri', plays: 0, minutes: 0 }, { label: 'Sat', plays: 0, minutes: 0 }, { label: 'Sun', plays: 0, minutes: 0 }];

  const maxPlays = Math.max(1, ...buckets.map((b) => b.plays));
  const plotLeft = 122;
  const plotRight = W - 122;
  const plotTop = chartY + 86;
  const plotBottom = chartY + chartH - 54;
  const plotH = plotBottom - plotTop;

  // Faint horizontal gridlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let g = 0; g <= 3; g++) {
    const gy = plotTop + (plotH / 3) * g;
    ctx.beginPath();
    ctx.moveTo(plotLeft, gy);
    ctx.lineTo(plotRight, gy);
    ctx.stroke();
  }

  const slotW = (plotRight - plotLeft) / buckets.length;
  const barW = Math.min(72, slotW * 0.56);

  buckets.forEach((b, i) => {
    const cx = plotLeft + slotW * i + slotW / 2;
    const barH = b.plays > 0 ? Math.max(18, Math.round((b.plays / maxPlays) * plotH)) : 12;
    const bx = cx - barW / 2;
    const by = plotBottom - barH;

    drawRoundedRect(ctx, bx, by, barW, barH, 10);
    if (b.plays > 0) {
      const barGrad = ctx.createLinearGradient(0, by, 0, plotBottom);
      barGrad.addColorStop(0, '#FF4D6D');
      barGrad.addColorStop(1, '#FF3358');
      ctx.fillStyle = barGrad;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    }
    ctx.fill();

    if (b.plays > 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#F5F4F0';
      ctx.font = '700 17px "JetBrains Mono", monospace';
      ctx.fillText(String(b.plays), cx, by - 6);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#9E9EA9';
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillText(truncateText(ctx, b.label, slotW - 6), cx, plotBottom + 12);
  });

  // =========================================================================
  // PART 3 & PART 4: Bottom Two-Column Split (Top Tracks | Top Artists & Genres)
  // =========================================================================
  const bottomY = 696;
  const bottomH = 630;
  const colGap = 24;
  const leftColW = (chartW - colGap) / 2;
  const rightColX = 84 + leftColW + colGap;

  // PART 3: Top Played Tracks Card
  drawRoundedRect(ctx, 84, bottomY, leftColW, bottomH, 24);
  ctx.fillStyle = '#0D0D13';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Top Played Tracks', 112, bottomY + 26);

  if (topTracks.length === 0) {
    ctx.fillStyle = '#8E8E9B';
    ctx.font = '500 19px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Play songs to populate your top tracks chart.', 112, bottomY + 86);
  } else {
    topTracks.forEach((t, idx) => {
      const rowY = bottomY + 80 + idx * 130;
      drawRoundedRect(ctx, 108, rowY, leftColW - 48, 112, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = idx === 0 ? '#FF3358' : '#73737E';
      ctx.font = '800 22px "JetBrains Mono", monospace';
      ctx.fillText(`#${idx + 1}`, 124, rowY + 56);

      drawCoverThumbnail(ctx, trackImgs[idx], 170, rowY + 18, 76, 14, t.title[0] || '♪');

      const textX = 264;
      const textMaxW = leftColW - 235;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, t.title, textMaxW), textX, rowY + 26);

      ctx.fillStyle = '#9E9EA9';
      ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, t.artist, textMaxW), textX, rowY + 60);

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FF6B84';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillText(`${t.plays}x`, 84 + leftColW - 36, rowY + 56);
    });
  }

  // PART 4A: Top Artists Box
  const artistsBoxH = 290;
  drawRoundedRect(ctx, rightColX, bottomY, leftColW, artistsBoxH, 24);
  ctx.fillStyle = '#0D0D13';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Top Artists', rightColX + 28, bottomY + 24);

  if (topArtists.length === 0) {
    ctx.fillStyle = '#8E8E9B';
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('No artists recorded yet.', rightColX + 28, bottomY + 80);
  } else {
    const aW = (leftColW - 72) / 2;
    topArtists.forEach((a, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ax = rightColX + 26 + col * (aW + 20);
      const ay = bottomY + 72 + row * 98;

      drawRoundedRect(ctx, ax, ay, aW, 84, 16);
      ctx.fillStyle = '#15151E';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.stroke();

      drawCoverThumbnail(ctx, artistImgs[idx], ax + 12, ay + 14, 56, 12, a.name[0] || 'A');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, a.name, aW - 90), ax + 80, ay + 19);

      ctx.fillStyle = '#9E9EA9';
      ctx.font = '500 16px "JetBrains Mono", monospace';
      ctx.fillText(`${a.plays} plays`, ax + 80, ay + 47);
    });
  }

  // PART 4B: Top Genres Progress Bars Box
  const genreY = bottomY + artistsBoxH + 24;
  const genreH = bottomH - artistsBoxH - 24;
  drawRoundedRect(ctx, rightColX, genreY, leftColW, genreH, 24);
  ctx.fillStyle = '#0D0D13';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Top Genres Breakdown', rightColX + 28, genreY + 24);

  if (topGenres.length === 0) {
    ctx.fillStyle = '#8E8E9B';
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Genre chart updates as you listen.', rightColX + 28, genreY + 78);
  } else {
    topGenres.forEach((g, idx) => {
      const gy = genreY + 74 + idx * 58;
      const barFullW = leftColW - 56;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#E2E2EA';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, g.genre, barFullW - 70), rightColX + 28, gy);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#FF6B84';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillText(`${g.percent}%`, rightColX + leftColW - 28, gy);

      // Bar track
      drawRoundedRect(ctx, rightColX + 28, gy + 28, barFullW, 12, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();

      // Bar fill
      const fillW = Math.max(16, Math.round((barFullW * g.percent) / 100));
      drawRoundedRect(ctx, rightColX + 28, gy + 28, fillW, 12, 6);
      ctx.fillStyle = '#FF3358';
      ctx.fill();
    });
  }

  // Footer Bar
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Shared from ZUNELORA · Beyond the Sound.', 84, H - 88);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#8E8E9B';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, originLabel, 420), W - 84, H - 88);

  return canvasToPngBlob(canvas);
}

export async function renderLyricQuoteCardBlob(
  track: Track,
  lines: string[],
  senderName: string,
  originLabel: string
): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const coverImg = await loadImageSafe(track.coverUrl);

  // Deep obsidian background with crimson aura
  ctx.fillStyle = '#07070B';
  ctx.fillRect(0, 0, W, H);
  const aura = ctx.createRadialGradient(540, 480, 60, 540, 480, 620);
  aura.addColorStop(0, 'rgba(255, 51, 88, 0.28)');
  aura.addColorStop(0.5, 'rgba(70, 20, 48, 0.14)');
  aura.addColorStop(1, 'rgba(7, 7, 11, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 42);
  ctx.fillStyle = 'rgba(18, 18, 25, 0.94)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  // Top Song Identity Header
  drawCoverThumbnail(ctx, coverImg, 108, 108, 112, 22, track.title[0] || '♪');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FF6B84';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('LYRIC QUOTE · ZUNELORA', 246, 114);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, track.title, W - 360), 246, 148);

  ctx.fillStyle = '#A8A8B5';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, track.artist, W - 360), 246, 192);

  // Subtle horizontal divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(108, 256);
  ctx.lineTo(W - 108, 256);
  ctx.stroke();

  // Oversized Crimson Quotation Mark
  ctx.fillStyle = '#FF3358';
  ctx.font = '800 110px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('“', 102, 286);

  // Quoted Lyric Lines
  const chosenLines = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);
  const safeLines = chosenLines.length > 0 ? chosenLines : [track.title];

  const quoteFontSize = safeLines.length <= 2 ? 48 : safeLines.length <= 3 ? 42 : 36;
  const lineStep = safeLines.length <= 2 ? 68 : safeLines.length <= 3 ? 60 : 52;
  ctx.fillStyle = '#F8F8FA';
  ctx.font = `700 ${quoteFontSize}px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif`;

  const renderedWrapped: string[] = [];
  for (const raw of safeLines) {
    const wrapped = wrapTextLines(ctx, raw, W - 220, 2);
    renderedWrapped.push(...wrapped);
  }
  const maxRenderLines = 11;
  const displayLines = renderedWrapped.slice(0, maxRenderLines);
  const blockH = displayLines.length * lineStep;
  const startY = Math.max(390, Math.round(720 - blockH / 2));

  displayLines.forEach((line, idx) => {
    ctx.fillText(line, 114, startY + idx * lineStep);
  });

  // Footer Attribution Pill
  drawRoundedRect(ctx, 108, H - 196, W - 216, 92, 22);
  ctx.fillStyle = 'rgba(255, 51, 88, 0.12)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 51, 88, 0.35)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    truncateText(ctx, `Quoted by ${senderName || 'Listener'} on ZUNELORA`, W - 320),
    138,
    H - 164
  );
  ctx.fillStyle = '#B8B8C6';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, `▶ Tap shared link to play · ${originLabel}`, W - 320), 138, H - 132);

  return canvasToPngBlob(canvas);
}

export async function copyImageBlobToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      'write' in navigator.clipboard &&
      typeof ClipboardItem !== 'undefined'
    ) {
      await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
      return true;
    }
  } catch {
    // fallback false
  }
  return false;
}

export function buildTrackShareUrl(
  origin: string,
  track: Track,
  senderName?: string,
  startSeconds?: number
): string {
  const params = new URLSearchParams();
  params.set('track', track.id);
  params.set('t', track.title);
  params.set('a', track.artist);
  if (track.coverUrl && /^https?:\/\//i.test(track.coverUrl)) {
    params.set('c', track.coverUrl);
  }
  if (track.youtubeId) {
    params.set('yt', track.youtubeId);
  }
  const cleanSender = (senderName || '').trim();
  if (cleanSender) {
    params.set('from', cleanSender);
  }
  if (typeof startSeconds === 'number' && Number.isFinite(startSeconds) && startSeconds > 0) {
    params.set('start', String(Math.floor(startSeconds)));
  }
  return `${origin.replace(/\/$/, '')}/?${params.toString()}`;
}

export async function extractAudioClipWav(
  audioUrl: string,
  startSeconds: number,
  clipDurationSeconds = 30
): Promise<Blob> {
  if (!audioUrl || audioUrl.includes('.m3u8')) {
    throw new Error('This stream format (HLS) cannot be clipped directly. Try a direct studio audio track.');
  }
  const fetchEndpoint =
    audioUrl.startsWith('/api/music/sc-hls/') || audioUrl.startsWith('https://')
      ? `/api/music/download?url=${encodeURIComponent(audioUrl)}`
      : audioUrl;

  const res = await fetch(fetchEndpoint);
  if (!res.ok) {
    throw new Error('Could not download track audio to create a ringtone clip.');
  }
  const arrayBuf = await res.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio decoding is not supported in this browser.');
  }
  const tempCtx = new AudioCtx();
  try {
    const decoded = await tempCtx.decodeAudioData(arrayBuf.slice(0));
    const sr = decoded.sampleRate;
    const totalFrames = decoded.length;
    const safeStart = Math.max(0, Math.min(startSeconds, Math.max(0, decoded.duration - 2)));
    const startFrame = Math.floor(safeStart * sr);
    const clipFrames = Math.min(
      totalFrames - startFrame,
      Math.max(sr, Math.floor(clipDurationSeconds * sr))
    );
    const channelCount = Math.min(2, decoded.numberOfChannels);
    const sliced: Float32Array[] = [];
    for (let ch = 0; ch < channelCount; ch++) {
      sliced.push(decoded.getChannelData(ch).subarray(startFrame, startFrame + clipFrames));
    }
    const { encodeWavBytes } = await import('./musicLogic');
    const wavBytes = encodeWavBytes(sliced, sr);
    return new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  } finally {
    tempCtx.close().catch(() => {});
  }
}

export async function renderMusicReceiptBlob(
  report: ListeningReport,
  listenerName: string,
  originLabel: string
): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.fillStyle = '#07070A';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(540, 220, 60, 540, 320, 720);
  glow.addColorStop(0, 'rgba(255, 51, 88, 0.2)');
  glow.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Crisp paper-receipt card inside Obsidian frame
  drawRoundedRect(ctx, 110, 66, W - 220, H - 132, 32);
  ctx.fillStyle = '#121218';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  const innerX = 166;
  const innerW = W - 332;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FF3358';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText('ZUNELORA · AUDIO RECEIPT', W / 2, 112);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, `${listenerName || 'Listener'}'s Mix`, innerW), W / 2, 148);

  const periodLabel =
    report.period === 'week' ? 'LAST 7 DAYS' : report.period === 'month' ? 'LAST 30 DAYS' : 'YEAR IN REVIEW';
  ctx.fillStyle = '#9E9EA9';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(
    `${periodLabel} · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()}`,
    W / 2,
    208
  );

  // Dashed divider helper
  const drawDashedLine = (y: number) => {
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();
    ctx.restore();
  };

  drawDashedLine(258);

  // Column header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#73737E';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillText('QTY  ITEM / ARTIST', innerX, 282);
  ctx.textAlign = 'right';
  ctx.fillText('PLAYTIME', innerX + innerW, 282);

  drawDashedLine(318);

  const items = report.topTracks.slice(0, 7);
  if (items.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9E9EA9';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Play a few songs to print your audio receipt.', W / 2, 520);
  } else {
    items.forEach((item, idx) => {
      const rowY = 348 + idx * 82;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FF6B84';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText(`${String(idx + 1).padStart(2, '0')}`, innerX, rowY);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, item.title, innerW - 180), innerX + 46, rowY - 2);

      ctx.fillStyle = '#9E9EA9';
      ctx.font = '500 19px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, item.artist, innerW - 180), innerX + 46, rowY + 30);

      const mins = Math.max(1, Math.round((item.seconds || 0) / 60));
      ctx.textAlign = 'right';
      ctx.fillStyle = '#E2E2EA';
      ctx.font = '700 21px "JetBrains Mono", monospace';
      ctx.fillText(`${item.plays}x · ${mins}m`, innerX + innerW, rowY + 10);
    });
  }

  drawDashedLine(940);

  const totalMins = Math.max(1, Math.round((report.totalSeconds || 0) / 60));
  const summaryRows: Array<[string, string]> = [
    ['TOTAL TRACKS PLAYED', String(report.totalPlays)],
    ['UNIQUE ARTISTS', String(report.uniqueArtists)],
    ['ACTIVE STREAK', `${report.streakDays} ${report.streakDays === 1 ? 'DAY' : 'DAYS'}`],
    ['TOTAL LISTENING TIME', `${totalMins} MIN`],
  ];
  summaryRows.forEach(([k, v], i) => {
    const sy = 964 + i * 36;
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 3 ? '#FFFFFF' : '#A8A8B5';
    ctx.font = i === 3 ? '800 21px "JetBrains Mono", monospace' : '600 18px "JetBrains Mono", monospace';
    ctx.fillText(k, innerX, sy);

    ctx.textAlign = 'right';
    ctx.fillStyle = i === 3 ? '#FF3358' : '#FFFFFF';
    ctx.fillText(v, innerX + innerW, sy);
  });

  drawDashedLine(1120);

  // Decorative barcode at receipt bottom
  const barY = 1144;
  const barH = 54;
  let bx = innerX + 70;
  const maxBx = innerX + innerW - 70;
  let seed = (report.totalPlays + 17) * 31;
  ctx.fillStyle = '#F5F4F0';
  while (bx < maxBx) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const w = 2 + (seed % 5);
    const gap = 3 + ((seed >> 3) % 5);
    if (bx + w < maxBx) ctx.fillRect(bx, barY, w, barH);
    bx += w + gap;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8E8E9B';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, `THANK YOU FOR LISTENING · ${originLabel}`, innerW), W / 2, 1216);

  return canvasToPngBlob(canvas);
}

export async function renderPlaylistCollageBlob(
  playlistTitle: string,
  tracks: Track[],
  creatorName: string,
  originLabel: string
): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const coverPool = tracks.slice(0, 4);
  const imgs = await Promise.all(coverPool.map((t) => loadImageSafe(t.coverUrl)));

  ctx.fillStyle = '#07070A';
  ctx.fillRect(0, 0, W, H);
  const aura = ctx.createRadialGradient(540, 420, 80, 540, 420, 680);
  aura.addColorStop(0, 'rgba(255, 51, 88, 0.28)');
  aura.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 40);
  ctx.fillStyle = 'rgba(18, 18, 25, 0.94)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  // 2x2 Cover Collage Grid
  const gridSize = 760;
  const gridX = (W - gridSize) / 2;
  const gridY = 124;
  const gap = 18;
  const tile = (gridSize - gap) / 2;

  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = gridX + col * (tile + gap);
    const ty = gridY + row * (tile + gap);
    const track = coverPool[i] || coverPool[0];
    const img = imgs[i] || imgs[0] || null;
    drawCoverThumbnail(ctx, img, tx, ty, tile, 28, track?.title?.[0] || '♪');
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FF6B84';
  ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2x2 COLLECTION COLLAGE · ZUNELORA', W / 2, 926);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 50px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, playlistTitle || 'Saved Collection', W - 180), W / 2, 968);

  ctx.fillStyle = '#B5B5C2';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    truncateText(ctx, `Curated by ${creatorName || 'Listener'} · ${tracks.length} tracks`, W - 180),
    W / 2,
    1036
  );

  // Highlight first 3 tracks underneath
  const previewNames = tracks
    .slice(0, 3)
    .map((t) => t.title)
    .join(' · ');
  if (previewNames) {
    ctx.fillStyle = '#8E8E9B';
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, previewNames, W - 200), W / 2, 1086);
  }

  drawRoundedRect(ctx, 120, H - 176, W - 240, 74, 20);
  ctx.fillStyle = 'rgba(255, 51, 88, 0.14)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 51, 88, 0.35)';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, `LISTEN ON ZUNELORA · ${originLabel}`, W - 280), W / 2, H - 139);

  return canvasToPngBlob(canvas);
}

