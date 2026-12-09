import { localize } from './locale.js?v=8';
import { filmDialog } from './film-player.js?v=10';

const gallery = document.querySelector('[data-showcase]');

if (gallery) setupShowcase(gallery);

function setupShowcase(gallery) {
  const image = gallery.querySelector('[data-showcase-image]');
  const video = gallery.querySelector('[data-showcase-video]');
  const surface = video.parentElement;
  const canvas = gallery.querySelector('canvas');
  const caption = gallery.querySelector('[data-showcase-caption]');
  const controls = gallery.querySelector('[data-showcase-controls]');
  const playback = gallery.querySelector('[data-showcase-playback]');
  const previewLinks = [...document.querySelectorAll('[data-preview]')];
  const asset = (name) => new URL(name, import.meta.url).href;
  const slides = [
    { id: 'fire', src: image.src, title: caption.textContent, href: caption.href },
    { id: 'puregram', src: asset('./puregram-m5.webp'), title: '퓨어그램 K-뷰티 광고 시안', href: asset('./puregram-m5.mp4') },
    { id: 'doqme', src: asset('./doqme-pay-v15-ko.webp'), title: '오르빅 DoQme Pay 설명 영상', href: asset('./doqme-pay-v15-ko.mp4') },
    { id: 'ax', src: asset('./showcase-ax.webp'), title: '제조 AX 컨설팅 소개 영상', href: '/ax/service-film.mp4', captions: '/ax/service-film.ko.vtt' },
  ];
  const loaded = new Map();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = new URLSearchParams(location.search).get('motion') === 'on';
  const canAnimate = () => forced || !reduced.matches;
  const slideTime = 6000;
  let inView = false;
  let motionEnabled = canAnimate();
  let rotating = motionEnabled;
  let rotationTimer;
  let playRequest;
  let swipe;
  const showing = () => inView && !document.hidden && !filmDialog?.open;
  let selected = 0;
  let requested = selected;
  let sequence = 0;
  let cancelAnimation = () => {};
  let rendererPromise;

  video.muted = true;
  video.playsInline = true;

  function updatePlayButton() {
    playback.toggleAttribute('data-active', motionEnabled);
    playback.setAttribute('aria-label', localize(motionEnabled ? '영상 일시정지' : '영상 재생'));
  }

  function syncPlayback() {
    video.autoplay = motionEnabled && showing();
    if (!video.autoplay) {
      cancelRotationTimer();
      playRequest = undefined;
      video.pause();
      return;
    }
    if (playRequest || !video.paused) return;
    const source = asset('./showcase-' + slides[selected].id + '-motion.mp4');
    if (video.src !== source) video.src = source;
    const request = video.play();
    playRequest = request;
    request.catch(() => {
      if (playRequest !== request) return;
      motionEnabled = false;
      rotating = false;
      gallery.removeAttribute('data-video-ready');
      updatePlayButton();
    }).finally(() => {
      if (playRequest === request) playRequest = undefined;
    });
  }

  function cancelRotationTimer() {
    clearTimeout(rotationTimer);
    rotationTimer = undefined;
  }

  function stopRotation() {
    cancelRotationTimer();
    rotating = false;
  }

  video.addEventListener('playing', () => {
    gallery.toggleAttribute('data-video-ready', true);
    if (rotating && rotationTimer === undefined) {
      rotationTimer = setTimeout(() => {
        rotationTimer = undefined;
        advance(1);
      }, slideTime);
    }
  });
  video.addEventListener('error', () => {
    gallery.removeAttribute('data-video-ready');
    stopRotation();
    motionEnabled = false;
    updatePlayButton();
  });

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .35;
    syncPlayback();
  }, {threshold: .35});
  observer.observe(gallery);

  reduced.addEventListener('change', () => {
    motionEnabled = canAnimate();
    rotating = motionEnabled;
    updatePlayButton();
    syncPlayback();
  });

  function renderer() {
    rendererPromise ??= createRenderer(canvas).catch(() => null).then((gpu) => {
      const result = gpu || createWebGLRenderer(canvas);
      if (result) gallery.dataset.renderer = gpu ? 'webgpu' : 'webgl2';
      return result;
    }).catch(() => null);
    return rendererPromise;
  }

  function load(index) {
    if (!loaded.has(index)) {
      const next = new Image();
      next.src = slides[index].src;
      const ready = next.decode().then(() => next);
      loaded.set(index, ready);
      ready.catch(() => loaded.delete(index));
    }
    return loaded.get(index);
  }

  function advance(step) {
    const index = (requested + step + slides.length) % slides.length;
    void select(index, step);
  }

  async function select(index, direction) {
    if (index === requested) return;
    const ticket = ++sequence;
    requested = index;
    const motion = canAnimate() && showing();
    const engineRequest = motion ? renderer() : Promise.resolve(null);
    let next;
    try { next = await load(index); } catch {
      if (ticket === sequence) requested = selected;
      return;
    }
    const engine = await engineRequest;
    if (ticket !== sequence) return;
    if (index === selected) return;
    cancelAnimation();
    const previous = image.currentSrc ? image : await load(selected).catch(() => null);
    if (ticket !== sequence) return;
    if (motion && engine && previous?.complete && previous.naturalWidth && showing()) {
      try {
        const portraitPosition = Number.parseFloat(getComputedStyle(gallery).getPropertyValue('--fire-position')) / 100;
        const anchors = [selected, index].map((slide) => slides[slide].id === 'fire' ? portraitPosition : .5);
        cancelAnimation = engine.transition(previous, next, direction ?? (index > selected ? 1 : -1), anchors, showing);
      } catch { canvas.hidden = true; }
    }
    cancelRotationTimer();
    playRequest = undefined;
    video.pause();
    gallery.removeAttribute('data-video-ready');
    selected = index;
    image.src = next.src;
    caption.textContent = localize(slides[index].title);
    caption.href = slides[index].href;
    if (slides[index].captions) caption.dataset.filmCaptions = slides[index].captions;
    else delete caption.dataset.filmCaptions;
    gallery.dataset.work = slides[index].id;
    previewLinks.forEach((link) => {
      link.toggleAttribute('data-selected', link.dataset.preview === slides[index].id ||
        link.dataset.preview === 'fire' && slides[index].id === 'puregram');
    });
    syncPlayback();
    if (canvas.hidden && motion && showing()) image.animate?.(
      [{ opacity: .65 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' },
    );
  }

  previewLinks.forEach((link) => {
    const index = slides.findIndex((slide) => slide.id === link.dataset.preview);
    link.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') { stopRotation(); void select(index); }
    });
    link.addEventListener('focus', () => { stopRotation(); void select(index); });
  });
  controls.hidden = false;
  updatePlayButton();
  controls.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button === playback) {
      motionEnabled = !motionEnabled;
      rotating = motionEnabled && canAnimate();
      updatePlayButton();
      syncPlayback();
      return;
    }
    const step = Number(button?.dataset.step);
    if (step === 1 || step === -1) {
      stopRotation();
      advance(step);
    }
  });
  surface.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    swipe = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
  }, { passive: true });

  surface.addEventListener('pointerup', (event) => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    stopRotation();
    advance(dx < 0 ? 1 : -1);
  }, { passive: true });

  surface.addEventListener('pointercancel', () => { swipe = undefined; }, { passive: true });

  filmDialog?.addEventListener('filmopen', syncPlayback);
  filmDialog?.addEventListener('close', syncPlayback);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimation();
    syncPlayback();
  });
}

async function createRenderer(canvas) {
  if (!navigator.gpu) return null;
  async function requestDevice(options) {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'low-power', ...options });
    return adapter?.requestDevice();
  }
  const device = await requestDevice().catch(() => null) ||
    await requestDevice({ featureLevel: 'compatibility' }).catch(() => null);
  if (!device) return null;
  const format = navigator.gpu.getPreferredCanvasFormat();
  const shader = device.createShaderModule({ code: SHADER });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module: shader, entryPoint: 'vertex' },
    fragment: { module: shader, entryPoint: 'fragment', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });
  const context = canvas.getContext('webgpu');
  if (!context) { device.destroy(); return null; }
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const uniform = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const textures = new Map();
  let lost = false;
  device.lost.then(() => {
    lost = true;
    canvas.hidden = true;
    canvas.closest('[data-showcase]').dataset.renderer = 'image';
  });

  function texture(image) {
    const key = image.currentSrc || image.src;
    if (!textures.has(key)) {
      const size = { width: image.naturalWidth, height: image.naturalHeight };
      const gpuTexture = device.createTexture({
        size,
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source: image }, { texture: gpuTexture }, size);
      textures.set(key, gpuTexture.createView());
    }
    return textures.get(key);
  }

  return {
    transition(from, to, direction, anchors, onScreen) {
      if (lost) return () => {};
      const bounds = canvas.parentElement.getBoundingClientRect();
      const scale = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(bounds.width * scale));
      canvas.height = Math.max(1, Math.round(bounds.height * scale));
      context.configure({ device, format, alphaMode: 'opaque' });
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: sampler },
          { binding: 1, resource: texture(from) },
          { binding: 2, resource: texture(to) },
          { binding: 3, resource: { buffer: uniform } },
        ],
      });
      const state = new Float32Array([
        0, direction, bounds.width / bounds.height,
        from.naturalWidth / from.naturalHeight, to.naturalWidth / to.naturalHeight, anchors[0], anchors[1], 0,
      ]);
      return animateCanvas(canvas, () => !lost && onScreen(), (phase) => {
        state[0] = phase;
        device.queue.writeBuffer(uniform, 0, state);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({ colorAttachments: [{
          view: context.getCurrentTexture().createView(),
          clearValue: [0, 0, 0, 1], loadOp: 'clear', storeOp: 'store',
        }] });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.draw(3);
        pass.end();
        device.queue.submit([encoder.finish()]);
      });
    },
  };
}

function animateCanvas(canvas, onScreen, draw) {
  const begin = performance.now();
  let frame;
  const stop = () => { cancelAnimationFrame(frame); canvas.hidden = true; };
  const render = (time) => {
    const progress = Math.min(1, Math.max(0, (time - begin) / 570));
    if (!onScreen() || progress === 1) { stop(); return; }
    draw(progress * progress * (3 - 2 * progress));
    canvas.hidden = false;
    frame = requestAnimationFrame(render);
  };
  render(begin);
  return stop;
}

function createWebGLRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false });
  if (!gl) return null;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, GL_VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, GL_FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, 'first'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'second'), 1);
  const phase = gl.getUniformLocation(program, 'phase');
  const shape = gl.getUniformLocation(program, 'shape');
  const focusX = gl.getUniformLocation(program, 'focusX');
  const textures = new Map();

  function bind(image, unit) {
    const key = image.currentSrc || image.src;
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (textures.has(key)) { gl.bindTexture(gl.TEXTURE_2D, textures.get(key)); return; }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    textures.set(key, texture);
  }

  canvas.addEventListener('webglcontextlost', () => {
    canvas.hidden = true;
    canvas.closest('[data-showcase]').dataset.renderer = 'image';
  });

  return {
    transition(from, to, direction, anchors, onScreen) {
      if (gl.isContextLost()) return () => {};
      const bounds = canvas.parentElement.getBoundingClientRect();
      const scale = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(bounds.width * scale));
      canvas.height = Math.max(1, Math.round(bounds.height * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      bind(from, 0);
      bind(to, 1);
      gl.uniform4f(shape, direction, bounds.width / bounds.height,
        from.naturalWidth / from.naturalHeight, to.naturalWidth / to.naturalHeight);
      gl.uniform2f(focusX, anchors[0], anchors[1]);
      return animateCanvas(canvas, () => !gl.isContextLost() && onScreen(), (value) => {
        gl.uniform1f(phase, value);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
  };
}

const GL_VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 points[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.));
  vec2 p = points[gl_VertexID];
  gl_Position = vec4(p, 0., 1.);
  uv = p * vec2(.5, -.5) + .5;
}
`;
const GL_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D first;
uniform sampler2D second;
uniform float phase;
uniform vec4 shape;
uniform vec2 focusX;
out vec4 color;
vec2 cover(vec2 point, float aspect, float anchor) {
  float r = shape.y / aspect;
  vec2 scale = vec2(min(1., r), min(1., 1. / r));
  return point * scale + (1. - scale) * vec2(anchor, .5);
}
void main() {
  float dir = shape.x;
  float across = dir > 0. ? uv.x : 1. - uv.x;
  float border = mix(-.07, 1.07, phase) + (uv.y - .5) * .12 - across;
  float reveal = smoothstep(-.009, .009, border);
  vec3 a = texture(first, cover(uv + vec2(dir * phase * .024, 0.), shape.z, focusX.x)).rgb;
  vec3 b = texture(second, cover(uv - vec2(dir * (1. - phase) * .045, 0.), shape.w, focusX.y)).rgb;
  float shadow = (1. - smoothstep(0., .035, abs(border))) * .18;
  color = vec4(mix(a, b, reveal) * (1. - shadow), 1.);
}
`;

const SHADER = /* wgsl */ `
struct Settings {
  phase: f32,
  direction: f32,
  frameAspect: f32,
  firstAspect: f32,
  secondAspect: f32,
  firstX: f32,
  secondX: f32,
}
@group(0) @binding(0) var lens: sampler;
@group(0) @binding(1) var first: texture_2d<f32>;
@group(0) @binding(2) var second: texture_2d<f32>;
@group(0) @binding(3) var<uniform> settings: Settings;

struct VertexResult {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> VertexResult {
  let points = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  let p = points[index];
  return VertexResult(vec4f(p, 0, 1), p * vec2f(.5, -.5) + vec2f(.5));
}

fn cover(uv: vec2f, aspect: f32, anchor: f32) -> vec2f {
  let ratio = settings.frameAspect / aspect;
  let scale = vec2f(min(1, ratio), min(1, 1 / ratio));
  return uv * scale + (vec2f(1) - scale) * vec2f(anchor, .5);
}

@fragment fn fragment(input: VertexResult) -> @location(0) vec4f {
  let p = settings.phase;
  let direction = settings.direction;
  let uv = input.uv;
  let across = select(1 - uv.x, uv.x, direction > 0);
  let edge = mix(-.07, 1.07, p) + (uv.y - .5) * .12;
  let border = edge - across;
  let reveal = smoothstep(-.009, .009, border);
  let a = textureSample(first, lens, cover(uv + vec2f(direction * p * .024, 0), settings.firstAspect, settings.firstX));
  let b = textureSample(second, lens, cover(uv - vec2f(direction * (1 - p) * .045, 0), settings.secondAspect, settings.secondX));
  let shadow = (1 - smoothstep(0, .035, abs(border))) * .18;
  return vec4f(mix(a.rgb, b.rgb, reveal) * (1 - shadow), 1);
}
`;
