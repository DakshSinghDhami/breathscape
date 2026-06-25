// ─── Quality & FPS Monitor ─────────────────────────────────
interface QualityState {
  level: 'low' | 'medium' | 'high';
  particleCount: number;
  glow: boolean;
}

function detectQuality(): QualityState {
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const mem = (navigator as any).deviceMemory;
  const lowMemory = mem !== undefined && mem <= 4;
  const lowCores = navigator.hardwareConcurrency <= 4;

  if (isMobile || lowMemory || lowCores) {
    return { level: 'low', particleCount: 60, glow: false };
  }
  if (mem !== undefined && mem <= 8) {
    return { level: 'medium', particleCount: 120, glow: true };
  }
  return { level: 'high', particleCount: 200, glow: true };
}

function createFpsMonitor(quality: QualityState, onDegrade: () => void) {
  const el = document.getElementById('fps-display')!;
  const frames: number[] = [];
  let lastTime = performance.now();
  let lowCount = 0;

  return (now: number) => {
    const delta = now - lastTime;
    lastTime = now;
    const fps = Math.round(1000 / delta);
    frames.push(fps);
    if (frames.length > 30) frames.shift();
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    el.textContent = `${Math.round(avg)} FPS`;

    if (avg < 20 && quality.level !== 'low') {
      lowCount++;
      if (lowCount > 5) onDegrade();
    } else {
      lowCount = 0;
    }
  };
}

// ─── Quality badge ────────────────────────────────────────
const quality = detectQuality();
const badge = document.getElementById('quality-badge')!;
badge.textContent = quality.level === 'high' ? 'HD' : quality.level === 'medium' ? 'SD' : 'ECO';

// ─── Canvas setup ─────────────────────────────────────────
const particleCanvas = document.getElementById('particle-canvas') as HTMLCanvasElement;
const breathCanvas = document.getElementById('breath-canvas') as HTMLCanvasElement;
const ctxP = particleCanvas.getContext('2d')!;
const ctxB = breathCanvas.getContext('2d')!;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  particleCanvas.width = window.innerWidth * dpr;
  particleCanvas.height = window.innerHeight * dpr;
  particleCanvas.style.width = window.innerWidth + 'px';
  particleCanvas.style.height = window.innerHeight + 'px';
  ctxP.scale(dpr, dpr);

  const rect = breathCanvas.parentElement!.getBoundingClientRect();
  breathCanvas.width = rect.width * dpr;
  breathCanvas.height = rect.height * dpr;
  breathCanvas.style.width = rect.width + 'px';
  breathCanvas.style.height = rect.height + 'px';
  ctxB.scale(dpr, dpr);
}
resize();
window.addEventListener('resize', resize);

// ─── Particle System ──────────────────────────────────────
interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  baseRadius: number;
  radius: number;
  alpha: number;
  hue: number;
  phase: number;
}

const particles: Particle[] = [];
const W = () => window.innerWidth;
const H = () => window.innerHeight;

function initParticles() {
  particles.length = 0;
  for (let i = 0; i < quality.particleCount; i++) {
    particles.push({
      x: Math.random() * W(),
      y: Math.random() * H(),
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      baseRadius: 1 + Math.random() * 3,
      radius: 1 + Math.random() * 3,
      alpha: 0.2 + Math.random() * 0.5,
      hue: 240 + Math.random() * 60,
      phase: Math.random() * Math.PI * 2,
    });
  }
}
initParticles();

// ─── Breathing State ──────────────────────────────────────
type Phase = 'inhale' | 'hold' | 'exhale';
const PHASE_TIMING: Record<Phase, number> = { inhale: 4, hold: 7, exhale: 8 };
const PHASE_ORDER: Phase[] = ['inhale', 'hold', 'exhale'];
const PHASE_COLORS: Record<Phase, string> = {
  inhale: '#48dbfb',
  hold: '#ff9ff3',
  exhale: '#55efc4',
};
const PHASE_NAMES: Record<Phase, string> = { inhale: 'Inhale', hold: 'Hold', exhale: 'Exhale' };

let currentPhase: Phase = 'inhale';
let phaseIndex = 0;
let phaseElapsed = 0;
let breathCount = 0;
let isRunning = false;
let animId = 0;

function getPhaseProgress(): number {
  return phaseElapsed / PHASE_TIMING[currentPhase];
}

function getCircleRadius(phase: Phase, progress: number): number {
  const minR = 0.3;
  const maxR = 1.0;
  if (phase === 'inhale') return minR + (maxR - minR) * easeInOut(progress);
  if (phase === 'hold') return maxR;
  return maxR - (maxR - minR) * easeInOut(progress);
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

// ─── Drawing ──────────────────────────────────────────────
function drawParticles(breathFactor: number) {
  ctxP.clearRect(0, 0, W(), H());

  for (const p of particles) {
    // Move
    p.x += p.vx + (p.x - W() / 2) * 0.0002 * (breathFactor - 0.5) * 2;
    p.y += p.vy + (p.y - H() / 2) * 0.0002 * (breathFactor - 0.5) * 2;

    // Wrap
    if (p.x < -10) p.x = W() + 10;
    if (p.x > W() + 10) p.x = -10;
    if (p.y < -10) p.y = H() + 10;
    if (p.y > H() + 10) p.y = -10;

    // Scale with breath
    const scale = 0.5 + breathFactor * 1.5;
    p.radius = p.baseRadius * scale;
    const alpha = p.alpha * (0.4 + breathFactor * 0.6);

    // Draw
    ctxP.beginPath();
    ctxP.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctxP.fillStyle = `hsla(${p.hue}, 70%, 60%, ${alpha})`;
    ctxP.fill();

    if (quality.glow) {
      ctxP.beginPath();
      ctxP.arc(p.x, p.y, p.radius * 3, 0, Math.PI * 2);
      ctxP.fillStyle = `hsla(${p.hue}, 70%, 60%, ${alpha * 0.08})`;
      ctxP.fill();
    }
  }
}

function drawBreathCircle(progress: number, phase: Phase) {
  const size = breathCanvas.width;
  const ctx = ctxB;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.38;
  const r = maxR * getCircleRadius(phase, progress);

  // Outer glow ring
  const grad = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 1.8);
  grad.addColorStop(0, PHASE_COLORS[phase] + '30');
  grad.addColorStop(1, 'transparent');
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.8, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Main circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = PHASE_COLORS[phase] + '25';
  ctx.fill();
  ctx.strokeStyle = PHASE_COLORS[phase];
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner dot
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = PHASE_COLORS[phase];
  ctx.fill();

  // Ring segments for timing
  const totalTime = PHASE_TIMING[phase];
  const phasePct = progress;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * phasePct);
  ctx.strokeStyle = PHASE_COLORS[phase] + '60';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
}

// ─── UI Updates ───────────────────────────────────────────
function updateUI() {
  const phaseLabel = document.getElementById('phase-label')!;
  phaseLabel.textContent = PHASE_NAMES[currentPhase];
  phaseLabel.style.color = PHASE_COLORS[currentPhase];

  const timer = document.getElementById('timer-display')!;
  const remaining = Math.ceil(PHASE_TIMING[currentPhase] - phaseElapsed);
  timer.textContent = `${remaining}s`;

  const countEl = document.getElementById('breath-count')!;
  countEl.textContent = String(breathCount);
}

// ─── Game Loop ────────────────────────────────────────────
let lastFrame = 0;
const fpsMonitor = createFpsMonitor(quality, () => {
  if (quality.level === 'high') {
    quality.level = 'medium';
    quality.particleCount = 120;
    quality.glow = false;
    badge.textContent = 'SD';
    initParticles();
  } else if (quality.level === 'medium') {
    quality.level = 'low';
    quality.particleCount = 60;
    quality.glow = false;
    badge.textContent = 'ECO';
    initParticles();
  }
});

function tick(timestamp: number) {
  if (!lastFrame) lastFrame = timestamp;
  const dt = (timestamp - lastFrame) / 1000;
  lastFrame = timestamp;
  animId = requestAnimationFrame(tick);

  fpsMonitor(timestamp);

  if (isRunning) {
    phaseElapsed += dt;
    if (phaseElapsed >= PHASE_TIMING[currentPhase]) {
      phaseElapsed = 0;
      phaseIndex = (phaseIndex + 1) % PHASE_ORDER.length;
      currentPhase = PHASE_ORDER[phaseIndex];
      if (currentPhase === 'inhale') breathCount++;
    }
  }

  const progress = getPhaseProgress();
  const breathFactor = getCircleRadius(currentPhase, progress);

  drawParticles(breathFactor);
  drawBreathCircle(progress, currentPhase);
  updateUI();
}

// ─── Controls ─────────────────────────────────────────────
document.getElementById('start-btn')!.addEventListener('click', () => {
  if (!isRunning) {
    isRunning = true;
    phaseElapsed = 0;
    phaseIndex = 0;
    currentPhase = PHASE_ORDER[0];
    document.getElementById('start-btn')!.textContent = 'In Progress...';
  }
});

document.getElementById('reset-btn')!.addEventListener('click', () => {
  isRunning = false;
  breathCount = 0;
  phaseElapsed = 0;
  phaseIndex = 0;
  currentPhase = 'inhale';
  document.getElementById('start-btn')!.textContent = 'Begin Session';
  updateUI();
});

// ─── Start ────────────────────────────────────────────────
animId = requestAnimationFrame(tick);
updateUI();
