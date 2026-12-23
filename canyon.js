/* The canyon: one procedurally generated, flat-shaded mesh. All lighting is baked into
   vertex colours at startup, so each frame is only a couple of draw calls. */
window.Canyon = (() => {
  const RIM = 64;
  const STRATA = ['#3a1150','#5b1a5c','#7d2566','#a93673','#8f2d6c','#c9527f','#e87ba6','#d4628f','#f59dbd','#ffc0d4','#f2a3c4','#ffd9e4'];
  // [scroll progress, sky top, sky middle, horizon and fog, tint on the rock]
  const DAY = [
    [0,   '#1d3fc4','#6f86f2','#ffc4dd','#ffffff'],
    [.5,  '#3231a4','#a870d8','#ffa3b8','#ffe6ea'],
    [.8,  '#241a72','#7a3f9c','#f27e9d','#d6b2e0'],
    [1,   '#0d0a38','#2c1a63','#8a3f8c','#8f7fd0'],
  ];

  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const smooth = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  const center = z => 17 * Math.sin(z * .016) + 8 * Math.sin(z * .037 + 1);

  function height(u, z) {
    const side = u < 0 ? 40 : 0;
    const d = Math.abs(u) + (noise(z * .055 + side, side) - .5) * 26 + (noise(z * .2, u * .12 + side) - .5) * 9;
    const t = Math.max(0, (d - 6) / 44);
    if (t >= 1) return RIM + (noise(u * .04, z * .04) - .5) * 14 + noise(u * .15, z * .15) * 3;
    const s = t * 6, f = Math.floor(s);           // six terraces between river and rim
    return RIM * (f + smooth(.42, .95, s - f)) / 6 + (noise(u * .3, z * .3) - .5) * 2.2 * t;
  }

  function terrain() {
    const U = []; for (let i = -46; i <= 46; i++) { const a = Math.abs(i) / 46; U.push(Math.sign(i) * (a * 62 + a ** 4 * 170)); }
    const rows = 190, z0 = 60, dz = 2.75, P = [];
    for (let r = 0; r <= rows; r++) {
      const z = z0 - r * dz, c = center(z);
      P.push(U.map((u, i) => {
        const j = (hash(i, r) - .5) * .9;
        return [c + u + j, height(u, z), z + j];
      }));
    }
    const n = rows * (U.length - 1) * 2, pos = new Float32Array(n * 9), col = new Float32Array(n * 9);
    const bands = STRATA.map(h => new THREE.Color(h)), light = [-.5, .72, .48];
    let k = 0;
    const tri = (a, b, c) => {
      const e = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], f = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      let nx = e[1]*f[2]-e[2]*f[1], ny = e[2]*f[0]-e[0]*f[2], nz = e[0]*f[1]-e[1]*f[0];
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const y = (a[1] + b[1] + c[1]) / 3;
      const lit = Math.max(0, nx*light[0] + ny*light[1] + nz*light[2]);
      const warp = (noise(a[2] * .03, a[0] * .03) - .5) * 7;
      const band = bands[Math.max(0, Math.min(11, Math.floor((y + warp) / RIM * 11.4)))];
      const shade = (.42 + .74 * lit) * (.62 + .38 * smooth(0, RIM, y)) * (.93 + .14 * hash(a[0], a[2]));
      for (const p of [a, b, c]) {
        pos.set(p, k);
        col[k] = band.r * shade; col[k+1] = band.g * shade; col[k+2] = band.b * (shade * .9 + .1);
        k += 3;
      }
    };
    for (let r = 0; r < rows; r++) for (let i = 0; i < U.length - 1; i++) {
      const a = P[r][i], b = P[r][i+1], c = P[r+1][i], d = P[r+1][i+1];
      if ((i + r) % 2) { tri(a, b, c); tri(b, d, c); } else { tri(a, b, d); tri(a, d, c); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
  }

  function river() {
    const pos = [], col = [], A = new THREE.Color('#ffd6e8'), B = new THREE.Color('#8fa2ff'), q = new THREE.Color();
    for (let r = 0; r < 180; r++) for (let i = -8; i < 8; i++) {
      const z = 60 - r * 2.9, w = 2.2, z2 = z - 2.9, a = center(z) + i * w, b = center(z2) + i * w;
      [[a,z,a+w,z,b,z2],[a+w,z,b+w,z2,b,z2]].forEach((t, s) => {
        q.copy(A).lerp(B, hash(i * 3 + s, r));
        for (let v = 0; v < 6; v += 2) { pos.push(t[v], 1.5, t[v+1]); col.push(q.r, q.g, q.b); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }

  function create(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, .5, 520);
    scene.fog = new THREE.Fog('#ffc4dd', 60, 400);
    const land = terrain(), water = river();
    scene.add(land, water);
    const a = new THREE.Color(), b = new THREE.Color();
    const mix = (i, p) => {
      let k = 0; while (k < DAY.length - 2 && p > DAY[k+1][0]) k++;
      const t = Math.min(1, Math.max(0, (p - DAY[k][0]) / (DAY[k+1][0] - DAY[k][0])));
      return a.set(DAY[k][i]).lerp(b.set(DAY[k+1][i]), t);
    };
    const lerp = (x, y, t) => x + (y - x) * t;
    return {
      resize(w, h) {
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
        renderer.setSize(w, h, false);
        cam.aspect = w / h; cam.fov = w < h ? 74 : 58; cam.updateProjectionMatrix();
      },
      /* p: page progress 0 to 1. mx,my: pointer -1 to 1. up: 0 to 1, tilts to the sky for the game. */
      render(p, mx, my, up) {
        const root = document.documentElement.style;
        ['a', 'b', 'c'].forEach((n, i) => root.setProperty('--sky-' + n, '#' + mix(i + 1, p).getHexString()));
        scene.fog.color.copy(mix(3, p));
        land.material.color.copy(mix(4, p)); water.material.color.copy(a).lerp(b.set('#ffffff'), .45);
        const drop = smooth(0, 1, p), z = lerp(46, -190, p), y = lerp(88, 13, drop);
        cam.position.set(center(z) + mx * 3.5, y - my * 2, z);
        const ahead = 70, zz = z - ahead;
        cam.lookAt(lerp(center(zz), center(z), .25) + mx * 7, y - lerp(11, -3, drop) + up * 30, zz);
        renderer.render(scene, cam);
      },
      get triangles() { return renderer.info.render.triangles; },
    };
  }
  return { create };
})();
