// Ultra crystal for every box: a WebGL2 shader renders one thick glass slab (bevel, Fresnel, studio reflections,
// inner caustic, speculars) ONCE; it is cut into 4 corners + 4 edges and used as CSS backgrounds.
// So any number of boxes get it, it scrolls and zooms with the page and costs nothing per frame. CSS: end of crystal.css.
const C = 32, MID = 8, S = C * 2 + MID, K = 3; // css px: corner, straight middle, slab size; render density

const FS = `#version 300 es
precision highp float;
out vec4 o;
const float S = ${S}.0, K = ${K}.0, R = 24.0, B = 15.0;
float sd(vec2 p) { vec2 q = abs(p - S * .5) - S * .5 + R; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - R; }
float g1(float x, float w) { return exp(-pow(x / w, 2.)); }
vec4 acc = vec4(0.);
void over(vec3 c, float a) { a = clamp(a, 0., 1.); acc = vec4(c * a, a) + acc * (1. - a); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, S * K - gl_FragCoord.y) / K;
  float d = sd(p), e = max(-d, 0.);
  vec2 q = vec2(.5, 0.);
  vec2 g = normalize(vec2(sd(p + q.xy) - sd(p - q.xy), sd(p + q.yx) - sd(p - q.yx)) + 1e-5);
  float u = 1. - clamp(e / B, 0., 1.);
  float slope = min(u / sqrt(max(1. - u * u, .003)), 6.);
  vec3 N = normalize(vec3(g * slope, 1.));
  vec3 rf = reflect(vec3(0., 0., -1.), N);
  float fres = .04 + .96 * pow(1. - N.z, 2.6);
  float top = max(-g.y, 0.), bot = max(g.y, 0.), lf = max(-g.x, 0.), rt = max(g.x, 0.);

  // body of the bevel: studio environment mirrored in the curved glass
  vec3 env = mix(vec3(.55, .50, .72), vec3(1.), smoothstep(-.35, .75, -rf.y));
  env = mix(env, vec3(1., .55, .83), lf * .16);
  env = mix(env, vec3(.45, .88, 1.), rt * .12);
  env += vec3(1.) * g1(rf.y + .62, .13) + vec3(1., .93, .97) * g1(rf.y - .8, .16) * .7;
  over(env, fres * .42 * step(e, B));
  // thickness: a soft shade band that separates the two glass surfaces
  over(vec3(.36, .24, .52), g1(e - B * .46, 2.6) * (.03 + .05 * bot));
  // a soft second reflection inside the bevel (clear glass, no colour splitting)
  over(vec3(1., .97, .99), g1(e - B * .72, 1.7) * (.04 + .08 * top));
  // inner surface edge: bright caustic line with a fine shadow beside it
  over(vec3(.30, .20, .46), g1(e - B - 1.5, .9) * .07);
  over(vec3(1.), g1(e - B, .75) * (.18 + .34 * top + .22 * bot));
  // light gathered inside the lower lip
  over(vec3(1., .95, .98), exp(-max(e - B, 0.) / 5.) * step(B, e) * smoothstep(23., 17., e) * (.14 * bot + .04 * top));
  // key light (top left) and bounce light (bottom right)
  vec3 H1 = normalize(normalize(vec3(-.55, -.72, .55)) + vec3(0., 0., 1.));
  vec3 H2 = normalize(normalize(vec3(.62, .68, .42)) + vec3(0., 0., 1.));
  float s = pow(max(dot(N, H1), 0.), 60.) + pow(max(dot(N, H2), 0.), 90.) * .85;
  over(vec3(1.), s * (1. - N.z) * 2.4);
  // polished outer lip and a hairline outline so the glass reads on pale pictures
  over(vec3(1.), g1(e - 1.7, .8) * (.78 + .22 * top));
  over(mix(vec3(.34, .28, .52), vec3(1.), top * .7), g1(e - .35, .45) * .62);
  o = acc * smoothstep(.35, -.35, d);
}`;

export function bakeBoxGlass(): void {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S * K;
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) return;
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('Box glass shader failed', gl.getProgramInfoLog(p)); return; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const root = document.documentElement;
  const far = C + MID;
  const parts: Record<string, [number, number, number, number]> = {
    tl: [0, 0, C, C], t: [C, 0, MID, C], tr: [far, 0, C, C],
    l: [0, C, C, MID], r: [far, C, C, MID],
    bl: [0, far, C, C], b: [C, far, MID, C], br: [far, far, C, C],
  };
  for (const [name, [x, y, w, h]] of Object.entries(parts)) {
    const c = document.createElement('canvas');
    c.width = w * K; c.height = h * K;
    c.getContext('2d')!.drawImage(cv, x * K, y * K, w * K, h * K, 0, 0, w * K, h * K);
    root.style.setProperty(`--xg-${name}`, `url("${c.toDataURL('image/png')}")`);
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  root.classList.add('xg');
}
