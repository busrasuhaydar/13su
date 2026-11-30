// Kristal defter shader'ları (WebGL2).
// Arkaplan: public/arkaplan.webp (masalsı şato manzarası) tek doku olarak yüklenir, "cover" ile ekrana oturur; mipmap → buzlu cam bulanıklığı için ücretsiz LOD.
// GLASS: tam çözünürlükte, DOM'dan ölçülen cam levhaların (kapak, sayfalar, cilt, dok) fiziksel görünümü:
//    yuvarlatılmış kalın kenar profili, Snell kırılması (RGB ayrı kırılma indisi = dağılma), Fresnel, speküler,
//    inci yanardönerliği, buzlanma (mip LOD), süt beyazı okunurluk katmanı, iç kostik çizgi, yere düşen gölge.

export const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const MAX_SLABS = 8;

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
    vec2 bendE = M.z > 0.0 ? vec2(0.0) : -g * u * u * u * thick * 1.9;
    vec2 offR = bendE, offG = bendE, offB = bendE, mag = vec2(0.0);
    vec2 base = p;
    if (M.z > 0.0) base = M.xy + (p - R.xy) * (M.zw / R.zw);
    float sm = smoothstep(0.0, 1.0, tt);
    float lod = uBgLod + S.z * sm + uLod * min(S.z, 1.0) * sm;
    vec3 refr = vec3(skyAt(base + offR + mag, lod).r, skyAt(base + offG + mag, lod).g, skyAt(base + offB + mag, lod).b);

    if (M.z > 0.0) { refr = mix(vec3(dot(refr, vec3(0.333))), refr, 1.3); refr = (refr - 0.5) * 1.14 + 0.47; }
    // süt beyazı okunurluk katmanı (kenarda berrak, içte buzlu)
    float milk = S.w * 0.82 * smoothstep(0.15, 1.0, tt);
    vec3 glass = mix(refr * vec3(1.02, 0.98, 1.03), vec3(1.0, 0.965, 0.985), milk);
    glass += vec3(0.04, 0.02, 0.05) * (1.0 - milk);

    // ışık: speküler (kenar profili üzerinde) + Fresnel + inci yanardönerlik
    vec3 Lv = normalize(vec3(uLight - p, 260.0));
    vec3 H = normalize(Lv + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 70.0) * (1.0 - N.z) * 4.0;
    float fres = pow(1.0 - N.z, 2.2);
    glass += (vec3(1.0) * spec + vec3(1.0) * fres * 0.7) * O.z;
    // geniş yüzey parlaması (ışığa göre)
    float sheen = pow(max(0.0, 1.0 - length(p - uLight) / max(R.z, R.w) * 0.9), 2.0);
    glass += vec3(1.0, 0.97, 1.0) * sheen * 0.025 * O.z;
    // iç kostik çizgisi (kenar profili bittiği yerde) ve keskin dış kenar
    glass += vec3(1.0, 0.96, 1.0) * exp(-pow((e - B) / 1.1, 2.0)) * 0.22 * O.z;
    float side = dot(g, L2);
    glass = mix(glass, side > 0.0 ? vec3(1.0) : glass * 1.03 + vec3(0.05, 0.04, 0.06), exp(-pow(e / 0.9, 2.0)) * (0.55 + 0.35 * abs(side)));
    // bright chrome rim (no dark outline on any side)
    glass = mix(glass, max(glass, vec3(0.93, 0.92, 0.97)), exp(-pow(e / 3.2, 2.0)) * 0.85);
    // chrome depth: a dark reflection behind the bright lip, then a second polished line where the slab ends
    glass *= 1.0 - 0.34 * exp(-pow((e - 5.2) / 1.5, 2.0)) * O.z;
    glass += vec3(0.30) * exp(-pow((e - 8.4) / 1.2, 2.0)) * O.z * (0.55 + 0.45 * sin(dot(g, vec2(3.1, -4.2)) + (p.x + p.y) * 0.012));
    glass *= 1.0 - 0.16 * exp(-pow((e - B * 0.82) / 2.4, 2.0)) * O.z;
    // kenar boyunca gezinen pırıltılar
    float ang = atan(p.y - c.y, p.x - c.x);
    float glint = pow(max(0.0, sin(ang * 3.0 - uTime * 0.45 + float(i))), 60.0) * exp(-e / 3.0);
    glass += vec3(1.0, 0.95, 1.0) * glint * 0.9 * O.z;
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
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 h = uBox.zw * 0.5, c = uBox.xy + h;
  if (dot(p, uCut.xy) > uCut.z) discard;
  float r = min(uRad, min(h.x, h.y));
  float d = sdRound(p, c, h, r);
  if (d > 0.7) discard;
  float e = max(-d, 0.0);
  // Crystal clear: the face shows the picture exactly where it is (nothing swims while scrolling),
  // the thick rounded bevel really bends it.
  float B = min(34.0, min(h.x, h.y) * 0.58);
  float lr = min(max(r, B), min(h.x, h.y));
  vec2 q = vec2(0.75, 0.0);
  vec2 g = vec2(sdRound(p + q.xy, c, h, lr) - sdRound(p - q.xy, c, h, lr), sdRound(p + q.yx, c, h, lr) - sdRound(p - q.yx, c, h, lr));
  g = length(g) > 0.01 ? normalize(g) : vec2(0.0, -1.0);
  float u = 1.0 - clamp(e / B, 0.0, 1.0);
  float slope = u / sqrt(max(1.0 - u * u, 0.02));
  vec3 N = normalize(vec3(g * slope, 1.0));
  vec3 ray = refract(vec3(0.0, 0.0, -1.0), N, 1.0 / 1.52);
  vec2 bend = ray.xy / max(-ray.z, 0.25) * B * 2.4;
  vec3 col = bg(p + bend, uBgLod);
  col = (col - 0.5) * (1.0 + 0.07 * u) + 0.5 + 0.015 * u;
  float F = clamp(0.04 + 0.96 * pow(max(1.0 - N.z, 0.0), 4.0), 0.0, 1.0);
  col = mix(col, bg(p - bend * 1.6, uBgLod + 4.0) * 0.45 + 0.58, F * 0.85);
  col *= 1.0 - 0.13 * exp(-(e - B * 0.3) * (e - B * 0.3) / 4.8);
  col += vec3(0.13) * exp(-(e - B) * (e - B) / 1.7);
  vec3 H1 = normalize(normalize(vec3(-0.55, -0.72, 0.55)) + vec3(0.0, 0.0, 1.0));
  vec3 H2 = normalize(normalize(vec3(0.62, 0.68, 0.42)) + vec3(0.0, 0.0, 1.0));
  col += vec3(1.0) * (pow(max(dot(N, H1), 0.0), 55.0) + pow(max(dot(N, H2), 0.0), 80.0) * 0.8) * max(1.0 - N.z, 0.0) * 1.6;
  // reading depth: behind the words the picture rests very slightly out of focus and a touch brighter (still see-through,
  // smooth 8-point blur, never a white face); the thick rim keeps its sharp refraction
  float k = smoothstep(B * 0.45, B * 1.25, e);
  if (k > 0.0) {
    vec3 soft = bg(p, uBgLod + 1.05) * 0.2;
    for (int i = 0; i < 8; i++) {
      float t = float(i) * 0.785398;
      soft += bg(p + vec2(cos(t), sin(t)) * (i % 2 == 0 ? 9.0 : 5.0), uBgLod + 1.05) * 0.1;
    }
    col = mix(col, mix(soft, vec3(1.0, 0.975, 0.99), 0.15), k);
    col = mix(col, mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 1.16), k);
  }
  // polished chrome rim: liquid-metal bands (sharp dark / bright changes) with a hot highlight and a shadow line behind it
  float lw = clamp(min(h.x, h.y) * 0.09, 2.4, 6.4);
  float turn = g.x * 3.1 - g.y * 4.2 + p.x * 0.017 + p.y * 0.023;
  float s1 = sin(turn), s2 = sin(turn * 2.3 + 1.7);
  vec3 metal = mix(vec3(0.24, 0.25, 0.40), vec3(0.88, 0.91, 1.0), smoothstep(-0.30, 0.18, s1));
  metal = mix(metal, vec3(0.50, 0.46, 0.68), smoothstep(0.45, 0.9, s2) * 0.55);
  metal += vec3(pow(max(s1, 0.0), 7.0) * 0.5);
  metal *= mix(vec3(1.0), vec3(1.07, 0.93, 1.02), max(-g.x, 0.0));
  metal *= mix(vec3(1.0), vec3(0.93, 1.03, 1.08), max(g.x, 0.0));
  metal += vec3(0.55) * exp(-(e - lw * 0.35) * (e - lw * 0.35) / 0.55);
  col = mix(col, clamp(metal, 0.0, 1.0), smoothstep(lw + 0.5, lw - 0.5, e) * 0.94);
  col *= 1.0 - 0.28 * exp(-(e - lw - 1.0) * (e - lw - 1.0) / 0.8);
  col += vec3(0.34) * exp(-(e - lw - 2.8) * (e - lw - 2.8) / 0.9);
  float a = smoothstep(0.7, -0.5, d);
  o = vec4(col * a, a);
}`;
