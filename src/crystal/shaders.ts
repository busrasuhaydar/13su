// Kristal defter shader'ları (WebGL2).
// Arkaplan: public/arkaplan.webp (masalsı şato manzarası) tek doku olarak yüklenir, "cover" ile ekrana oturur; mipmap → buzlu cam bulanıklığı için ücretsiz LOD.
// GLASS: tam çözünürlükte, DOM'dan ölçülen cam levhaların (kapak, sayfalar, cilt, dok) fiziksel görünümü:
//    yuvarlatılmış kalın kenar profili, Snell kırılması (RGB ayrı kırılma indisi = dağılma), Fresnel, speküler,
//    inci yanardönerliği, buzlanma (mip LOD), süt beyazı okunurluk katmanı, iç kostik çizgi, yere düşen gölge.

export const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const MAX_SLABS = 8;

// Liquid glass optics, adapted from iyinchao/liquid-glass-studio (MIT, (c) 2024 Charles Yin):
// Snell lens on a thick rounded edge, soft gaussian body, Fresnel and two-sided glare that brighten the
// colour behind (perceptual space) instead of painting white over it. No colour dispersion.
const LIQUID = `
uniform sampler2D uBlur;  // the picture, gaussian-blurred once when it loads
vec3 toOk(vec3 c) {
  c = pow(max(c, 0.0), vec3(2.2));
  vec3 l = pow(vec3(dot(c, vec3(0.4122, 0.5363, 0.0514)), dot(c, vec3(0.2119, 0.6807, 0.1074)), dot(c, vec3(0.0883, 0.2817, 0.6300))), vec3(1.0 / 3.0));
  return vec3(dot(l, vec3(0.2105, 0.7936, -0.0041)), dot(l, vec3(1.9780, -2.4286, 0.4506)), dot(l, vec3(0.0259, 0.7828, -0.8087)));
}
vec3 fromOk(vec3 k) {
  vec3 l = vec3(k.x + 0.3963 * k.y + 0.2158 * k.z, k.x - 0.1056 * k.y - 0.0639 * k.z, k.x - 0.0895 * k.y - 1.2915 * k.z);
  l = l * l * l;
  vec3 c = vec3(dot(l, vec3(4.0767, -3.3077, 0.2310)), dot(l, vec3(-1.2684, 2.6098, -0.3413)), dot(l, vec3(-0.0042, -0.7034, 1.7076)));
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
// how far a ray is thrown sideways at distance e from the rim of a slab with edge width B (index 1.5)
float lensK(float e, float B) {
  float x = clamp(1.0 - e / B, 0.0, 1.0);
  float ti = asin(x * x);
  return tan(ti - asin(sin(ti) / 1.5));
}
// reading surface: soft liquid body, dark / light swings eased, hue kept (never a white face)
vec3 liquidBody(vec2 uv, float target, float amount) {
  vec3 c = textureLod(uBlur, clamp(uv, 0.0005, 0.9995), 0.0).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  return clamp(vec3(mix(l, target, amount)) + (c - vec3(l)) * 1.2, 0.0, 1.0);
}
// g: outward edge direction (screen px, y down). Light from the top left, answered at the bottom right.
vec3 liquidLight(vec3 col, vec2 g, float e, float B) {
  float facing = dot(g, vec2(-0.6, -0.8));
  float key = pow(max(facing, 0.0), 2.0), back = pow(max(-facing, 0.0), 2.0) * 0.75;
  float lit = key + back;
  vec3 k = toOk(col);
  // Fresnel: the steep rim gathers light, keeping the colour behind it
  k.x += pow(clamp(1.0 - e / (B * 0.55), 0.0, 1.0), 3.0) * 0.10;
  // wide soft glare inside the bevel
  float soft = lit * pow(clamp(1.0 - e / (B * 0.7), 0.0, 1.0), 2.0);
  k.x += soft * 0.20; k.yz *= 1.0 + soft * 0.35;
  // thickness: the sides turned away from the light are a touch deeper
  k.x -= (1.0 - min(lit, 1.0)) * exp(-pow((e - B * 0.22) / (B * 0.16), 2.0)) * 0.07;
  col = fromOk(vec3(min(k.x, 1.05), k.yz));
  // one hairline where the glass ends: brilliant towards the light, faint elsewhere
  float hair = exp(-pow((e - 0.8) / 0.85, 2.0));
  return mix(col, vec3(1.0), clamp(hair * (0.32 + 0.68 * lit) + exp(-e / 2.6) * lit * 0.35, 0.0, 1.0));
}
// crystal-chrome frame (after the owner's reference art): two polished tubes with clear glass between them,
// pearl reflections that turn pink / lilac / blue around the slab, small star glints on the lit side
vec3 crystalFrame(vec3 col, vec2 p, vec2 g, float e) {
  float t = g.x * 2.6 - g.y * 3.4 + p.x * 0.021 + p.y * 0.027;
  vec3 iri = mix(vec3(1.0, 0.68, 0.89), vec3(0.70, 0.80, 1.0), 0.5 + 0.5 * sin(t * 1.3 + 0.6));
  iri = mix(iri, vec3(1.0, 0.93, 0.84), smoothstep(0.55, 1.0, sin(t * 0.7 + 2.4)));
  float s1 = sin(t * 2.2), s2 = sin(t * 3.7 + 1.9);
  vec3 metal = mix(vec3(0.55, 0.45, 0.67), iri, smoothstep(-0.85, -0.05, s1));
  metal = mix(metal, vec3(1.0), smoothstep(0.25, 0.9, s1));
  metal += vec3(exp(-(e - 2.1) * (e - 2.1) / 0.8) * 0.6);                 // hot line along the outer tube
  metal -= vec3(0.16, 0.18, 0.10) * exp(-(e - 4.5) * (e - 4.5) / 0.6) * smoothstep(0.0, 0.8, s2);
  col = mix(col, clamp(metal, 0.0, 1.0), smoothstep(6.2, 4.9, e) * 0.9);
  col = mix(col, iri * 0.74, exp(-(e - 7.6) * (e - 7.6) / 1.2) * 0.30);     // coloured shade in the gap
  vec3 inner = mix(iri, vec3(1.0), 0.55 + 0.45 * smoothstep(-0.3, 0.7, s2));
  col = mix(col, inner, exp(-(e - 10.6) * (e - 10.6) / 1.3) * 0.90);        // inner tube
  col = mix(col, iri * 0.78, exp(-(e - 13.0) * (e - 13.0) / 1.1) * 0.24);
  col = mix(col, vec3(1.0, 0.95, 0.99), step(12.0, e) * exp(-max(e - 14.0, 0.0) / 8.0) * 0.20);
  float star = pow(max(sin(p.x * 0.017 + p.y * 0.006 + g.y * 1.7), 0.0), 48.0);
  col += vec3(1.0, 0.97, 1.0) * star * exp(-e / 8.0) * (0.35 + 0.65 * max(-g.y, 0.0)) * 0.95;
  // wet gloss: long white reflections sliding along the tubes, a soft bloom just inside
  float gloss = pow(0.5 + 0.5 * sin(p.x * 0.0085 - p.y * 0.012 + g.x * 2.3 - g.y), 5.0);
  col = mix(col, vec3(1.0), gloss * (exp(-(e - 2.4) * (e - 2.4) / 3.0) * 0.75 + exp(-(e - 8.0) * (e - 8.0) / 14.0) * 0.40));
  col = mix(col, vec3(1.0, 0.94, 0.98), exp(-(e - 17.0) * (e - 17.0) / 30.0) * 0.16);
  return clamp(col, 0.0, 1.0);
}
// bright bloom where the glass turns the corner, and a four-point star on the two lit corners
float star4(vec2 q, float len) {
  q = abs(q);
  return exp(-q.x * q.x / 1.3 - q.y / len) + exp(-q.y * q.y / 1.3 - q.x / len) + exp(-dot(q, q) / 7.0);
}
vec3 crystalGlints(vec3 col, vec2 p, vec2 c, vec2 h, float r, float e) {
  if (min(h.x, h.y) < 40.0) return col;
  vec2 d = p - c, q = abs(d) - (h - r);
  float corner = step(0.0, q.x) * step(0.0, q.y);
  float lit = d.x * d.y > 0.0 ? 1.0 : 0.55;                   // top left and bottom right shine most
  col = mix(col, vec3(1.0), corner * lit * exp(-(e - 4.0) * (e - 4.0) / 28.0) * 0.55);
  float off = r * 0.2929 + 2.5;
  float s = star4(d + h - vec2(off), 7.0) + star4(d - h + vec2(off), 6.0) * 0.8 + star4(d - vec2(h.x * 0.46, -h.y + 2.5), 5.0) * 0.55;
  return clamp(col + vec3(1.0, 0.96, 1.0) * s, 0.0, 1.0);
}
`;

export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uStep;   // one texel of the target along the blur axis
uniform vec2 uSize;   // target size
uniform float uSrcLod;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = vec3(0.0);
  float sum = 0.0;
  for (int i = -10; i <= 10; i++) {
    float w = exp(-float(i * i) / 24.0);
    c += textureLod(uSrc, uv + uStep * float(i), uSrcLod).rgb * w;
    sum += w;
  }
  o = vec4(c / sum, 1.0);
}`;

export const GLASS = `#version 300 es
precision highp float;
uniform sampler2D uSky;   // arkaplan görseli (mipmap'li)
uniform vec2 uView;       // görsel eşlemesinin dayandığı görünüm boyutu (css px; mobilde adres çubuğuna karşı sabit)
uniform vec4 uImg;        // ekran uv → görsel uv: (ölçek x, ölçek y, kayma x, kayma y) (cover + odak)
uniform float uLod;       // buzlanma LOD'una eklenen, görsel çözünürlüğüne göre düzeltme
uniform float uBgLod;     // arkaplanın kendi LOD'u (küçültme kaynaklı)
uniform vec2 uRes;        // tuval (cihaz px)
uniform float uDpr;
uniform float uTime;
uniform vec2 uLight;      // ışık (css px)
uniform int uCount;
uniform vec4 uRect[${MAX_SLABS}];   // x, y, w, h (css px, sol üst köken)
uniform vec4 uShape[${MAX_SLABS}];  // yarıçap, kenar genişliği, buzlanma LOD, süt
uniform vec4 uOpt[${MAX_SLABS}];    // kalınlık, gölge, kenar parlaklığı, yanardöner
uniform vec4 uMap[${MAX_SLABS}];    // sihirli pencere: levhanın içine sahnenin hangi bölgesi çizilecek (x,y,w,h css px; w=0 → doğrudan arka)
uniform vec4 uClip[${MAX_SLABS}];   // kaydırma kabı sınırı (x0, y0, x1, y1)
uniform vec4 uTurn;       // x: ilerleme 0..1, y: genlik, z: yön
out vec4 o;

float sdRound(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec3 skyAt(vec2 css, float lod) {
  vec2 iuv = (css / uView) * uImg.xy + uImg.zw;
  return textureLod(uSky, clamp(iuv, 0.0005, 0.9995), lod).rgb;
}
float ang0(vec2 p, vec2 c) { return atan(p.y - c.y, p.x - c.x); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
${LIQUID}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec3 col = skyAt(p, uBgLod);
  vec2 L2 = normalize(uLight - p + 0.001);

  for (int i = 0; i < ${MAX_SLABS}; i++) {
    if (i >= uCount) break;
    vec4 R = uRect[i]; vec4 S = uShape[i]; vec4 O = uOpt[i]; vec4 M = uMap[i]; vec4 K = uClip[i];
    if (p.x < K.x || p.y < K.y || p.x > K.z || p.y > K.w) continue;
    vec2 c = R.xy + R.zw * 0.5, h = R.zw * 0.5;
    float r = min(S.x, min(h.x, h.y));
    float d = sdRound(p, c, h, r);

    // yere düşen yumuşak gölge + gölgede ışık toplayan pembe kostik
    if (O.y > 0.0 && d > 0.0) {
      float ds = sdRound(p - vec2(0.0, 18.0), c, h, r);
      float sh = (1.0 - smoothstep(-12.0, 46.0, ds)) * O.y;
      col = mix(col, col * vec3(0.78, 0.58, 0.76), sh * 0.55);
      float ca = exp(-pow((ds - 6.0) / 7.0, 2.0)) * O.y;
      col += vec3(1.0, 0.72, 0.86) * ca * 0.10;
    }
    if (d > 0.8) continue;

    float e = max(-d, 0.0);
    float B = S.y;
    float tt = clamp(e / B, 0.0, 1.0);
    // gradyan (dışa doğru)
    vec2 eps = vec2(0.75, 0.0);
    vec2 g = vec2(sdRound(p + eps.xy, c, h, r) - sdRound(p - eps.xy, c, h, r), sdRound(p + eps.yx, c, h, r) - sdRound(p - eps.yx, c, h, r));
    g = length(g) > 0.01 ? normalize(g) : vec2(0.0, -1.0);   // middle axis: no direction (was a black line on some GPUs)
    // çeyrek daire kenar profili → eğim
    float u = 1.0 - tt;
    float slope = clamp(u / sqrt(max(1.0 - u * u, 0.0004)), 0.0, 7.0);
    vec3 N = normalize(vec3(g * slope, 1.0));
    float thick = O.x;

    // real thick crystal: the picture bends only on the rounded edge (the face stays still)
    vec2 bendE = M.z > 0.0 ? vec2(0.0) : -g * lensK(e, B) * thick * 1.8;
    vec2 offR = bendE, offG = bendE, offB = bendE, mag = vec2(0.0);
    vec2 base = p;
    if (M.z > 0.0) base = M.xy + (p - R.xy) * (M.zw / R.zw);
    float sm = smoothstep(0.0, 1.0, tt);
    float lod = uBgLod + S.z * sm + uLod * min(S.z, 1.0) * sm;
    vec3 refr = vec3(skyAt(base + offR + mag, lod).r, skyAt(base + offG + mag, lod).g, skyAt(base + offB + mag, lod).b);

    if (M.z <= 0.0) refr = mix(refr, liquidBody(((base + bendE) / uView) * uImg.xy + uImg.zw, 0.75, 0.44), smoothstep(B * 0.35, B * 1.1, e));
    if (M.z > 0.0) { refr = mix(vec3(dot(refr, vec3(0.333))), refr, 1.3); refr = (refr - 0.5) * 1.14 + 0.47; }
    // süt beyazı okunurluk katmanı (kenarda berrak, içte buzlu)
    float milk = S.w * 0.82 * smoothstep(0.15, 1.0, tt);
    vec3 glass = mix(refr * vec3(1.02, 0.98, 1.03), vec3(1.0, 0.965, 0.985), milk);
    glass += vec3(0.04, 0.02, 0.05) * (1.0 - milk);

    glass = liquidLight(glass, g, e, B * 1.25);
    if (M.z <= 0.0) glass = crystalFrame(glass, p - c, g, e * 0.85);
    // sayfa çevirme: cam sayfa boyunca kayan ışık bandı
    float tu = (p.x - R.x) / R.z;
    float tb = uTurn.z > 0.0 ? tu : 1.0 - tu;
    glass += vec3(1.0, 0.9, 0.98) * exp(-pow((tb - uTurn.x) / 0.07, 2.0)) * uTurn.y * step(B, e) * 0.35;

    float cov = smoothstep(0.8, -0.6, d);
    col = mix(col, glass, cov);
  }
  // çok hafif film greni (banding'i önler)
  col += (hash(p + fract(uTime)) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`;

// One quad per page box (scissored, so any number of boxes stays cheap): a thick clear crystal slab that
// really bends the picture behind it - strong lens along the bevel, gentle magnification inside. No colour splitting.
export const BOX = `#version 300 es
precision highp float;
uniform sampler2D uSky;
uniform vec2 uView;
uniform vec4 uImg;
uniform float uBgLod;
uniform vec2 uRes;
uniform float uDpr;
uniform vec4 uBox;     // x, y, w, h (css px)
uniform float uRad;
uniform vec3 uCut;     // page turn: pane drawn only where dot(p, uCut.xy) <= uCut.z (0 = whole)
out vec4 o;
float sdRound(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec3 bg(vec2 css, float lod) {
  return textureLod(uSky, clamp((css / uView) * uImg.xy + uImg.zw, 0.0005, 0.9995), lod).rgb;
}
${LIQUID}void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 h = uBox.zw * 0.5, c = uBox.xy + h;
  if (dot(p, uCut.xy) > uCut.z) discard;
  float r = min(uRad, min(h.x, h.y));
  float d = sdRound(p, c, h, r);
  if (d > 0.7) discard;
  float e = max(-d, 0.0);
  // Liquid glass: a thick rounded edge pulls the picture in from inside like a drop of water; the face is a
  // soft, vivid lens over it (anchored to the screen picture, so nothing swims while scrolling). No colour splitting.
  float B = min(36.0, min(h.x, h.y) * 0.62);
  float lr = min(max(r, B), min(h.x, h.y));
  vec2 q = vec2(0.75, 0.0);
  vec2 g = vec2(sdRound(p + q.xy, c, h, lr) - sdRound(p - q.xy, c, h, lr), sdRound(p + q.yx, c, h, lr) - sdRound(p - q.yx, c, h, lr));
  g = length(g) > 0.01 ? normalize(g) : vec2(0.0, -1.0);
  vec2 at = p - g * lensK(e, B) * B * 1.7;
  vec2 uv = (at / uView) * uImg.xy + uImg.zw;
  float body = smoothstep(B * 0.2, B * 1.05, e);
  vec3 clear = mix(bg(at, uBgLod + 0.8), liquidBody(uv, 0.70, 0.18), 0.35);
  vec3 col = mix(clear, mix(liquidBody(uv, 0.78, 0.36), vec3(0.99, 0.91, 0.94), 0.27), body);
  col = liquidLight(col, g, e, B);
  float fk = clamp(min(h.x, h.y) / 62.0, 0.55, 1.4);
  col = crystalFrame(col, p - c, g, e / fk);
  col = crystalGlints(col, p, c, h, r, e);
  float a = smoothstep(0.7, -0.5, d);
  o = vec4(col * a, a);
}`;
