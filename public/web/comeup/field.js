// Ledger demo: show a sample statement moving into the purchase ledger.
// The document is DOM text. A hand-written WebGL2 shader draws what is under and in it:
// paper fibre, the sheet and its shadow, the scanner lamp, and the stamp's ink bleeding
// into the fibres. One sequence, once, when the document is on screen:
//   read (lamp passes, detection boxes appear) -> post (View Transition into the ledger)
//   -> stamp (a person checked) -> 입력됨.
// Still / reduced motion / JS off: the final state. No WebGL2: CSS paper and CSS ring.

const hero = document.querySelector('[data-specimen-scene]');
const spec = document.querySelector('[data-specimen]');
if (hero && spec) main();

function main() {
  const root = document.documentElement;
  window.__comeupSeq = 1; // tells the head-script fallback that the sequencer is alive
  const sheet = spec.querySelector('[data-sheet]');
  const stamp = spec.querySelector('[data-stamp]');
  const rows = [...spec.querySelectorAll('[data-row]')];
  const canvas = hero.querySelector('[data-field]');

  // final state unless the sequence runs
  const state = { scan: -1, press: 1, bleed: 1 };
  const paper = canvas ? createPaper(canvas, sheet, stamp, state) : null;
  if (!paper) hero.classList.add('no-field');

  const runs = root.classList.contains('seq') && !root.classList.contains('seq-done');
  if (!runs) { finish(); return; }

  state.press = 0;
  state.bleed = 0;
  paper && paper.draw();

  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve())
      .then(() => play(performance.now()));
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); begin(); }
    }, { threshold: 0.45 });
    io.observe(sheet);
  } else {
    begin();
  }

  // timeline, seconds from start
  const T = { scan0: 0.35, scan1: 2.15, post: 2.35, stamp: 3.25, entered: 3.75, end: 4.7 };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function play(t0) {
    let posted = false, stamped = false, entered = false;
    const tick = () => {
      const now = performance.now();
      const t = (now - t0) / 1000;

      // the lamp: 0..1 down the sheet, then off
      if (t >= T.scan0 && t <= T.scan1 + 0.25) {
        state.scan = Math.min(1.04, (t - T.scan0) / (T.scan1 - T.scan0));
        const r = sheet.getBoundingClientRect();
        const y = r.top + state.scan * r.height;
        for (const row of rows) {
          if (row.classList.contains('is-read')) continue;
          const b = row.getBoundingClientRect();
          if (y >= b.top + b.height * 0.5) row.classList.add('is-read');
        }
      } else if (t > T.scan1 + 0.25) {
        state.scan = -1;
        rows.forEach((row) => row.classList.add('is-read'));
      }

      if (!posted && t >= T.post) { posted = true; post(); }
      if (!stamped && t >= T.stamp) { stamped = true; spec.classList.add('is-stamped'); }
      if (!entered && t >= T.entered) { entered = true; spec.classList.add('is-entered'); }
      // ink: the press lands in .24 s, then wicks into the fibres for a second
      state.press = smooth(T.stamp, T.stamp + 0.24, t);
      state.bleed = smooth(T.stamp + 0.1, T.stamp + 1.4, t);

      paper && paper.draw();
      if (t < T.end) requestAnimationFrame(tick);
      else finish();
    };
    requestAnimationFrame(tick);
  }

  // the four read values fly from the form into the ledger row
  function post() {
    const pairs = ['date', 'supplier', 'no', 'total'].map((k) => [
      spec.querySelector('.v-' + k), spec.querySelector('.l-' + k), 'post-' + k,
    ]).filter(([v, l]) => v && l);
    const apply = () => {
      for (const [v, l, name] of pairs) { v.style.viewTransitionName = ''; l.style.viewTransitionName = name; }
      spec.classList.add('is-posted');
    };
    if (!document.startViewTransition) { apply(); return; }
    for (const [v, , name] of pairs) v.style.viewTransitionName = name;
    root.classList.add('posting');
    let vt;
    try { vt = document.startViewTransition(apply); } catch (_) { apply(); root.classList.remove('posting'); return; }
    vt.finished.finally(() => {
      root.classList.remove('posting');
      for (const [, l] of pairs) l.style.viewTransitionName = '';
    });
  }

  function finish() {
    state.scan = -1;
    state.press = 1;
    state.bleed = 1;
    rows.forEach((row) => row.classList.add('is-read'));
    spec.classList.add('is-posted', 'is-stamped', 'is-entered');
    root.classList.add('seq-done');
    paper && paper.draw();
  }
}

// ---------------------------------------------------------------------------
// WebGL2 paper. Returns { draw } or null when WebGL2 is unavailable.

function createPaper(canvas, sheet, stamp, state) {
  const field = canvas.parentElement;
  const hero = canvas.closest('[data-specimen-scene]');
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power',
    });
  } catch (_) { gl = null; }
  if (!gl) return null;

  const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const FRAG = `#version 300 es
precision highp float;

uniform vec2  uRes;    // css px
uniform float uDpr;
uniform vec4  uDoc;    // sheet: x, y, w, h (css px, y down)
uniform float uScan;   // lamp position 0..1 down the sheet, < 0 = off
uniform vec3  uStamp;  // stamp centre x, y and radius (css px)
uniform vec2  uInk;    // press 0..1, bleed 0..1

out vec4 outColor;

const vec3 GROUND = vec3(0.965, 0.965, 0.945);   // paper ground #F6F6F1
const vec3 SHEET  = vec3(0.993, 0.993, 0.985);
const vec3 BLUE   = vec3(0.137, 0.275, 0.722);   // form blue #2346B8
const vec3 INK    = vec3(0.824, 0.208, 0.169);   // stamp ink #D2352B

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
// long thin fibres in two directions, the way pulp lies in machine-made paper
float fibre(vec2 p) {
  float f = smoothstep(0.66, 0.93, noise(vec2(p.x * 0.07, p.y * 0.85) + 3.1));
  vec2 q = mat2(0.82, -0.57, 0.57, 0.82) * p;
  f += 0.7 * smoothstep(0.68, 0.94, noise(vec2(q.x * 0.85, q.y * 0.07) + 7.7));
  return f;
}
float box(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

void main() {
  vec2 c = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;  // css px, y down
  float grain = fbm(c * 0.33) - 0.5;
  float fib = fibre(c * 0.55);
  vec3 col = GROUND * (1.0 + grain * 0.03) - fib * 0.014;

  if (uDoc.z > 0.0) {
    vec2 hb = uDoc.zw * 0.5;
    vec2 dc = uDoc.xy + hb;
    // contact shadow and a soft lift, heavier toward the bottom edge
    float contact = 1.0 - smoothstep(-0.5, 3.5, box(c - dc - vec2(0.0, 1.0), hb, 2.0));
    float lift = 1.0 - smoothstep(-14.0, 40.0, box(c - dc - vec2(0.0, 16.0), hb - vec2(10.0, 4.0), 18.0));
    col *= 1.0 - contact * 0.07 - lift * 0.15;

    float inside = 1.0 - smoothstep(-0.6, 0.6, box(c - dc, hb, 2.0));
    vec3 paper = SHEET * (1.0 + grain * 0.016) - fib * 0.009;
    col = mix(col, paper, inside);

    // scanner lamp: a cool band with a crisp reading line, a little wider than the sheet
    if (uScan > -0.5) {
      float y = uDoc.y + uScan * uDoc.w;
      float dy = c.y - y;
      float span = 1.0 - smoothstep(0.0, 10.0, abs(c.x - dc.x) - hb.x - 12.0);
      float band = exp(-dy * dy / (2.0 * 30.0 * 30.0));
      float line = 1.0 - smoothstep(0.5, 1.5, abs(dy));
      float trail = inside * step(dy, 0.0) * exp(dy / 140.0) * 0.035;
      col *= mix(vec3(1.0), vec3(0.88, 0.91, 1.0), band * 0.7 * span);
      col = mix(col, BLUE, clamp(line * 0.55 * span + trail, 0.0, 1.0));
    }

    // stamp ink: the ring lands, then wicks into the fibres around it
    if (uInk.x > 0.0) {
      vec2 q = c - uStamp.xy;
      float r = uStamp.z * (1.0 + 0.28 * (1.0 - uInk.x));
      float d = length(q);
      float ang = atan(q.y, q.x);
      float wob = (noise(vec2(ang * 5.0, 2.0)) - 0.5) * 0.9 + (fbm(c * 0.7) - 0.5) * 1.2;
      float w = max(1.6, r * 0.09);
      float ring = 1.0 - smoothstep(w * 0.5, w * 0.5 + 1.1, abs(d - r + wob));
      // uneven pressure and small gaps where the paper did not take ink
      float press = 0.78 + 0.22 * sin(ang + 1.9);
      float gaps = smoothstep(0.18, 0.42, fbm(c * 0.9 + 11.0));
      float cover = ring * press * mix(0.55, 1.0, gaps);
      // wicking: fibres near the ring pull ink outward
      float near = exp(-max(abs(d - r) - w * 0.5, 0.0) / (1.2 + 2.6 * uInk.y));
      float wick = uInk.y * near * (0.25 + 0.75 * smoothstep(0.2, 1.0, fibre(c * 1.6))) * 0.4;
      float a = clamp(cover + wick, 0.0, 1.0) * uInk.x * 0.9;
      col *= mix(vec3(1.0), INK, a);
    }
  }

  outColor = vec4(col, 1.0);
}`;

  const prog = link(gl, VERT, FRAG);
  if (!prog) return null;
  const U = {};
  for (const n of ['uRes', 'uDpr', 'uDoc', 'uScan', 'uStamp', 'uInk']) U[n] = gl.getUniformLocation(prog, n);
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());

  let lost = false;
  let w = 0, h = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const r = canvas.getBoundingClientRect();
    w = r.width; h = r.height;
    const nw = Math.max(1, Math.round(w * dpr));
    const nh = Math.max(1, Math.round(h * dpr));
    if (nw !== canvas.width || nh !== canvas.height) { canvas.width = nw; canvas.height = nh; }
  }

  function draw() {
    if (lost) return;
    resize();
    const base = canvas.getBoundingClientRect();
    const s = sheet.getBoundingClientRect();
    const st = stamp.getBoundingClientRect();
    const sr = stamp.offsetWidth / 2; // offsetWidth ignores the stamp's rotation
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, w, h);
    gl.uniform1f(U.uDpr, canvas.width / Math.max(1, w));
    gl.uniform4f(U.uDoc, s.left - base.left, s.top - base.top, s.width, s.height);
    gl.uniform1f(U.uScan, state.scan);
    gl.uniform3f(U.uStamp, st.left + st.width / 2 - base.left, st.top + st.height / 2 - base.top, sr);
    gl.uniform2f(U.uInk, state.press, state.bleed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  hero.classList.add('has-field');
  draw();
  requestAnimationFrame(() => field.classList.add('field-on'));

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);
    ro.observe(sheet);
  } else {
    addEventListener('resize', draw);
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    field.classList.remove('field-on');
    hero.classList.remove('has-field');
    hero.classList.add('no-field');
  });
  canvas.addEventListener('webglcontextrestored', () => { location.reload(); });

  return { draw };
}

function link(gl, vsSrc, fsSrc) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.warn('[field] link failed:', gl.getProgramInfoLog(p));
    return null;
  }
  return p;
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('[field] compile failed:', gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}
