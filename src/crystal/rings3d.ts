// A real 3D chrome binding ring (three.js), used by both notebooks: a round wire loop arching over the spine,
// seen almost edge-on, its ends curling down into punched holes. Physically based polished chrome
// (metalness 1, clear coat) mirrors a photo studio: soft boxes, strip lights and a dark horizon, tinted pearl
// pink-lilac. Rendered once at 2x and scaled down (super-sampled), then reused as a picture.
import * as THREE from 'three';

/** size of the picture in world units; the loop is centred in it */
export const RING_BOX = { w: 152, h: 76 };

/** the studio the chrome mirrors: crisp lights and dark bands are what make metal read as chrome */
function studio() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 p; void main(){
      float y = p.y, a = atan(p.x, p.z);
      vec3 c = vec3(.10,.08,.10);                                    // dark floor
      c = mix(c, vec3(.95,.82,.80), smoothstep(-.6,-.25,y));        // pearl bounce with a warm hint (the warm lower edge of the photo ring)
      c = mix(c, vec3(.012,.008,.016), smoothstep(-.10,-.035,y));    // a thin, very dark horizon line
      c = mix(c, vec3(.03,.02,.04), 1. - smoothstep(.0,.05,y) - (1. - smoothstep(-.1,-.035,y)));
      c = mix(c, vec3(.95,.84,.95), smoothstep(.04,.12,y));          // pearl pink-lilac walls
      c = mix(c, vec3(.55,.52,.68), smoothstep(.22,.42,y));          // a cooler mid band
      c = mix(c, vec3(1.9,1.85,1.95), smoothstep(.55,.85,y));        // bright ceiling
      c *= .7 + .3 * smoothstep(-.2, .9, cos(a * 3.0 + .6));         // studio falloff around the room
      gl_FragColor = vec4(c, 1.);
    }`,
  })));
  // soft boxes: rounded rectangles of light, brighter in the middle like real diffusers
  const box = (x: number, y: number, z: number, w: number, h: number, color: number, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 c; varying vec2 u; void main(){
        vec2 d = abs(u - .5) * 2.;
        float e = 1. - smoothstep(.78, 1., max(d.x, d.y));
        gl_FragColor = vec4(c * e * (.82 + .18 * (1. - dot(d, d) * .5)), 1.);
      }`,
    }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(-38, 58, 46, 52, 26, 0xffffff, 9);     // key light, top left
  box(58, 26, 34, 10, 66, 0xffe1ef, 6);      // pink strip, right
  box(-66, 8, 18, 7, 56, 0xdfe4ff, 5);       // cool lilac strip, left
  box(8, 14, 84, 80, 3.2, 0xffffff, 5);      // thin line light in front: the sharp highlight along the wire
  box(30, -30, 60, 60, 14, 0xffe6c8, 3);    // warm gold bounce: the lower edge glow of the photo ring   // warm bounce under the loop
  box(0, 90, -20, 90, 30, 0xffffff, 3);      // overhead
  return s;
}

/** dark punched hole: deeper in the middle, lighter at the cut edge */
function holeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, f = g.createRadialGradient(64, 70, 4, 64, 64, 64);
  f.addColorStop(0, 'rgba(14,4,18,1)'); f.addColorStop(.7, 'rgba(34,12,40,.92)'); f.addColorStop(1, 'rgba(60,24,70,0)');
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function renderRing(scale = 5): HTMLCanvasElement {
  const SS = 2; // super-sampling: rendered twice as large, scaled down for clean edges and fine highlights
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(RING_BOX.w * scale * SS, RING_BOX.h * scale * SS, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = studio();
  const env = pmrem.fromScene(room, 0.002);
  const scene = new THREE.Scene();
  scene.environment = env.texture;
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xf7f1fa, metalness: 1, roughness: 0.035, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.35,
  });
  const holeTex = holeTexture();
  const dark = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false });

  // the loop lies across the spine and comes out towards the viewer (seen almost edge-on, like the photo ring):
  // a thick band whose middle bows slightly up and whose ends curl down into the holes
  const R = 44, TUBE = 10.5, TILT = Math.PI / 2 - 0.32, END = 0.14, Y0 = -8;
  const loop = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(R, TUBE, 64, 260, Math.PI + END * 2), chrome);
  torus.rotation.z = -END;
  loop.add(torus);
  loop.rotation.x = TILT;
  loop.position.set(0, Y0, 0);
  scene.add(loop);
  // punched holes behind the wire ends,
  // so the loop reads as threaded through the page
  for (const side of [-1, 1]) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(TUBE * 1.35, 64), dark);
    hole.position.set(side * R, Y0 - 3, -40); hole.scale.set(0.9, 0.42, 1);
    scene.add(hole);
  }
  const cam = new THREE.OrthographicCamera(-RING_BOX.w / 2, RING_BOX.w / 2, RING_BOX.h / 2, -RING_BOX.h / 2, 1, 600);
  cam.position.set(0, 0, 300);
  renderer.render(scene, cam);

  const out = document.createElement('canvas');
  out.width = RING_BOX.w * scale; out.height = RING_BOX.h * scale;
  const g = out.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const src = renderer.domElement;
  // two shadows on the page: a tight contact shadow and a wide soft one, like a real metal loop on glass
  g.save(); g.shadowColor = 'rgba(40,10,50,.30)'; g.shadowBlur = 8 * scale; g.shadowOffsetY = 6 * scale;
  g.drawImage(src, 0, 0, out.width, out.height); g.restore();
  g.save(); g.globalCompositeOperation = 'destination-over'; g.shadowColor = 'rgba(30,6,40,.45)'; g.shadowBlur = 2 * scale; g.shadowOffsetY = 1.6 * scale;
  g.drawImage(src, 0, 0, out.width, out.height); g.restore();
  g.drawImage(src, 0, 0, out.width, out.height);

  env.dispose(); pmrem.dispose(); chrome.dispose(); dark.dispose(); holeTex.dispose();
  for (const s of [scene, room]) s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.material instanceof THREE.ShaderMaterial) o.material.dispose(); } });
  renderer.dispose(); renderer.forceContextLoss();
  return out;
}
