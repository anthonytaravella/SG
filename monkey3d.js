/* Spidermonkey Games mascot: a 3D spider monkey built from simple shapes with three.js (r128).
   He clings to a swinging vine with both hands and both feet (the limbs are solved every frame so they
   stay planted on the vine), his tail is a simulated rope, and he looks at the pointer.
   SM3D.create() builds the model, SM3D.stage() lights it, SM3D.mountHero() runs him on a canvas. */
(function (global) {
  'use strict';
  var SM3D = {}, PI = Math.PI, RV = 0.13;            // RV: vine radius

  SM3D.materials = function (T) {
    function col(c) { return new T.Color(c).convertSRGBToLinear(); }   // colours are written as they should look on screen
    function phys(c, rough, coat) {
      return new T.MeshPhysicalMaterial({ color: col(c), roughness: rough, metalness: 0, clearcoat: coat || 0, clearcoatRoughness: 0.3 });
    }
    return {
      fur: phys(0x5a3220, 0.62, 0.12),      // chocolate fur with a soft lighter edge
      tan: phys(0xeebb7c, 0.6, 0.1),      // face, belly, hands and feet
      cream: phys(0xf6dca6, 0.66, 0.05),             // cheek fluff
      pink: phys(0xee8f80, 0.55, 0.1),               // inside the ears
      blush: new T.MeshStandardMaterial({ color: col(0xea6a5e), roughness: 0.7, transparent: true, opacity: 0.7 }),
      eye: phys(0xffffff, 0.08, 1),
      iris: phys(0x8a4f1c, 0.12, 1),
      pupil: phys(0x070403, 0.05, 1),
      glint: new T.MeshBasicMaterial({ color: 0xffffff }),
      nose: phys(0x4a2416, 0.3, 0.7),
      vine: phys(0x8a5527, 0.76, 0.05),
      leaf: new T.MeshStandardMaterial({ color: col(0x3f9a4c), roughness: 0.55, side: T.DoubleSide, envMapIntensity: 0.5 })
    };
  };

  // Three looks for the same model. '3d' is the shaded one above; 'comic' is flat cel colour with ink outlines;
  // 'bw' is white with black ink, like the studio logo.
  SM3D.styleSets = function (T) {
    function col(c) { return new T.Color(c).convertSRGBToLinear(); }
    var ramp = new T.DataTexture(new Uint8Array([105, 255]), 2, 1, T.LuminanceFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
    var soft = new T.DataTexture(new Uint8Array([170, 255]), 2, 1, T.LuminanceFormat); soft.minFilter = soft.magFilter = T.NearestFilter; soft.needsUpdate = true;
    function toon(c, r) { return new T.MeshToonMaterial({ color: col(c), gradientMap: r || ramp }); }
    function flat(c, o) { o = o || {}; o.color = col(c); return new T.MeshBasicMaterial(o); }
    // comic-book shading for the black and white look: white paper where the light hits, printed dots as it turns
    // away, and solid ink in the deepest shadow. The dots are laid out on the screen, like a printed page.
    var cell = { value: 6 };
    function halftone(base) {
      return new T.ShaderMaterial({
        uniforms: { L: { value: new T.Vector3(-0.52, 0.6, 0.6).normalize() }, cell: cell, base: { value: base || 0 } },
        vertexShader: 'varying vec3 vN; void main(){ vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform vec3 L; uniform float cell; uniform float base; varying vec3 vN;',
          'void main(){',
          '  float d = dot(normalize(vN), L);',
          '  float shade = clamp(base + 1.0 - smoothstep(-0.5, 0.4, d), 0.0, 1.0);',
          '  vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / cell;',
          '  float r = sqrt(shade) * 0.55;',
          '  float dots = (1.0 - smoothstep(r - 0.08, r + 0.08, length(fract(q) - 0.5))) * step(0.04, shade);',
          '  float spot = 1.0 - smoothstep(-0.9, -0.82, d);',
          '  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.043), max(dots, spot)), 1.0);',
          '}'].join('\n')
      });
    }
    return {
      halftoneCell: cell,
      '3d': SM3D.materials(T),
      comic: {
        fur: toon(0x6a3a22), tan: toon(0xf4c281), cream: toon(0xfae3b0), pink: toon(0xf29486),
        blush: flat(0xf0705f, { transparent: true, opacity: 0.75 }), eye: flat(0xffffff), iris: flat(0x8a4f1c), pupil: flat(0x0b0705),
        glint: flat(0xffffff), nose: flat(0x2a140c), vine: toon(0xa8692f), leaf: flat(0x49b35c, { side: T.DoubleSide })
      },
      bw: {
        fur: halftone(), tan: halftone(), cream: halftone(), pink: halftone(0.4),
        blush: flat(0xffffff, { transparent: true, opacity: 0 }), eye: flat(0xffffff), iris: flat(0x0b0b0b), pupil: flat(0x0b0b0b),
        glint: flat(0xffffff), nose: flat(0x0b0b0b), vine: halftone(), leaf: flat(0xffffff, { side: T.DoubleSide })
      }
    };
  };
  // an outline: the same shape pushed out along its normals and drawn inside-out in one flat colour
  function hullMat(T, color, depthWrite, lift) {
    return new T.ShaderMaterial({
      uniforms: { c: { value: new T.Color(color) }, t: { value: 0.04 }, lift: { value: lift || 0 } }, side: T.BackSide, depthWrite: depthWrite,
      // lift nudges the outline toward the viewer so a limb resting on the body still gets its ink line
      vertexShader: 'uniform float t; uniform float lift; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz += normalize(normalMatrix * normal) * t; p.z += lift; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }'
    });
  }

  // ring-by-ring tube along a curve, thinner toward its end; fills arrays so it can be rebuilt every frame
  function tubeFill(T, curve, n, radial, r0, r1, pos, nor) {
    var fr = curve.computeFrenetFrames(n, false), P = new T.Vector3(), k = 0, i, j;
    for (i = 0; i <= n; i++) {
      var u = i / n, r = r0 + (r1 - r0) * u, N = fr.normals[i], B = fr.binormals[i];
      curve.getPointAt(u, P);
      for (j = 0; j <= radial; j++) {
        var v = j / radial * PI * 2, s = Math.sin(v), c = -Math.cos(v);
        var nx = c * N.x + s * B.x, ny = c * N.y + s * B.y, nz = c * N.z + s * B.z;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        pos[k] = P.x + r * nx; pos[k + 1] = P.y + r * ny; pos[k + 2] = P.z + r * nz; k += 3;
      }
    }
  }
  function tubeGeo(T, n, radial) {
    var count = (n + 1) * (radial + 1), idx = [], i, j, g = new T.BufferGeometry();
    for (i = 1; i <= n; i++) for (j = 1; j <= radial; j++) {
      var a = (radial + 1) * (i - 1) + (j - 1), b = (radial + 1) * i + (j - 1), c = (radial + 1) * i + j, d = (radial + 1) * (i - 1) + j;
      idx.push(a, b, d, b, c, d);
    }
    g.setIndex(idx);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(count * 3), 3));
    return g;
  }

  SM3D.create = function (T, M) {
    var root = new T.Group(), P = { root: root, M: M, limbs: {} };
    function ell(mat, r, sx, sy, sz, x, y, z, parent) {
      var m = new T.Mesh(new T.SphereGeometry(r, 40, 28), mat);
      m.scale.set(sx, sy, sz); m.position.set(x, y, z); (parent || root).add(m); return m;
    }
    function cone(mat, r, h, x, y, z, rx, rz, parent) {
      var m = new T.Mesh(new T.ConeGeometry(r, h, 14), mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); (parent || root).add(m); return m;
    }
    function seg(mat, L, r0, r1, bulge) {              // a limb segment hanging along -Y with a soft bulge
      var pts = [], n = 14, i;
      for (i = n; i >= 0; i--) { var t = i / n; pts.push(new T.Vector2(r0 + (r1 - r0) * t + bulge * Math.sin(PI * t), -L * t)); }
      var g = new T.Group(); g.add(new T.Mesh(new T.LatheGeometry(pts, 26), mat));
      g.add(new T.Mesh(new T.SphereGeometry(r0, 26, 18), mat));
      var e = new T.Mesh(new T.SphereGeometry(r1, 26, 18), mat); e.position.y = -L; g.add(e);
      root.add(g); return g;
    }
    function grip(s) {                                 // a hand or foot wrapped round the vine: finger rings about local Y, palm on +Z
      var g = new T.Group(), R = RV + 0.04 * s, tb = 0.052 * s, k;
      for (k = 0; k < 4; k++) {
        var m = new T.Mesh(new T.TorusGeometry(R, tb, 12, 30, PI * 1.45), M.tan);
        m.rotation.set(PI / 2, 0, 0.775 * PI); m.position.y = (k - 1.5) * 0.092 * s; g.add(m);
        var a = new T.Mesh(new T.SphereGeometry(tb, 12, 10), M.tan); a.position.set(R, 0, 0); m.add(a);
        var b = new T.Mesh(new T.SphereGeometry(tb, 12, 10), M.tan); b.position.set(R * Math.cos(PI * 1.45), R * Math.sin(PI * 1.45), 0); m.add(b);
      }
      ell(M.tan, 0.16 * s, 1.0, 1.2, 0.6, 0, 0, R + 0.05 * s, g);
      ell(M.tan, 0.06 * s, 1, 1.9, 1, 0.13 * s, 0.2 * s, R * 0.75, g).rotation.z = -0.5;   // thumb
      root.add(g); return g;
    }
    function limb(name, x, y, z, L1, L2, r, gs) {
      P.limbs[name] = { S: new T.Vector3(x, y, z), L1: L1, L2: L2, up: seg(M.fur, L1, r, r * 0.86, r * 0.12), lo: seg(M.fur, L2, r * 0.86, r * 0.74, r * 0.08), grip: grip(gs) };
    }

    // small body, big head
    ell(M.fur, 1, 0.5, 0.6, 0.45, 0, 0, 0);
    ell(M.tan, 1, 0.37, 0.5, 0.3, 0, 0, 0.22);

    var head = new T.Group(); head.position.set(0, 1.06, 0.1); root.add(head); P.head = head;
    ell(M.fur, 0.74, 1.08, 0.96, 0.95, 0, 0, 0, head);
    P.ears = [];
    [-1, 1].forEach(function (s) {
      var e = new T.Group(); e.position.set(s * 0.78, 0.1, -0.02); head.add(e); P.ears.push(e);
      ell(M.fur, 0.31, 1, 1, 0.34, 0, 0, 0, e);
      ell(M.pink, 0.22, 1, 1, 0.24, s * 0.02, 0, 0.075, e);
      ell(M.tan, 0.37, 1, 1.08, 0.4, s * 0.255, 0.08, 0.555, head);                       // face mask lobes
      ell(M.blush, 0.115, 1, 0.72, 0.25, s * 0.44, -0.15, 0.63, head);                    // rosy cheeks
      for (var j = 0; j < 3; j++)                                                         // cheek fluff
        ell(M.cream, 0.15 - j * 0.015, 1.9, 0.72, 0.7, s * (0.68 - j * 0.06), -0.06 - j * 0.16, 0.32 + j * 0.04, head).rotation.z = -s * (0.15 + j * 0.42);
    });
    ell(M.tan, 0.37, 1.24, 0.8, 0.6, 0, -0.25, 0.6, head);                                // muzzle
    P.eyes = []; P.pupils = [];
    [-1, 1].forEach(function (s) {
      var e = new T.Group(); e.position.set(s * 0.255, 0.1, 0.665); head.add(e); P.eyes.push(e);
      ell(M.eye, 0.2, 1, 1.08, 0.5, 0, 0, 0, e);
      var p = new T.Group(); p.position.set(0, 0, 0.06); e.add(p); P.pupils.push(p);
      ell(M.iris, 0.172, 1, 1.08, 0.36, 0, 0, 0, p);
      ell(M.pupil, 0.138, 1, 1.08, 0.3, 0, 0, 0.034, p);
      ell(M.glint, 0.055, 1, 1, 0.5, -0.062, 0.072, 0.074, p);
      ell(M.glint, 0.024, 1, 1, 0.5, 0.058, -0.064, 0.068, p);
    });
    ell(M.nose, 0.07, 1.3, 0.8, 0.7, 0, -0.1, 0.815, head);
    var smile = new T.Mesh(new T.TorusGeometry(0.16, 0.019, 10, 28, PI * 0.56), M.nose);
    smile.rotation.set(0.1, 0, PI + PI * 0.22); smile.position.set(0, -0.19, 0.83); head.add(smile);
    ell(M.fur, 0.12, 0.8, 1.9, 0.8, 0, 0.74, 0.12, head).rotation.x = 0.4;                // tuft
    ell(M.fur, 0.1, 0.8, 1.7, 0.8, -0.15, 0.7, 0.1, head).rotation.set(0.3, 0, 0.5);
    ell(M.fur, 0.1, 0.8, 1.7, 0.8, 0.15, 0.7, 0.1, head).rotation.set(0.3, 0, -0.5);

    // arms and legs, each ending in a hand or foot that wraps the vine
    limb('armA', 0.42, 0.36, 0.02, 0.64, 0.64, 0.135, 1);
    limb('armB', -0.42, 0.36, 0.02, 0.64, 0.64, 0.135, 1);
    limb('legA', 0.26, -0.44, 0.02, 0.62, 0.62, 0.165, 1.08);
    limb('legB', -0.26, -0.44, 0.02, 0.62, 0.62, 0.165, 1.08);

    // put one limb's hand or foot on the vine: g is a point on the vine's axis, v the vine's direction, pole the way the joint bends
    var n = new T.Vector3(), w = new T.Vector3(), d = new T.Vector3(), dir = new T.Vector3(), perp = new T.Vector3(), e = new T.Vector3(), t = new T.Vector3(), xx = new T.Vector3(), mat = new T.Matrix4(), DOWN = new T.Vector3(0, -1, 0);
    P.reach = function (l, g, v, pole) {
      n.copy(l.S).sub(g); n.addScaledVector(v, -n.dot(v)).normalize();
      w.copy(g).addScaledVector(n, RV + 0.1);
      d.copy(w).sub(l.S); var len = d.length(), max = l.L1 + l.L2 - 0.01;
      if (len > max) { d.multiplyScalar(max / len); len = max; w.copy(l.S).add(d); }
      dir.copy(d).divideScalar(len);
      var a = (l.L1 * l.L1 - l.L2 * l.L2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l.L1 * l.L1 - a * a));
      perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
      e.copy(l.S).addScaledVector(dir, a).addScaledVector(perp, h);
      l.up.position.copy(l.S); l.up.quaternion.setFromUnitVectors(DOWN, t.copy(e).sub(l.S).normalize());
      l.lo.position.copy(e); l.lo.quaternion.setFromUnitVectors(DOWN, t.copy(w).sub(e).normalize());
      l.grip.position.copy(g); xx.crossVectors(v, n).normalize(); mat.makeBasis(xx, v, n); l.grip.quaternion.setFromRotationMatrix(mat);
    };
    root.traverse(function (m) { if (m.isMesh && m.material !== M.blush) { m.castShadow = true; m.receiveShadow = true; } });
    return P;
  };

  // lights plus a tiny "photo studio" for reflections
  SM3D.stage = function (T, renderer, scene, opts) {
    opts = opts || {};
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = opts.exposure || 1.08;
    var env = new T.Scene();
    env.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: 0x222226, side: T.BackSide })));
    function panel(w, h, x, y, z, i) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    }
    panel(16, 10, 0, 14, 4, 3.4); panel(8, 12, -13, 3, 6, 1.8); panel(6, 12, 14, 2, 2, 2.2); panel(12, 4, 0, -12, 6, 0.6); panel(10, 8, 0, 2, 16, 0.9);
    var pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.03).texture; pm.dispose();
    var hemi = new T.HemisphereLight(0xfff4e6, 0x3a3540, 0.42); scene.add(hemi);
    var key = new T.DirectionalLight(0xfff1dc, 1.2); scene.add(key); scene.add(key.target);
    var rimA = new T.DirectionalLight(0xcfe0ff, 1.5); scene.add(rimA); scene.add(rimA.target);   // cool back light so dark fur has an edge
    var rimB = new T.DirectionalLight(0xffe2c4, 0.9); scene.add(rimB); scene.add(rimB.target);
    if (opts.shadow !== false) {
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
      key.castShadow = true; key.shadow.mapSize.set(opts.shadowSize || 1024, opts.shadowSize || 1024);
      var c = key.shadow.camera; c.left = -4.5; c.right = 4.5; c.top = 4.5; c.bottom = -4.5; c.near = 1; c.far = 30;
      key.shadow.bias = -0.0015; key.shadow.normalBias = 0.03; key.shadow.radius = 5;
    }
    return {
      comic: function (on) {     // flat, even light for the cel look; soft studio light for 3D
        hemi.intensity = on ? 0.45 : 0.42; hemi.groundColor.set(on ? 0xffffff : 0x3a3540); hemi.color.set(on ? 0xffffff : 0xfff4e6);
        key.intensity = on ? 0.55 : 1.2; key.color.set(on ? 0xffffff : 0xfff1dc); rimA.intensity = on ? 0 : 1.5; rimB.intensity = on ? 0 : 0.9;
        renderer.toneMapping = on ? T.NoToneMapping : T.ACESFilmicToneMapping; key.castShadow = !on && opts.shadow !== false;
      },
      aim: function (x, y, z) {
        key.position.set(x - 3.5, y + 5, z + 8); key.target.position.set(x, y, z);
        rimA.position.set(x + 6, y + 3, z - 6); rimA.target.position.set(x, y, z);
        rimB.position.set(x - 7, y + 1, z - 5); rimB.target.position.set(x, y, z);
      }
    };
  };

  function leafMesh(T, M, len) {                       // a pointed, slightly cupped leaf lying along +X from its stem
    var sh = new T.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(len * 0.45, len * 0.34, len, 0); sh.quadraticCurveTo(len * 0.45, -len * 0.34, 0, 0);
    var g = new T.ShapeGeometry(sh, 10), p = g.attributes.position, i;
    for (i = 0; i < p.count; i++) p.setZ(i, 0.25 * p.getY(i) * p.getY(i) / len - 0.1 * Math.sin(p.getX(i) / len * PI) * len);
    g.computeVertexNormals();
    var m = new T.Mesh(g, M.leaf); m.castShadow = true; return m;
  }

  SM3D.mountHero = function (T, canvas, opts) {
    opts = opts || {};
    var renderer = new T.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.5, 200);
    var SETS = SM3D.styleSets(T), M = SETS['3d'], lights = SM3D.stage(T, renderer, scene, { shadowSize: 1024 });
    var P = SM3D.create(T, M), side = -1;              // he sits on the left of the vine and looks into the page

    var LV = 7.5;                                      // from the pivot (far above the screen) down to where he holds on
    var anchor = new T.Group(); scene.add(anchor);
    var vine = new T.Mesh(new T.CylinderGeometry(RV, RV, 40 + LV + 2.6, 20), M.vine); vine.position.y = (40 - LV - 2.6) / 2; vine.castShadow = true; vine.receiveShadow = true; anchor.add(vine);
    var tipV = new T.Mesh(new T.SphereGeometry(RV, 20, 14), M.vine); tipV.scale.y = 2.2; tipV.position.y = -LV - 2.6; anchor.add(tipV);
    [[2.25, 1, 0.5, 0.62], [3.0, -1, -0.4, 0.5], [-1.75, 1, 0.3, 0.55], [-2.3, -1, -0.5, 0.46], [3.9, 1, 0.2, 0.5]].forEach(function (l) {
      var lf = leafMesh(T, M, l[3]), edge = new T.Mesh(lf.geometry, new T.MeshBasicMaterial({ color: 0x0b0b0b, side: T.DoubleSide, depthWrite: false }));
      edge.scale.setScalar(1.26); edge.position.set(-0.13 * l[3], 0, 0); edge.renderOrder = -1; edge.userData.hull = 1; lf.add(edge);
      lf.position.set(l[1] * RV * 0.9, -LV + l[0], 0.03); lf.rotation.set(0.3, l[1] > 0 ? -0.2 : PI + 0.2, l[2] * l[1]); anchor.add(lf);
    });
    var yawG = new T.Group(); yawG.position.y = -LV; anchor.add(yawG); yawG.add(P.root);
    var BASE = { x: side * 0.66, z: 0.2, ry: -side * 0.5, rz: side * 0.1 };

    // soft glow behind him so dark fur reads against a dark page
    var gc = document.createElement('canvas'); gc.width = gc.height = 128; var g2 = gc.getContext('2d'), gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,240,215,.55)'); gr.addColorStop(0.5, 'rgba(255,240,215,.16)'); gr.addColorStop(1, 'rgba(255,240,215,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
    var halo = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(gc), transparent: true, depthWrite: false, opacity: 0.5 }));
    halo.scale.set(7.5, 7.5, 1); halo.position.set(side * 0.7, 0.4, -1.6); halo.renderOrder = -1; anchor.add(halo); halo.position.y += -LV;

    // where each hand and foot holds the vine (height above the perch), and which way its elbow or knee bends
    var near = side < 0 ? 'A' : 'B', far = side < 0 ? 'B' : 'A';
    var HOLD = [
      { l: P.limbs['arm' + near], y: 0.78, pole: new T.Vector3(side * 0.6, -1, 0.5) },
      { l: P.limbs['arm' + far], y: 0.3, pole: new T.Vector3(0, -1, 0.9) },
      { l: P.limbs['leg' + near], y: -0.5, pole: new T.Vector3(side * 0.4, 0.9, 1) },
      { l: P.limbs['leg' + far], y: -0.9, pole: new T.Vector3(side * 0.2, 0.8, 1) }
    ];

    // tail: a rope of points that follows a resting curl but lags and swings
    var REST = [[0, -0.46, -0.34], [0.22, -0.95, -0.5], [0.62, -1.5, -0.5], [0.98, -2.1, -0.4], [1.12, -2.7, -0.26], [0.98, -3.14, -0.12], [0.64, -3.26, -0.02], [0.42, -3.04, 0.04], [0.54, -2.82, 0.06], [0.76, -2.9, 0.06]];
    var NT = 16, restL = [], tp = [], tprev = [], trest = [], tlen = [], i;
    var restCurve = new T.CatmullRomCurve3(REST.map(function (p) { return new T.Vector3(p[0] * side, p[1], p[2]); }));
    for (i = 0; i < NT; i++) { restL.push(restCurve.getPointAt(i / (NT - 1))); tp.push(new T.Vector3()); tprev.push(new T.Vector3()); trest.push(new T.Vector3()); }
    for (i = 1; i < NT; i++) tlen.push(restL[i].distanceTo(restL[i - 1]));
    var TS = 64, TR = 14, tgeo = tubeGeo(T, TS, TR), tail = new T.Mesh(tgeo, M.fur); tail.frustumCulled = false; tail.castShadow = true; scene.add(tail);
    var tailTip = new T.Mesh(new T.SphereGeometry(0.062, 14, 10), M.fur); scene.add(tailTip);
    var tailCurve = new T.CatmullRomCurve3(tp), tailInit = false;

    // tag every part with the material it uses, then give the solid ones an ink outline and a white sticker edge
    var ink = hullMat(T, 0x0b0b0b, true, 0.11), sticker = hullMat(T, 0xffffff, false), style = '3d', parts = [];
    scene.traverse(function (o) { if (o.isMesh && !o.userData.hull) for (var k in M) if (M[k] === o.material) { o.userData.mk = k; parts.push(o); } });
    parts.forEach(function (o) {
      if (!/^(fur|tan|cream|pink|eye|vine)$/.test(o.userData.mk)) return;
      var a = new T.Mesh(o.geometry, ink); a.userData.hull = 1; a.frustumCulled = false; o.add(a);
      var b = new T.Mesh(o.geometry, sticker); b.userData.hull = 1; b.frustumCulled = false; b.renderOrder = -2; o.add(b);
    });
    function setStyle(name) {
      style = SETS[name] ? name : '3d';
      var set = SETS[style], on = style !== '3d', k;
      scene.traverse(function (o) { if (o.isMesh) { if (o.userData.mk) o.material = set[o.userData.mk]; if (o.userData.hull) o.visible = on; } });
      halo.visible = !on; lights.comic(on);
      for (k in set) set[k].needsUpdate = true;
      wake();
    }

    // state: angles from straight down and their speeds
    var S = { th: 0.6, thv: 0, ph: 0.45, phv: 0, yaw: -1.2 * side, yawv: 0, look: 0, t: 0, happy: 0 };
    var G1 = 3.4, G2 = 9;
    function step(dt) {
      S.t += dt;
      var c1 = 0.9 + 6 * Math.max(0, Math.abs(S.th) - 0.1);
      var tha = -G1 * Math.sin(S.th) - c1 * S.thv + 0.066 * Math.sin(S.t * 1.84) + 0.012 * Math.sin(S.t * 0.6 + 1);
      S.thv += tha * dt; S.th += S.thv * dt;
      var ax = LV * (tha * Math.cos(S.th) - S.thv * S.thv * Math.sin(S.th)), ay = LV * (tha * Math.sin(S.th) + S.thv * S.thv * Math.cos(S.th));
      var pha = -G2 * Math.sin(S.ph) - (ax * Math.cos(S.ph) + ay * Math.sin(S.ph)) / 2.4 - 2.2 * S.phv;   // his body lags the vine a little
      S.phv += pha * dt; S.ph += S.phv * dt;
      var ya = 24 * (S.look - S.yaw) - 5.4 * S.yawv; S.yawv += ya * dt; S.yaw += S.yawv * dt;             // twirl round the vine, settle facing out
      S.happy = Math.max(0, S.happy - dt);
    }

    var eye = { x: 0, y: 0, tx: 0, ty: 0 }, blink = 1, nextBlink = 2.5, earT = 3, W = 1, H = 1, ppu = 40, ax0 = 0, topM = 0.8;
    var g = new T.Vector3(), g1 = new T.Vector3(), v = new T.Vector3(), tmp = new T.Vector3();
    function pose(dt) {
      anchor.rotation.z = S.th; yawG.rotation.y = S.yaw;
      var lag = Math.max(-0.4, Math.min(0.4, S.ph - S.th)), breathe = Math.sin(S.t * 1.7);
      P.root.position.set(BASE.x - lag * 0.25, 0.02 * breathe + Math.abs(lag) * -0.1, BASE.z);
      P.root.rotation.set(0.05, BASE.ry, BASE.rz + lag * 0.9);
      P.root.scale.set(1, 1 + 0.012 * breathe, 1 + 0.02 * breathe);
      P.head.rotation.set(0.02 - eye.y * 0.16 - S.happy * 0.12, -BASE.ry * 0.8 + side * 0.18 + eye.x * 0.3 - (S.yaw % (PI * 2)) * 0.25, -BASE.rz - lag * 0.6 + side * 0.1 + Math.sin(S.t * 0.5) * 0.03);
      for (var i = 0; i < 2; i++) {
        P.pupils[i].position.x = eye.x * 0.035; P.pupils[i].position.y = eye.y * 0.03;
        P.eyes[i].scale.y = blink * (1 + S.happy * 0.06);
        P.ears[i].rotation.z = (i ? -1 : 1) * (earT < 0.25 ? Math.sin(earT * 50) * 0.12 : 0);
      }
      anchor.updateMatrixWorld(true);
      // hands and feet stay where they hold the vine, whatever the body does
      for (i = 0; i < HOLD.length; i++) {
        var h = HOLD[i];
        g.set(0, h.y, 0); yawG.localToWorld(g); P.root.worldToLocal(g);
        g1.set(0, h.y + 1, 0); yawG.localToWorld(g1); P.root.worldToLocal(g1);
        v.copy(g1).sub(g).normalize();
        P.reach(h.l, g, v, h.pole);
      }
      P.root.updateMatrixWorld(true);
      // tail rope
      for (i = 0; i < NT; i++) trest[i].copy(restL[i]).applyMatrix4(P.root.matrixWorld);
      if (!tailInit) { for (i = 0; i < NT; i++) { tp[i].copy(trest[i]); tprev[i].copy(trest[i]); } tailInit = true; }
      var f = Math.min(2.5, dt * 60);
      for (i = 1; i < NT; i++) {
        var u = i / (NT - 1), k = 1 - Math.pow(1 - (0.42 - 0.36 * u), f);
        tmp.copy(tp[i]).sub(tprev[i]).multiplyScalar(0.93); tprev[i].copy(tp[i]);
        tp[i].add(tmp); tp[i].y -= 0.0009 * f * f; tp[i].lerp(trest[i], k);
      }
      tp[0].copy(trest[0]);
      for (var it = 0; it < 2; it++) for (i = 1; i < NT; i++) { tmp.copy(tp[i]).sub(tp[i - 1]).setLength(tlen[i - 1]); tp[i].copy(tp[i - 1]).add(tmp); }
      tubeFill(T, tailCurve, TS, TR, 0.135, 0.06, tgeo.attributes.position.array, tgeo.attributes.normal.array);
      tgeo.attributes.position.needsUpdate = true; tgeo.attributes.normal.needsUpdate = true;
      tailTip.position.copy(tp[NT - 1]);
    }

    function resize() {
      var r = canvas.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
      topM = opts.topUnits ? opts.topUnits(W, H) : 0.8;      // how much vine shows above his head
      ppu = (H - (opts.floor || 60)) / (topM + 2.75 + 2.5);  // pixels per unit: head to feet, then the tail
      ax0 = opts.anchorPx ? opts.anchorPx(W, H, ppu) : W * 0.75;
      var visH = H / ppu, dist = visH / 2 / Math.tan(cam.fov * PI / 360), top = -LV + 1.8 + topM;
      cam.aspect = W / H; cam.position.set(-(ax0 - W / 2) / ppu, top - visH / 2, dist); cam.lookAt(cam.position.x, cam.position.y, 0); cam.updateProjectionMatrix();
      lights.aim(0, -LV, 0);
      ink.uniforms.t.value = 3.3 / ppu + 0.014; sticker.uniforms.t.value = ink.uniforms.t.value + 4.4 / ppu + 0.02;   // outline widths in screen pixels
      SETS.halftoneCell.value = Math.max(4.5, Math.min(8, ppu * 0.085)) * renderer.getPixelRatio();              // dot spacing
      if (opts.onLayout) opts.onLayout({ x: ax0 + side * 0.75 * ppu, y: topM * ppu, w: 2.3 * ppu, h: 3.3 * ppu, ppu: ppu });
    }
    resize();
    if (global.ResizeObserver) new ResizeObserver(resize).observe(canvas); else global.addEventListener('resize', resize);

    var lastPoint = -10;
    function onPoint(e) {
      var r = canvas.getBoundingClientRect(), mx = ax0 + side * 0.7 * ppu, my = (topM + 0.8) * ppu;
      eye.tx = Math.max(-1, Math.min(1, (e.clientX - r.left - mx) / 300)); eye.ty = Math.max(-1, Math.min(1, -(e.clientY - r.top - my) / 300));
      lastPoint = S.t;
    }
    global.addEventListener('pointermove', onPoint, { passive: true });
    global.addEventListener('pointerdown', onPoint, { passive: true });

    var calm = global.matchMedia && global.matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (calm) { S.th = 0; S.ph = 0; S.yaw = 0; }
    var last = 0, running = true, visible = true, raf = 0;
    function frame(now) {
      raf = 0;
      if (!running || !visible) return;
      var dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
      if (!calm) {
        var n = Math.max(1, Math.round(dt / 0.006)); for (var i = 0; i < n; i++) step(dt / n);
        if (S.t - lastPoint > 3) { eye.tx = Math.sin(S.t * 0.7) * 0.6 - 0.2; eye.ty = Math.sin(S.t * 0.43 + 1) * 0.3; }
        nextBlink -= dt; if (nextBlink < 0) nextBlink = 2.2 + Math.random() * 3.2;
        blink = nextBlink < 0.12 ? 0.1 : 1;
        earT += dt; if (earT > 5 + Math.random() * 40) earT = 0;
      }
      eye.x += (eye.tx - eye.x) * Math.min(1, dt * 7); eye.y += (eye.ty - eye.y) * Math.min(1, dt * 7);
      pose(dt); renderer.render(scene, cam);
      if (!calm) raf = global.requestAnimationFrame(frame);
    }
    function wake() { if (!raf && running && visible) { last = 0; raf = global.requestAnimationFrame(frame); } }
    if (global.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', function () { running = !document.hidden; wake(); });
    setStyle(opts.style || '3d');

    return {
      setStyle: setStyle,
      push: function (dir) { S.thv += (dir || 1) * 0.45; S.yaw -= PI * 2 * (dir || 1); S.happy = 1.2; earT = 0; wake(); },
      state: S, parts: P
    };
  };

  global.SM3D = SM3D;
})(window);
