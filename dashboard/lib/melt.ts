import { compile, texture, VERTEX } from "./water";

// The headline while it wiggles. An SVG displacement filter picks the nearest pixel, which
// tears the edges of large type. Here the type is a texture bent in a shader, so every edge
// stays filtered and long, slow waves bend whole letters instead of breaking them.
const FRAGMENT = `
precision highp float;
varying vec2 v;
uniform sampler2D source;
uniform vec2 size;
uniform float em;
uniform float amount;
uniform float flow;
uniform float shift;

void main() {
  // Measured in ems, so the wiggle keeps its shape from a phone to a projector.
  vec2 p = v * size / em;
  float across = sin(p.y * 2.6 + flow + 1.3 * sin(p.x * 0.9 - flow * 0.6));
  float down = sin(p.x * 1.5 - flow * 0.8 + 1.1 * sin(p.y * 1.4 + flow * 0.5));
  vec2 bend = vec2(across, down * 0.8) * amount * em / size;
  gl_FragColor = texture2D(source, v + bend - vec2(0.0, shift));
}`;

export interface Melt {
  redraw: () => void;
  setShift: (pixels: number) => void;
  draw: (bend: number, flowed: number) => void;
  destroy: () => void;
}

// `paint` draws the headline in CSS pixels and returns its type size. `draw` bends it by a
// number of ems, and `flowed` must only ever drift, because that is what keeps it smooth.
export function createMelt(
  canvas: HTMLCanvasElement,
  paint: (context: CanvasRenderingContext2D, box: DOMRect) => number,
): Melt | null {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  texture(gl, 0);
  gl.uniform1i(gl.getUniformLocation(program, "source"), 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const size = gl.getUniformLocation(program, "size");
  const em = gl.getUniformLocation(program, "em");
  const amount = gl.getUniformLocation(program, "amount");
  const flow = gl.getUniformLocation(program, "flow");
  const shift = gl.getUniformLocation(program, "shift");

  const sourceCanvas = document.createElement("canvas");
  const sourceContext = sourceCanvas.getContext("2d");
  if (!sourceContext) return null;

  // One bitmap pixel per screen pixel, or the browser rescales the type and it softens and drifts.
  let screenPixels: { inlineSize: number; blockSize: number } | undefined;

  const redraw = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = window.devicePixelRatio || 1;
    sourceCanvas.width = canvas.width = screenPixels?.inlineSize ?? Math.round(box.width * ratio);
    sourceCanvas.height = canvas.height = screenPixels?.blockSize ?? Math.round(box.height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    // Taken from the bitmap, so the type always fits it, whatever size the browser reported.
    const scale = canvas.width / box.width;
    sourceContext.setTransform(scale, 0, 0, scale, 0, 0);
    gl.uniform1f(em, paint(sourceContext, box) || 1);
    gl.uniform2f(size, box.width, box.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
  };

  const setShift = (pixels: number) => {
    gl.uniform1f(shift, pixels / Math.max(canvas.getBoundingClientRect().height, 1));
  };

  const draw = (bend: number, flowed: number) => {
    gl.uniform1f(amount, bend);
    gl.uniform1f(flow, flowed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const sizing = new ResizeObserver(([entry]) => {
    screenPixels = entry.devicePixelContentBoxSize?.[0];
    redraw();
  });
  try {
    sizing.observe(canvas, { box: "device-pixel-content-box" });
  } catch {
    // Safari does not report device pixels.
    sizing.observe(canvas);
  }
  redraw();

  return {
    redraw,
    setShift,
    draw,
    destroy: () => {
      sizing.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
