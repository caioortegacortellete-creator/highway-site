/* =========================================================
   HIGHWAY AGÊNCIA · rodovia 3D que atravessa o site inteiro
   Three.js (r128, cdnjs). A câmera "dirige" pela estrada conforme a rolagem:
   cada seção do site é um trecho da viagem, com o seu cenário.
   ========================================================= */
(() => {
  "use strict";
  const THREE = window.THREE;
  const raiz = document.documentElement;
  const cv = document.getElementById("estrada3d");
  if (!THREE || !cv) { raiz.classList.add("sem-3d"); return; }

  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const leve = matchMedia("(max-width: 900px)").matches || matchMedia("(pointer: coarse)").matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !leve, alpha: true, powerPreference: "high-performance" });
  } catch (e) { raiz.classList.add("sem-3d"); return; }
  raiz.classList.add("com-3d");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, leve ? 1.25 : 1.75));
  renderer.setClearColor(0x000000, 0);

  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const COR = { c: 0x29ecff, m: 0xff3df2, r: 0xb350ff, a: 0xffb84d, v: 0x3dffa2 };

  const cena = new THREE.Scene();
  const NEVOA = 0x150a33;
  const DENS_NEVOA = leve ? 0.0105 : 0.0088;
  cena.fog = new THREE.FogExp2(NEVOA, DENS_NEVOA);
  const cam = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);

  /* ---------- texturas desenhadas em canvas ---------- */
  const tela = (w, h, fn) => { const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h); return c; };
  const textura = (c, rep) => { const t = new THREE.CanvasTexture(c); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = 4; return t; };
  const texHalo = textura(tela(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(0.12, "rgba(255,255,255,.55)"); r.addColorStop(0.4, "rgba(255,255,255,.12)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  }));
  const texBrilho = textura(tela(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  }));
  const LARG = 16;
  const texAsfalto = textura(tela(256, 256, (g, w, h) => {
    g.fillStyle = "#0b0d22"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(150,160,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    g.fillStyle = "rgba(238,241,255,.85)"; [0.25, 0.75].forEach((u) => g.fillRect(u * w - 2, 0, 4, h * 0.5));
    g.fillStyle = "#b350ff"; g.fillRect(w * 0.5 - 6, 0, 3, h); g.fillRect(w * 0.5 + 3, 0, 3, h);
    g.fillStyle = "#29ecff"; g.fillRect(4, 0, 4, h);
    g.fillStyle = "#ff3df2"; g.fillRect(w - 8, 0, 4, h);
  }), true);
  const texJanelas = textura(tela(64, 128, (g, w, h) => {
    g.fillStyle = "#0a0b24"; g.fillRect(0, 0, w, h);
    const cores = ["255,184,77", "255,184,77", "255,214,150", "41,236,255", "255,61,242", "220,230,255"];
    for (let y = 4; y < h - 4; y += 8) for (let x = 4; x < w - 4; x += 7) {
      if (Math.random() < 0.34) { g.fillStyle = `rgba(${cores[(Math.random() * cores.length) | 0]},${rnd(0.4, 0.95)})`; g.fillRect(x, y, 3, 4); }
    }
    g.fillStyle = "rgba(41,236,255,.5)"; g.fillRect(0, 0, w, 1.5);
  }));
  const texGrade = textura(tela(128, 128, (g, w) => {
    g.fillStyle = "#05061a"; g.fillRect(0, 0, w, w);
    g.strokeStyle = "rgba(179,80,255,.22)"; g.lineWidth = 1.5; g.strokeRect(0, 0, w, w);
  }), true);
  const texDegrade = textura(tela(4, 64, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, "rgba(255,255,255,1)"); l.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = l; g.fillRect(0, 0, w, h);
  }));

  /* ---------- o traçado: um trecho por seção ---------- */
  /* As paradas são equidistantes: PARADA_1, PARADA_1 + INTERVALO, + INTERVALO... O resto da pista é montado a partir delas.
     Cada tópico tem um cenário (topo = altura, larg = largura) que precisa caber na tela; a distância para enquadrá-lo
     diz onde o cenário fica (marco) e, daí, quanto mede cada trecho. "antes" = quanto do trecho vem antes do cenário. */
  const PARADA_1 = 204, INTERVALO = 84;
  const PLACA = { topo: 15, larg: 20, largEmPe: 15 };
  const TRECHOS = [
    { sel: "#hero", giro: 0, sobe: 0, tema: "cidade" },
    { sel: "#caminho", giro: -40, sobe: 0, tema: "curva", antes: 6, cena: PLACA },
    { sel: ".nichos", giro: -20, sobe: 0, tema: "portico", antes: 8 },
    { sel: "#portfolio", giro: 0, sobe: 0, tema: "outdoors", antes: 14, cena: { topo: 15.6, larg: 42, largEmPe: 20 } },
    { sel: "#pista", giro: 45, sobe: 18, tema: "rampa", antes: 6, cena: PLACA },
    { sel: "#planos", giro: 0, sobe: 0, tema: "pedagio", antes: 24, cena: { topo: 10.6, larg: 23 } },
    { sel: "#quiz", giro: -70, sobe: 0, tema: "elevado", antes: 6, cena: PLACA },
    { sel: "#como-funciona", giro: 0, sobe: -18, tema: "descida", antes: 6, cena: PLACA },
    { sel: ".porque", giro: 35, sobe: 0, tema: "tunel", antes: 6, cena: PLACA },
    { sel: "#equipe", giro: 0, sobe: 0, tema: "passarela", antes: 40, cena: { topo: 20.4, larg: 24 } },
    { sel: "#duvidas", giro: 0, sobe: 0, tema: "praca", antes: 30, cena: { topo: 11.2, larg: 27 } },
    { sel: "#contato", giro: 0, sobe: 0, tema: "chegada", cena: { topo: 70, larg: 58, largEmPe: 46 } },
    { sel: ".rodape", giro: 0, sobe: 0, tema: "chegada" }
  ];
  const FOV_VIAGEM = 62, PREDIO = 48;   // PREDIO = distância do fim da pista até a fachada do destino
  let fovParada = 44;
  const distQuadro = (c) => {
    const asp = window.innerWidth / window.innerHeight, emPe = asp < 1, rad = Math.PI / 180;
    fovParada = emPe ? 56 : 44;
    const th = Math.tan((fovParada / 2) * rad) * asp, larg = emPe && c.largEmPe ? c.largEmPe : c.larg;
    for (let D = 18; D < 130; D += 0.5) {
      const real = Math.hypot(D, 2.6), meia = (Math.atan2(c.topo - 3.4, real) + Math.atan2(2.9, real)) / 2;
      if (meia <= fovParada * rad * 0.5 * 0.76 && larg / 2 / real <= th * (emPe ? 0.94 : 0.82)) return D;
    }
    return 130;
  };
  {
    const par = (v) => 2 * Math.round(v / 2);
    let k = 0;
    TRECHOS.forEach((tr) => { if (tr.cena) tr.marco = PARADA_1 + INTERVALO * k++ + distQuadro(tr.cena); });
    const cam = TRECHOS[1], led = TRECHOS[2], out = TRECHOS[3];
    led.marco = cam.marco + (out.marco - out.antes - cam.marco) * 0.55;
    const fim = par(TRECHOS[11].marco - PREDIO), inis = TRECHOS.map((tr) => (tr.antes ? par(tr.marco - tr.antes) : 0));
    inis[12] = fim - 20; inis[11] = Math.min(inis[12] - 20, par(TRECHOS[10].marco + 26)); inis.push(fim);
    TRECHOS.forEach((tr, i) => { tr.L = inis[i + 1] - inis[i]; });
  }
  const PASSO = 2;
  const A = [];
  {
    let x = 0, y = 0, z = 0, h = 0, d = 0;
    TRECHOS.forEach((tr, i) => {
      tr.ini = d;
      const n = Math.round(tr.L / PASSO), y0 = y, giro = (tr.giro * Math.PI) / 180;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        A.push({ x, y, z, h, d, i });
        h += (giro * (Math.PI / 2) * Math.sin(Math.PI * f)) / n;
        x += Math.sin(h) * PASSO; z -= Math.cos(h) * PASSO;
        const s = (k + 1) / n; y = y0 + tr.sobe * s * s * (3 - 2 * s);
        d += PASSO;
      }
      tr.fim = d;
    });
    A.push({ x, y, z, h, d, i: TRECHOS.length - 1 });
  }
  const TOTAL = A[A.length - 1].d;
  const D_POUSO = 120;
  const em = (d) => {
    d = clamp(d, 0, TOTAL - 0.001);
    const i = Math.floor(d / PASSO), f = d / PASSO - i, a = A[i], b = A[Math.min(i + 1, A.length - 1)];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, h: a.h + (b.h - a.h) * f, i: a.i };
  };
  const lado = (p, off, alt = 0) => new THREE.Vector3(p.x + Math.cos(p.h) * off, p.y + alt, p.z + Math.sin(p.h) * off);
  const anguloFrente = (h, ladoSinal = 0, abre = 0) => {
    const nx = -Math.sin(h) * Math.cos(abre) - ladoSinal * Math.cos(h) * Math.sin(abre);
    const nz = Math.cos(h) * Math.cos(abre) - ladoSinal * Math.sin(h) * Math.sin(abre);
    return Math.atan2(nx, nz);
  };

  /* ---------- faixas ao longo do traçado ---------- */
  const fita = (off0, off1, alt, mat, escalaV, cond) => {
    const pos = [], uv = [], idx = [];
    let n = 0;
    A.forEach((p, i) => {
      const ok = !cond || cond(p);
      const c = Math.cos(p.h), s = Math.sin(p.h);
      pos.push(p.x + c * off0, p.y + alt, p.z + s * off0, p.x + c * off1, p.y + alt, p.z + s * off1);
      uv.push(0, p.d / escalaV, 1, p.d / escalaV);
      if (i < A.length - 1 && ok) idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      n += 2;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; cena.add(m); return m;
  };
  const parede = (off, alt0, alt1, mat, cond) => {
    const pos = [], uv = [], idx = [];
    let n = 0;
    A.forEach((p, i) => {
      const ok = !cond || cond(p);
      const c = Math.cos(p.h), s = Math.sin(p.h);
      pos.push(p.x + c * off, p.y + alt0, p.z + s * off, p.x + c * off, p.y + alt1, p.z + s * off);
      uv.push(p.d / 8, 1, p.d / 8, 0);
      if (i < A.length - 1 && ok) idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      n += 2;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; cena.add(m); return m;
  };
  const aditivo = (cor, op = 1, map = null) => new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, map, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  /* chão com grade e a pista */
  const texGradeChao = texGrade.clone(); texGradeChao.needsUpdate = true; texGradeChao.repeat.set(260, 260);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), new THREE.MeshBasicMaterial({ map: texGradeChao }));
  chao.rotation.x = -Math.PI / 2; chao.position.set(A[A.length >> 1].x, -0.15, A[A.length >> 1].z); cena.add(chao);
  fita(-LARG / 2, LARG / 2, 0, new THREE.MeshBasicMaterial({ map: texAsfalto, side: THREE.DoubleSide }), 14);
  fita(-LARG / 2 - 0.9, -LARG / 2 + 0.6, 0.03, aditivo(COR.c, 0.28));
  fita(LARG / 2 - 0.6, LARG / 2 + 0.9, 0.03, aditivo(COR.m, 0.28));
  /* acostamento e mureta com filete neon */
  const matMureta = new THREE.MeshBasicMaterial({ color: 0x0d1030, side: THREE.DoubleSide });
  const fora = (p) => TRECHOS[p.i].tema !== "tunel";
  parede(-LARG / 2 - 1.2, 0, 0.95, matMureta);
  parede(LARG / 2 + 1.2, 0, 0.95, matMureta);
  fita(-LARG / 2 - 1.35, -LARG / 2 - 1.05, 0.97, aditivo(COR.c, 0.9));
  fita(LARG / 2 + 1.05, LARG / 2 + 1.35, 0.97, aditivo(COR.m, 0.9));
  /* elevado: laterais altas de vidro neon */
  const elevado = (p) => p.y > 3;
  parede(-LARG / 2 - 1.2, 0.95, 2.4, aditivo(COR.c, 0.12, texDegrade), elevado);
  parede(LARG / 2 + 1.2, 0.95, 2.4, aditivo(COR.m, 0.12, texDegrade), elevado);
  /* laje do elevado vista de fora */
  parede(-LARG / 2 - 1.2, -1.6, 0, matMureta, elevado);
  parede(LARG / 2 + 1.2, -1.6, 0, matMureta, elevado);

  /* ---------- postes ---------- */
  const caixa = new THREE.BoxGeometry(1, 1, 1);
  const matEscuro = new THREE.MeshBasicMaterial({ color: 0x141838 });
  const tmp = new THREE.Object3D();
  const postes = [], focos = [];
  for (let d = 12; d < TOTAL - 20; d += 14) {
    const p = em(d), tema = TRECHOS[p.i].tema;
    if (tema === "tunel" || tema === "pedagio") continue;
    const s = (Math.round(d / 14) % 2) ? 1 : -1;
    postes.push({ p, s });
  }
  const iPoste = new THREE.InstancedMesh(caixa, matEscuro, postes.length * 2);
  const ptsLamp = [], corLamp = [];
  const iPoca = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texBrilho, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), postes.length);
  postes.forEach(({ p, s }, k) => {
    const base = lado(p, s * (LARG / 2 + 1.9));
    tmp.position.set(base.x, base.y + 4.6, base.z); tmp.rotation.set(0, -p.h, 0); tmp.scale.set(0.28, 9.2, 0.28); tmp.updateMatrix(); iPoste.setMatrixAt(k * 2, tmp.matrix);
    const meio = lado(p, s * (LARG / 2 - 0.2), 9.1);
    tmp.position.copy(meio); tmp.scale.set(4.2, 0.2, 0.22); tmp.updateMatrix(); iPoste.setMatrixAt(k * 2 + 1, tmp.matrix);
    const cabeca = lado(p, s * (LARG / 2 - 2.2), 8.9);
    ptsLamp.push(cabeca.x, cabeca.y, cabeca.z);
    const c = new THREE.Color(s < 0 ? COR.c : COR.m); corLamp.push(c.r, c.g, c.b);
    const chaoL = lado(p, s * (LARG / 2 - 3), 0.05);
    tmp.position.copy(chaoL); tmp.rotation.set(-Math.PI / 2, 0, 0); tmp.scale.set(13, 13, 1); tmp.updateMatrix(); iPoca.setMatrixAt(k, tmp.matrix);
    iPoca.setColorAt(k, c);
  });
  cena.add(iPoste, iPoca);
  const geoLamp = new THREE.BufferGeometry();
  geoLamp.setAttribute("position", new THREE.Float32BufferAttribute(ptsLamp, 3));
  geoLamp.setAttribute("color", new THREE.Float32BufferAttribute(corLamp, 3));
  cena.add(new THREE.Points(geoLamp, new THREE.PointsMaterial({ size: 3.4, map: texBrilho, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  const geoLamp2 = geoLamp.clone();
  cena.add(new THREE.Points(geoLamp2, new THREE.PointsMaterial({ size: 1.1, map: texBrilho, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

  /* ---------- cidade em volta ----------
     Tudo parado e em lotes (uma chamada de desenho por tipo): horizonte com serra e skyline, lua, prédios em dois
     volumes com coroa de neon, comércios com letreiro, palmeiras e ruas transversais iluminadas. */
  const semNevoaM = (m) => { m.fog = false; return m; };
  const FIM = A[A.length - 1];
  const doFim = (dist, off = 0, alt = 0) => new THREE.Vector3(FIM.x + Math.sin(FIM.h) * dist + Math.cos(FIM.h) * off, FIM.y + alt, FIM.z - Math.cos(FIM.h) * dist + Math.sin(FIM.h) * off);
  /* distância até o ponto mais próximo da pista: nada nasce em cima dela nas curvas */
  const ateAPista = (x, z) => { let m = 1e9; for (let i = 0; i < A.length; i += 2) { const q = (A[i].x - x) ** 2 + (A[i].z - z) ** 2; if (q < m) m = q; } return Math.sqrt(m); };
  const naPraca = (x, z) => { const c = doFim(30); return Math.hypot(x - c.x, z - c.z) < 92; };

  /* horizonte: acompanha a câmera, então nunca chega mais perto */
  const horizonte = new THREE.Group(); cena.add(horizonte);
  {
    const W = 4096, H = 512, BASE = 400;
    const txt = textura(tela(leve ? W / 2 : W, leve ? H / 2 : H, (g, w, h) => {
      g.scale(w / W, h / H);
      const ceuG = g.createLinearGradient(0, 40, 0, BASE);
      ceuG.addColorStop(0, "rgba(40,18,92,0)"); ceuG.addColorStop(0.6, "rgba(74,26,128,.30)"); ceuG.addColorStop(0.9, "rgba(150,44,160,.42)"); ceuG.addColorStop(1, "rgba(214,72,190,.5)");
      g.fillStyle = ceuG; g.fillRect(0, 0, W, BASE);
      /* serras: a soma de senos fecha a volta sem emenda */
      const serra = (alt, amp, f, fase, cor, linha) => {
        g.beginPath(); g.moveTo(0, H);
        /* picos: ondas triangulares de frequências inteiras */
        const tri = (v) => { const q = ((v % 1) + 1) % 1; return 1 - Math.abs(q * 2 - 1); };
        for (let x = 0; x <= W; x += 6) {
          const t = x / W;
          g.lineTo(x, BASE - alt - amp * (0.52 * tri(t * f + fase) * (0.6 + 0.4 * tri(t * 3 + fase)) + 0.3 * tri(t * (f * 2 + 3) + fase * 2) + 0.18 * tri(t * (f * 6 + 1))));
        }
        g.lineTo(W, H); g.closePath(); g.fillStyle = cor; g.fill(); g.strokeStyle = linha; g.lineWidth = 2; g.stroke();
      };
      serra(20, 130, 9, 0.6, "#1b0f45", "rgba(179,80,255,.45)");
      serra(6, 78, 14, 0.25, "#120b34", "rgba(41,236,255,.30)");
      /* skyline ao longe */
      for (let x = 0; x < W;) {
        const l = 14 + Math.random() * 34, grupo = 0.5 + 0.5 * Math.sin((x / W) * Math.PI * 14), a = 14 + Math.random() * (26 + 82 * grupo);
        g.fillStyle = "#0c0928"; g.fillRect(x, BASE - a, l, a + 6);
        if (Math.random() < 0.2) g.fillRect(x + l / 2 - 1, BASE - a - 16, 2, 16);
        for (let yy = BASE - a + 5; yy < BASE - 3; yy += 6) for (let xx = x + 3; xx < x + l - 3; xx += 5) if (Math.random() < 0.3) { g.fillStyle = Math.random() < 0.7 ? "rgba(255,190,110,.7)" : "rgba(90,220,255,.7)"; g.fillRect(xx, yy, 2, 2.4); }
        x += l + (Math.random() < 0.3 ? 10 : 1);
      }
      g.fillStyle = "#0a0822"; g.fillRect(0, BASE, W, H - BASE);
    }));
    const raio = 960, alt = (2 * Math.PI * raio * H) / W;
    const cil = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, alt, 64, 1, true), semNevoaM(new THREE.MeshBasicMaterial({ map: txt, transparent: true, side: THREE.BackSide, depthWrite: false })));
    cil.position.y = alt / 2 - alt * (1 - BASE / H); cil.renderOrder = -10; horizonte.add(cil);
    /* lua cheia no rumo do destino: a estrada termina em direção a ela */
    const lua = new THREE.Mesh(new THREE.PlaneGeometry(330, 330), semNevoaM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, map: textura(tela(512, 512, (g, w) => {
      const h = g.createRadialGradient(256, 256, 120, 256, 256, 256); h.addColorStop(0, "rgba(255,110,214,.42)"); h.addColorStop(1, "rgba(179,80,255,0)"); g.fillStyle = h; g.fillRect(0, 0, w, w);
      const l = g.createLinearGradient(0, 116, 0, 396); l.addColorStop(0, "#ffd7a1"); l.addColorStop(0.45, "#ff86b8"); l.addColorStop(1, "#a447e6");
      g.fillStyle = l; g.beginPath(); g.arc(256, 256, 140, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = "destination-out"; for (let k = 0; k < 7; k++) g.fillRect(100, 268 + k * 19, 312, 2 + k * 1.7);
    })) })));
    lua.position.set(Math.sin(FIM.h) * 940, 175, -Math.cos(FIM.h) * 940); lua.rotation.y = anguloFrente(FIM.h); lua.renderOrder = -11; horizonte.add(lua);
  }

  const predios = [], coroas = [], quinas = [], topos = [];
  const densidade = leve ? 0.6 : 1;
  const erguer = (c, h, w, dp, alto, estilo) => {
    if (ateAPista(c.x, c.z) < LARG / 2 + 5 + Math.hypot(w, dp) / 2 || naPraca(c.x, c.z)) return false;
    predios.push({ c, h, w, dp, y0: 0, alto });
    let t = alto, lw = w, ld = dp;
    if (alto > 24 && estilo < 0.65) { const a2 = alto * rnd(0.22, 0.4); lw = w * 0.66; ld = dp * 0.66; predios.push({ c, h, w: lw, dp: ld, y0: alto, alto: a2 }); t += a2; }
    if (estilo < 0.5) coroas.push({ c, h, w: w + 0.3, dp: dp + 0.3, y: alto });
    if (t !== alto && estilo < 0.3) coroas.push({ c, h, w: lw + 0.3, dp: ld + 0.3, y: t });
    if (estilo > 0.5 && estilo < 0.72) quinas.push({ c, h, w, dp, alto });
    if (t > 34) topos.push([c.x, t + 5, c.z]);
    return true;
  };
  for (let d = 0; d < TOTAL; d += 5) {
    const p = em(d), tema = TRECHOS[p.i].tema;
    const cidade = tema === "cidade" || tema === "chegada";
    [-1, 1].forEach((s) => {
      const teto = d < 175 ? (s > 0 ? 34 : 46) : 78;   // baixo onde o voo de abertura passa
      if (Math.random() < (cidade ? 0.85 : 0.5) * densidade) erguer(lado(p, s * (LARG / 2 + rnd(cidade ? 17 : 26, 48))), p.h, rnd(7, 15), rnd(7, 15), rnd(9, cidade ? Math.min(teto, 44) : 26), Math.random());
      if (Math.random() < 0.6 * densidade) erguer(lado(p, s * (LARG / 2 + rnd(60, 150))), p.h, rnd(12, 24), rnd(12, 24), rnd(22, teto), Math.random());
    });
  }
  const matPredios = new THREE.MeshBasicMaterial({ map: texJanelas });
  const iPredio = new THREE.InstancedMesh(caixa, matPredios, predios.length);
  predios.forEach((b, k) => {
    tmp.position.set(b.c.x, b.y0 + b.alto / 2 - 0.2, b.c.z); tmp.rotation.set(0, -b.h, 0); tmp.scale.set(b.w, b.alto, b.dp); tmp.updateMatrix();
    iPredio.setMatrixAt(k, tmp.matrix);
    iPredio.setColorAt(k, new THREE.Color().setHSL(0.6 + Math.random() * 0.24, 0.55, rnd(0.55, 0.95)));
  });
  iPredio.frustumCulled = false; cena.add(iPredio);
  /* coroas e quinas de neon: contornam o topo e as arestas */
  const coresNeon = [COR.c, COR.m, COR.r, COR.a].map((c) => new THREE.Color(c));
  const barras = [];
  const barra = (c, h, ox, oz, y, sx, sy, sz, cor) => barras.push({ x: c.x + Math.cos(h) * ox - Math.sin(h) * oz, z: c.z + Math.sin(h) * ox + Math.cos(h) * oz, y, h, sx, sy, sz, cor });
  quinas.forEach((q, k) => {
    const cor = coresNeon[(k + 1) % 3];
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, b]) => barra(q.c, q.h, (a * q.w) / 2, (b * q.dp) / 2, q.alto / 2, 0.26, q.alto, 0.26, cor));
  });

  /* comércios de bairro: os clientes da Highway, com o nome aceso na fachada */
  const LOJAS = [["CLÍNICA", "#29ecff"], ["ÓTICA", "#ff3df2"], ["CAFÉ", "#ffb84d"], ["BARBEARIA", "#b350ff"], ["ADVOCACIA", "#29ecff"], ["PET SHOP", "#3dffa2"], ["SALÃO", "#ff3df2"], ["DENTISTA", "#29ecff"], ["ACADEMIA", "#ffb84d"], ["PIZZARIA", "#ff3df2"]];
  const pintarLojas = [];
  const texLojas = LOJAS.map(([nome, cor]) => {
    const c = tela(512, 128, () => {}), t = textura(c);
    pintarLojas.push(() => {
      const g = c.getContext("2d"); g.clearRect(0, 0, 512, 128); g.fillStyle = "rgba(8,9,30,.92)"; g.fillRect(0, 0, 512, 128);
      g.strokeStyle = cor; g.lineWidth = 5; g.shadowColor = cor; g.shadowBlur = 16; g.strokeRect(9, 9, 494, 110);
      g.font = "700 66px 'Plus Jakarta Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = cor; g.fillText(nome, 256, 68); g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,.55)"; g.fillText(nome, 256, 68);
      t.needsUpdate = true;
    });
    return t;
  });
  const vitrines = [];
  {
    let k = 0;
    const blocos = [];
    for (let d = 60; d < TOTAL - 60; d += leve ? 30 : 21) {
      const p = em(d); if (p.y > 3 || ["outdoors", "tunel"].includes(TRECHOS[p.i].tema)) continue;
      [-1, 1].forEach((s) => {
        const c = lado(p, s * (LARG / 2 + 13.5)); if (ateAPista(c.x, c.z) < LARG / 2 + 11 || naPraca(c.x, c.z)) return;
        blocos.push({ c, h: p.h, w: 9, dp: 13, alto: 6.4 });
        const cor = new THREE.Color(LOJAS[k % 10][1]);
        /* a fachada fica de lado para a pista; o letreiro sai em bandeira, de frente para quem chega */
        const f = lado(p, s * (LARG / 2 + 8.9));
        vitrines.push({ x: f.x, y: 2.1, z: f.z, h: p.h, s, cor });
        coroas.push({ c, h: p.h, w: 9.2, dp: 13.2, y: 6.5, cor });
        const placa = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9), new THREE.MeshBasicMaterial({ map: texLojas[k % 10], transparent: true, side: THREE.DoubleSide }));
        const q = lado(em(d - 6.7), s * (LARG / 2 + 13), 8); placa.position.copy(q); placa.rotation.y = anguloFrente(p.h, s, 0.22); cena.add(placa);
        k++;
      });
    }
    const iBloco = new THREE.InstancedMesh(caixa, new THREE.MeshBasicMaterial({ color: 0x14133a }), Math.max(1, blocos.length));
    blocos.forEach((b, i) => { tmp.position.set(b.c.x, b.alto / 2, b.c.z); tmp.rotation.set(0, -b.h, 0); tmp.scale.set(b.w, b.alto, b.dp); tmp.updateMatrix(); iBloco.setMatrixAt(i, tmp.matrix); });
    iBloco.frustumCulled = false; cena.add(iBloco);
    const texVitrine = textura(tela(128, 48, (g) => { for (let i = 0; i < 4; i++) { const l = g.createLinearGradient(0, 4, 0, 44); l.addColorStop(0, "rgba(255,255,255,.95)"); l.addColorStop(1, "rgba(255,255,255,.35)"); g.fillStyle = l; g.fillRect(4 + i * 31, 4, 27, 40); } }));
    const iVit = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texVitrine, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), Math.max(1, vitrines.length));
    vitrines.forEach((v, i) => { tmp.position.set(v.x, v.y, v.z); tmp.rotation.set(0, -v.h + Math.PI / 2, 0); tmp.scale.set(11.5, 3, 1); tmp.updateMatrix(); iVit.setMatrixAt(i, tmp.matrix); iVit.setColorAt(i, v.cor); });
    iVit.frustumCulled = false; cena.add(iVit);
    pintarLojas.forEach((f) => f());
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => pintarLojas.forEach((f) => f()));
  }

  /* palmeiras na beira da pista e na praça do destino */
  {
    const texPalma = textura(tela(256, 256, (g) => {
      g.lineCap = "round";
      for (let k = 0; k < 11; k++) {
        const a = -Math.PI * 1.12 + (k / 10) * Math.PI * 1.24, r = 100 + (k % 3) * 9;
        const x1 = 128 + Math.cos(a) * r, y1 = 112 + Math.sin(a) * r * 0.62 + 34, cx = 128 + Math.cos(a) * r * 0.55, cy = 112 + Math.sin(a) * r * 0.95 - 16;
        for (let i = 0; i <= 26; i++) {
          const t = i / 26, u = 1 - t, x = u * u * 128 + 2 * u * t * cx + t * t * x1, y = u * u * 118 + 2 * u * t * cy + t * t * y1, f = 20 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12));
          g.strokeStyle = `hsl(${172 + k * 11},52%,${17 + t * 21}%)`; g.lineWidth = 2;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5 - 5, y + f); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5 + 6, y + f * 0.86); g.stroke();
        }
      }
    }));
    const palmas = [];
    for (let d = 20; d < TOTAL - 4; d += leve ? 20 : 12) {
      const p = em(d); if (p.y > 3 || ["tunel", "outdoors", "passarela"].includes(TRECHOS[p.i].tema)) continue;
      [-1, 1].forEach((s) => { const c = lado(p, s * (LARG / 2 + rnd(5, 6.4))); if (ateAPista(c.x, c.z) > LARG / 2 + 4) palmas.push({ c, a: rnd(7, 10.5), g: Math.random() * 3 }); });
    }
    for (let k = 0; k < 6; k++) [-1, 1].forEach((s) => palmas.push({ c: doFim(-4 + k * 8, s * 21), a: 10.5, g: k }));
    const n = palmas.length;
    const iTronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.26, 1, 6), new THREE.MeshBasicMaterial({ color: 0x2a2150 }), n);
    const iFolha = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texPalma, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }), n * 2);
    palmas.forEach((q, k) => {
      tmp.rotation.set(0, q.g, 0); tmp.position.set(q.c.x, q.c.y + q.a / 2, q.c.z); tmp.scale.set(1, q.a, 1); tmp.updateMatrix(); iTronco.setMatrixAt(k, tmp.matrix);
      [0, Math.PI / 2].forEach((r, j) => { tmp.rotation.set(0, q.g + r, 0); tmp.position.set(q.c.x, q.c.y + q.a - 0.35, q.c.z); tmp.scale.set(7, 7, 1); tmp.updateMatrix(); iFolha.setMatrixAt(k * 2 + j, tmp.matrix); });
    });
    iTronco.frustumCulled = iFolha.frustumCulled = false; cena.add(iTronco, iFolha);
  }

  /* ruas transversais: faixas de luz que saem da rodovia e somem na cidade */
  {
    const texRua = textura(tela(256, 32, (g) => {
      const l = g.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, "rgba(255,255,255,.0)"); l.addColorStop(0.08, "rgba(255,255,255,.4)"); l.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = l; g.fillRect(0, 13, 256, 6);
      for (let x = 14; x < 250; x += 12) { const a = 1 - x / 256; g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(x, x % 24 ? 6 : 26, 2.6, 0, 7); g.fill(); }
    }));
    const ruas = [];
    for (let d = 30; d < TOTAL - 90; d += 46) { const p = em(d); [-1, 1].forEach((s) => { const c = lado(p, s * 90), m = lado(p, s * 45); if (ateAPista(c.x, c.z) > 34 && ateAPista(m.x, m.z) > 26) ruas.push({ p, s }); }); }
    const iRua = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texRua, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), Math.max(1, ruas.length));
    ruas.forEach((r, k) => { const c = lado(r.p, r.s * (LARG / 2 + 74)); tmp.position.set(c.x, 0.06, c.z); tmp.rotation.set(-Math.PI / 2, 0, -r.p.h + (r.s < 0 ? Math.PI : 0)); tmp.scale.set(142, 9, 1); tmp.updateMatrix(); iRua.setMatrixAt(k, tmp.matrix); iRua.setColorAt(k, coresNeon[k % 4]); });
    iRua.frustumCulled = false; cena.add(iRua);
  }
  coroas.forEach((q, k) => {
    const cor = q.cor || coresNeon[k % 3];
    [[0, q.dp / 2, q.w, 0.22], [0, -q.dp / 2, q.w, 0.22], [q.w / 2, 0, 0.22, q.dp], [-q.w / 2, 0, 0.22, q.dp]].forEach(([ox, oz, sx, sz]) => barra(q.c, q.h, ox, oz, q.y, sx, 0.3, sz, cor));
  });
  const iBarra = new THREE.InstancedMesh(caixa, new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, barras.length));
  barras.forEach((q, k) => { tmp.position.set(q.x, q.y, q.z); tmp.rotation.set(0, -q.h, 0); tmp.scale.set(q.sx, q.sy, q.sz); tmp.updateMatrix(); iBarra.setMatrixAt(k, tmp.matrix); iBarra.setColorAt(k, q.cor); });
  iBarra.frustumCulled = false; cena.add(iBarra);

  /* luzes da cidade no chão (aparecem de cima do elevado) e estrelas */
  const pontos = (n, fn, tam, op = 1) => {
    const pos = [], cor = [];
    for (let k = 0; k < n; k++) { const r = fn(k); pos.push(r[0], r[1], r[2]); cor.push(r[3], r[4], r[5]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cor, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: tam, map: texBrilho, vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false; cena.add(pts); return pts;
  };
  const paleta = [[1, 0.72, 0.3], [1, 0.72, 0.3], [0.16, 0.92, 1], [1, 0.24, 0.95], [0.7, 0.32, 1]];
  pontos(leve ? 1400 : 3200, () => {
    const p = em(Math.random() * TOTAL), s = Math.random() < 0.5 ? -1 : 1, v = lado(p, s * rnd(22, 240), 0);
    const c = paleta[(Math.random() * paleta.length) | 0];
    return [v.x, 0.2, v.z, c[0], c[1], c[2]];
  }, 1.6, 0.9);
  /* luzes de alerta no alto dos prédios */
  if (topos.length) pontos(topos.length, (k) => [...topos[k], 1, 0.16, 0.3], 3.2, 0.9);
  const ceu = pontos(500, () => {
    const a = Math.random() * Math.PI * 2, e = rnd(0.12, 1.2), r = 900;
    const b = rnd(0.5, 1);
    return [Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r, b, b, b];
  }, 3, 0.8);
  ceu.material.fog = false;

  /* pilares do elevado */
  const pilares = [];
  for (let d = 0; d < TOTAL; d += 22) { const p = em(d); if (p.y > 3) [-5, 5].forEach((o) => pilares.push({ c: lado(p, o), h: p.h, alt: p.y - 1.6 })); }
  const iPilar = new THREE.InstancedMesh(caixa, matEscuro, Math.max(1, pilares.length));
  pilares.forEach((b, k) => { tmp.position.set(b.c.x, b.alt / 2, b.c.z); tmp.rotation.set(0, -b.h, 0); tmp.scale.set(1.6, b.alt, 1.6); tmp.updateMatrix(); iPilar.setMatrixAt(k, tmp.matrix); });
  cena.add(iPilar);

  /* ---------- placas de cada seção (pórtico sobre a pista) ---------- */
  const placas = [];
  const desenharPlaca = (g, w, h, km, titulo, cor) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(8,10,34,.94)"; g.fillRect(0, 0, w, h);
    g.strokeStyle = cor; g.lineWidth = 6; g.shadowColor = cor; g.shadowBlur = 18; g.strokeRect(8, 8, w - 16, h - 16); g.shadowBlur = 0;
    g.fillStyle = cor; g.font = "500 30px 'JetBrains Mono', monospace"; g.fillText(km, 44, 74);
    g.fillStyle = "#eef1ff"; g.font = "700 74px 'Plus Jakarta Sans', sans-serif"; g.shadowColor = "rgba(238,241,255,.5)"; g.shadowBlur = 10;
    /* título comprido diminui a letra em vez de ser cortado */
    for (let tam = 74; g.measureText(titulo).width > w - 88 && tam > 40; tam -= 2) g.font = `700 ${tam}px 'Plus Jakarta Sans', sans-serif`;
    g.fillText(titulo, 44, 170); g.shadowBlur = 0;
    g.fillStyle = cor; g.fillRect(w - 150, h - 46, 100, 8);
  };
  const portico = (d, km, titulo, cor) => {
    const p = em(d);
    [-1, 1].forEach((s) => { const b = lado(p, s * (LARG / 2 + 1.6)); const m = new THREE.Mesh(caixa, matEscuro); m.position.set(b.x, b.y + 5.5, b.z); m.rotation.y = -p.h; m.scale.set(0.5, 11, 0.5); cena.add(m); });
    const viga = new THREE.Mesh(caixa, matEscuro); const meio = lado(p, 0, 11); viga.position.copy(meio); viga.rotation.y = -p.h; viga.scale.set(LARG + 4, 0.5, 0.5); cena.add(viga);
    const c = tela(1024, 256, () => {}); const t = textura(c);
    const placa = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.25), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
    const pos = lado(p, 0, 12.9); placa.position.copy(pos); placa.rotation.y = anguloFrente(p.h); cena.add(placa);
    const brilho = new THREE.Mesh(new THREE.PlaneGeometry(15, 5), aditivo(new THREE.Color(cor).getHex(), 0.18, texBrilho));
    brilho.position.copy(pos); brilho.rotation.y = placa.rotation.y; brilho.translateZ(-0.1); cena.add(brilho);
    placas.push({ c, t, km, titulo, cor });
  };
  const textoKm = (sel, padrao) => {
    const k = $(sel + " .km");
    if (!k) return padrao;
    const b = k.querySelector("b"); const resto = k.textContent.replace(b ? b.textContent : "", "").trim();
    return [b ? b.textContent.trim() : "", resto];
  };
  const coresPlaca = ["#29ecff", "#ff3df2", "#b350ff"];
  TRECHOS.forEach((tr, i) => {
    if (i === 0 || tr.sel === ".rodape" || ["pedagio", "praca", "passarela", "chegada"].includes(tr.tema)) return;
    const [km, titulo] = tr.sel === ".nichos" ? ["PÓRTICO", "Sites sob medida"] : textoKm(tr.sel, ["", tr.tema]);
    portico(tr.tema === "portico" ? tr.marco - 7 : tr.tema === "outdoors" ? tr.marco - 8 : tr.marco, km || "", titulo || "", coresPlaca[i % 3]);
  });
  const pintarPlacas = () => placas.forEach((pl) => { desenharPlaca(pl.c.getContext("2d"), 1024, 256, pl.km, pl.titulo, pl.cor); pl.t.needsUpdate = true; });
  pintarPlacas();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pintarPlacas);

  /* ---------- temas especiais ---------- */
  const trechoDo = (tema) => TRECHOS.find((t) => t.tema === tema);

  /* curvas: placas de seta (chevron) no lado de fora */
  const texSeta = (esq) => textura(tela(128, 64, (g, w, h) => {
    g.fillStyle = "#05060f"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ffb84d"; g.lineWidth = 9; g.shadowColor = "#ffb84d"; g.shadowBlur = 12; g.lineJoin = "round";
    for (let k = 0; k < 3; k++) { const x = 22 + k * 34; g.beginPath(); if (esq) { g.moveTo(x + 18, 12); g.lineTo(x, 32); g.lineTo(x + 18, 52); } else { g.moveTo(x, 12); g.lineTo(x + 18, 32); g.lineTo(x, 52); } g.stroke(); }
  }));
  const setaE = texSeta(true), setaD = texSeta(false);
  TRECHOS.forEach((tr) => {
    if (Math.abs(tr.giro) < 40 || tr.tema === "tunel") return;
    const ext = tr.giro < 0 ? 1 : -1;
    for (let d = tr.ini + tr.L * 0.22; d < tr.fim - tr.L * 0.2; d += 9) {
      const p = em(d), b = lado(p, ext * (LARG / 2 + 2.4), 2.2);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshBasicMaterial({ map: tr.giro < 0 ? setaE : setaD, side: THREE.DoubleSide }));
      m.position.copy(b); m.rotation.y = anguloFrente(p.h, ext, 0.15); cena.add(m);
    }
  });

  /* pórtico de LED com os nichos rolando */
  const nichosTr = trechoDo("portico");
  let texLed = null;
  if (nichosTr) {
    const p = em(nichosTr.marco);
    const c = tela(2048, 128, (g, w, h) => {
      g.fillStyle = "#03040b"; g.fillRect(0, 0, w, h);
      g.font = "700 70px 'Plus Jakarta Sans', sans-serif"; g.textBaseline = "middle";
      const txt = "ADVOCACIA  ·  ESTÉTICA  ·  ÓTICA  ·  ODONTOLOGIA  ·  PSICOLOGIA  ·  SALÃO  ·  CONTABILIDADE  ·  ";
      g.fillStyle = "#ffb84d"; g.shadowColor = "#ffb84d"; g.shadowBlur = 14; g.fillText(txt, 10, h / 2 + 4);
      g.shadowBlur = 0; g.fillStyle = "rgba(3,4,11,.55)";
      for (let x = 0; x < w; x += 6) g.fillRect(x + 4, 0, 2, h);
      for (let y = 0; y < h; y += 6) g.fillRect(0, y + 4, w, 2);
    });
    texLed = textura(c, true); texLed.repeat.set(0.5, 1);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(LARG + 4, 2.4), new THREE.MeshBasicMaterial({ map: texLed, side: THREE.DoubleSide }));
    led.position.copy(lado(p, 0, 8.4)); led.rotation.y = anguloFrente(p.h); cena.add(led);
    [-1, 1].forEach((s) => { const b = lado(p, s * (LARG / 2 + 2)); const m = new THREE.Mesh(caixa, matEscuro); m.position.set(b.x, b.y + 4.5, b.z); m.rotation.y = -p.h; m.scale.set(0.6, 9, 0.6); cena.add(m); });
  }

  /* outdoors do portfólio: os sites conceito, nível por nível */
  const outTr = trechoDo("outdoors");
  if (outTr) {
    const loader = new THREE.TextureLoader();
    const sites = ["estetica-n1", "advocacia-n1", "otica-n1", "estetica-n2", "advocacia-n2", "otica-n2", "estetica-n3", "advocacia-n3", "otica-n3"];
    const corNv = [COR.c, COR.r, COR.m];
    sites.forEach((s, k) => {
      const d = outTr.marco + k * 5.4, p = em(d), sl = k % 2 ? 1 : -1;
      const c = lado(p, sl * (LARG / 2 + 13), 9.5), ang = anguloFrente(p.h, sl, 0.5);
      const tex = loader.load(`imagens/prints/${s}-topo.webp`);
      const quadro = new THREE.Mesh(new THREE.PlaneGeometry(15, 9.4), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      quadro.position.copy(c); quadro.rotation.y = ang; cena.add(quadro);
      const moldura = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 10.6), aditivo(corNv[Math.floor(k / 3)], 0.85));
      moldura.position.copy(c); moldura.rotation.y = ang; moldura.translateZ(-0.08); cena.add(moldura);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(26, 18), aditivo(corNv[Math.floor(k / 3)], 0.22, texBrilho));
      halo.position.copy(c); halo.rotation.y = ang; halo.translateZ(-0.2); cena.add(halo);
      [-4, 4].forEach((o) => { const m = new THREE.Mesh(caixa, matEscuro); m.position.copy(c); m.rotation.y = ang; m.translateX(o); m.position.y = (c.y - 4.7) / 2; m.scale.set(0.5, c.y - 4.7, 0.5); cena.add(m); });
    });
  }

  /* pedágio dos planos: três cabines, uma para cada nível */
  const pedTr = trechoDo("pedagio");
  if (pedTr) {
    const p = em(pedTr.marco);
    const teto = new THREE.Mesh(caixa, matEscuro); teto.position.copy(lado(p, 0, 8)); teto.rotation.y = -p.h; teto.scale.set(LARG + 8, 0.9, 7); cena.add(teto);
    const pintarPedagio = (g, w, h) => {
      g.clearRect(0, 0, w, h); g.fillStyle = "#070920"; g.fillRect(0, 0, w, h);
      [["N1 · ESSENCIAL", "R$ 597,90", "#29ecff"], ["N2 · PROFISSIONAL", "R$ 997,90", "#b350ff"], ["N3 · PREMIUM", "R$ 1.297,90", "#ff3df2"]].forEach(([n, v, cor], k) => {
        const x = k * (w / 3);
        g.strokeStyle = cor; g.lineWidth = 6; g.shadowColor = cor; g.shadowBlur = 20; g.strokeRect(x + 14, 14, w / 3 - 28, h - 28); g.shadowBlur = 0;
        g.fillStyle = cor; g.font = "500 34px 'JetBrains Mono', monospace"; g.fillText(n, x + 44, 90);
        g.fillStyle = "#eef1ff"; g.font = "700 72px 'Plus Jakarta Sans', sans-serif"; g.fillText(v, x + 44, 186);
      });
    };
    const c = tela(1536, 256, pintarPedagio);
    const tPed = textura(c);
    const painel = new THREE.Mesh(new THREE.PlaneGeometry(LARG + 6, (LARG + 6) / 6), new THREE.MeshBasicMaterial({ map: tPed, side: THREE.DoubleSide }));
    painel.position.copy(lado(p, 0, 8)); painel.rotation.y = anguloFrente(p.h); painel.translateZ(3.6); cena.add(painel);
    [-LARG / 3, 0, LARG / 3].forEach((o, k) => {
      const cab = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: 0x10143a })); cab.position.copy(lado(p, o, 1.6)); cab.rotation.y = -p.h; cab.scale.set(1.6, 3.2, 3); cena.add(cab);
      const luz = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), aditivo([COR.c, COR.r, COR.m][k], 1)); luz.position.copy(lado(p, o, 3.4)); luz.rotation.y = anguloFrente(p.h); luz.translateZ(1.55); cena.add(luz);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { pintarPedagio(c.getContext("2d"), 1536, 256); tPed.needsUpdate = true; });
  }

  /* praça de pedágio das perguntas: cobertura, cabines, semáforos e cancelas que levantam quando a câmera chega */
  const pracaTr = trechoDo("praca");
  let cancelas = [], dPraca = 0;
  if (pracaTr) {
    dPraca = pracaTr.marco;
    const p = em(dPraca);
    const largura = LARG + 10;
    const cobertura = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: 0x10143a })); cobertura.position.copy(lado(p, 0, 7.4)); cobertura.rotation.y = -p.h; cobertura.scale.set(largura, 0.7, 6); cena.add(cobertura);
    const filete = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: COR.c })); filete.position.copy(lado(p, 0, 7.05)); filete.rotation.y = -p.h; filete.translateZ(-3.02); filete.scale.set(largura, 0.12, 0.05); cena.add(filete);
    const desenharPraca = (g, w, h) => {
      g.clearRect(0, 0, w, h); g.fillStyle = "#070920"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#ffb84d"; g.lineWidth = 6; g.shadowColor = "#ffb84d"; g.shadowBlur = 20; g.strokeRect(10, 10, w - 20, h - 20); g.shadowBlur = 0;
      g.fillStyle = "#ffb84d"; g.font = "800 120px 'Archivo', 'Arial Black', sans-serif"; g.textBaseline = "middle"; g.fillText("PEDÁGIO", 60, h / 2 + 6);
      g.fillStyle = "#eef1ff"; g.font = "600 62px 'Plus Jakarta Sans', sans-serif"; g.fillText("das perguntas", 820, h / 2 + 6);
      ["?", "?", "?", "?"].forEach((t, k) => { const x = 1390 + k * 165; g.strokeStyle = ["#29ecff", "#b350ff", "#ff3df2", "#3dffa2"][k]; g.lineWidth = 7; g.beginPath(); g.arc(x, h / 2, 62, 0, Math.PI * 2); g.stroke(); g.fillStyle = g.strokeStyle; g.font = "800 90px 'Plus Jakarta Sans', sans-serif"; g.textAlign = "center"; g.fillText(t, x, h / 2 + 8); g.textAlign = "left"; });
    };
    const c = tela(2048, 256, desenharPraca);
    const tPlaca = textura(c);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { desenharPraca(c.getContext("2d"), 2048, 256); tPlaca.needsUpdate = true; });
    const placaP = new THREE.Mesh(new THREE.PlaneGeometry(largura - 2, (largura - 2) / 8), new THREE.MeshBasicMaterial({ map: tPlaca, side: THREE.DoubleSide }));
    placaP.position.copy(lado(p, 0, 8.9)); placaP.rotation.y = anguloFrente(p.h); placaP.translateZ(3.05); cena.add(placaP);
    const ilhas = [-LARG / 2 - 1, -LARG / 4 - 0.4, 0, LARG / 4 + 0.4, LARG / 2 + 1];
    ilhas.forEach((x, k) => {
      const cab = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: 0x151a42 })); cab.position.copy(lado(p, x, 1.6)); cab.rotation.y = -p.h; cab.scale.set(1.3, 3.2, 3.2); cena.add(cab);
      const vidro = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), aditivo([COR.c, COR.r, COR.m, COR.v, COR.c][k], 0.55)); vidro.position.copy(lado(p, x, 2.3)); vidro.rotation.y = anguloFrente(p.h); vidro.translateZ(1.62); cena.add(vidro);
      const pilar = new THREE.Mesh(caixa, matEscuro); pilar.position.copy(lado(p, x, 5.3)); pilar.rotation.y = -p.h; pilar.scale.set(0.35, 4.4, 0.35); cena.add(pilar);
    });
    /* uma cancela e um semáforo por faixa (4 faixas) */
    for (let k = 0; k < 4; k++) {
      const x0 = ilhas[k] + 0.65, x1 = ilhas[k + 1] - 0.65, comp = x1 - x0;
      const base = new THREE.Group(); base.position.copy(lado(p, x0, 1.05)); base.rotation.y = -p.h; base.translateZ(-1.9); cena.add(base);
      const braco = new THREE.Group(); base.add(braco);
      const texCancela = textura(tela(256, 16, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#ffffff" : "#ff2a5a"; g.fillRect(i * 32, 0, 32, h); } }));
      const barra = new THREE.Mesh(new THREE.BoxGeometry(comp, 0.16, 0.12), new THREE.MeshBasicMaterial({ map: texCancela }));
      barra.position.x = comp / 2; braco.add(barra);
      const luz = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBrilho, color: 0xff2a5a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      luz.scale.set(1.8, 1.8, 1); luz.position.copy(lado(p, (x0 + x1) / 2, 6.6)); luz.translateZ(0); cena.add(luz);
      cancelas.push({ braco, luz, ang: 0, atraso: k * 0.12 });
    }
  }

  /* passarela da equipe: uma ponte de pedestres sobre a rodovia com um telão para cada sócio */
  const passTr = trechoDo("passarela");
  if (passTr) {
    const dP = passTr.marco, p = em(dP);
    const ALT = 8.5, larg = LARG + 14, virado = anguloFrente(p.h);
    const deck = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: 0x141838 })); deck.position.copy(lado(p, 0, ALT)); deck.rotation.y = -p.h; deck.scale.set(larg, 1.1, 4); cena.add(deck);
    [[-1.95, COR.c], [1.95, COR.m]].forEach(([z, cor]) => {
      const f = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: cor })); f.position.copy(lado(p, 0, ALT + 0.6)); f.rotation.y = -p.h; f.translateZ(z); f.scale.set(larg, 0.12, 0.12); cena.add(f);
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(larg, 1.4), aditivo(cor, 0.12, texDegrade)); gr.position.copy(lado(p, 0, ALT + 1.3)); gr.rotation.y = virado; gr.translateZ(z > 0 ? -1.95 : 1.95); cena.add(gr);
    });
    [-1, 1].forEach((sl) => {
      const torre = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: 0x10143a })); torre.position.copy(lado(p, sl * (larg / 2 + 1.5), (ALT + 2) / 2)); torre.rotation.y = -p.h; torre.scale.set(3, ALT + 2, 4.4); cena.add(torre);
      const luz = new THREE.Mesh(new THREE.PlaneGeometry(0.4, ALT), aditivo(sl < 0 ? COR.c : COR.m, 0.9)); luz.position.copy(lado(p, sl * (larg / 2 + 1.5), ALT / 2 + 1)); luz.rotation.y = virado; luz.translateZ(2.25); cena.add(luz);
    });
    const loader = new THREE.TextureLoader();
    [["caio", "CAIO", "CRIAÇÃO", -LARG / 2 + 0.6, "#29ecff", COR.c], ["carlos", "CARLOS", "COMERCIAL", LARG / 2 - 0.6, "#ff3df2", COR.m]].forEach(([slug, nome, papel, off, corCss, cor]) => {
      const W = 7.2, Hh = 9.6, cy = ALT + 0.6 + Hh / 2 + 0.6;
      const foto = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), new THREE.MeshBasicMaterial({ map: loader.load(`imagens/equipe/${slug}.webp`) }));
      foto.position.copy(lado(p, off, cy)); foto.rotation.y = virado; foto.translateZ(2.1); cena.add(foto);
      const moldura = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, Hh + 0.7), aditivo(cor, 0.95)); moldura.position.copy(foto.position); moldura.rotation.y = virado; moldura.translateZ(-0.05); cena.add(moldura);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.4, Hh * 1.9), aditivo(cor, 0.3, texBrilho)); halo.position.copy(foto.position); halo.rotation.y = virado; halo.translateZ(-0.12); cena.add(halo);
      const desenhar = (g, w, h) => {
        g.clearRect(0, 0, w, h); g.fillStyle = "#070920"; g.fillRect(0, 0, w, h);
        g.strokeStyle = corCss; g.lineWidth = 6; g.shadowColor = corCss; g.shadowBlur = 18; g.strokeRect(6, 6, w - 12, h - 12); g.shadowBlur = 0;
        g.textAlign = "center"; g.fillStyle = "#ffffff"; g.font = "800 64px 'Plus Jakarta Sans', sans-serif"; g.fillText(nome, w / 2, 80);
        g.fillStyle = corCss; g.font = "500 30px 'JetBrains Mono', monospace"; g.fillText(papel + " · HIGHWAY", w / 2, 122);
      };
      const cv = tela(512, 150, desenhar), t = textura(cv);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { desenhar(cv.getContext("2d"), 512, 150); t.needsUpdate = true; });
      const nomeP = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, (W + 0.7) * 150 / 512), new THREE.MeshBasicMaterial({ map: t })); nomeP.position.copy(lado(p, off, ALT - 0.3)); nomeP.rotation.y = virado; nomeP.translateZ(2.15); cena.add(nomeP);
    });
    /* placa da seção sobre a passarela */
    const cS = tela(1024, 140, (g, w, h) => { g.fillStyle = "#070920"; g.fillRect(0, 0, w, h); g.strokeStyle = "#b350ff"; g.lineWidth = 5; g.shadowColor = "#b350ff"; g.shadowBlur = 16; g.strokeRect(6, 6, w - 12, h - 12); g.shadowBlur = 0; g.fillStyle = "#eef1ff"; g.font = "700 62px 'Plus Jakarta Sans', sans-serif"; g.textAlign = "center"; g.fillText("Quem dirige a Highway", w / 2, 92); });
    const tS = textura(cS);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { tS.needsUpdate = true; });
    const placaS = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.96), new THREE.MeshBasicMaterial({ map: tS })); placaS.position.copy(lado(p, 0, ALT + 0.2)); placaS.rotation.y = virado; placaS.translateZ(2.15); cena.add(placaS);
  }

  /* túnel de anéis neon */
  const tunTr = trechoDo("tunel");
  let aneis = null;
  if (tunTr) {
    const lista = [];
    for (let d = tunTr.ini + 10; d < Math.min(tunTr.fim - 10, PARADA_1 + INTERVALO * 7 - 4); d += 7) lista.push(em(d));
    aneis = new THREE.InstancedMesh(new THREE.TorusGeometry(12.5, 0.16, 4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), lista.length);
    const cores = [COR.c, COR.r, COR.m];
    lista.forEach((p, k) => {
      tmp.position.set(p.x, p.y + 5, p.z); tmp.rotation.set(0, -p.h, Math.PI / 4); tmp.scale.set(1, 1, 1); tmp.updateMatrix();
      aneis.setMatrixAt(k, tmp.matrix); aneis.setColorAt(k, new THREE.Color(cores[k % 3]));
    });
    cena.add(aneis);
  }

  /* marcos dos 4 passos na descida */
  const desTr = trechoDo("descida");
  if (desTr) {
    ["1 · CONVERSA", "2 · PROPOSTA", "3 · CRIAÇÃO", "4 · NO AR"].forEach((txt, k) => {
      const p = em(desTr.ini + desTr.L * (0.2 + k * 0.2)), s = 1;
      const c = tela(512, 128, (g, w, h) => {
        g.fillStyle = "#070920"; g.fillRect(0, 0, w, h); g.strokeStyle = "#3dffa2"; g.lineWidth = 5; g.shadowColor = "#3dffa2"; g.shadowBlur = 14; g.strokeRect(8, 8, w - 16, h - 16); g.shadowBlur = 0;
        g.fillStyle = "#eef1ff"; g.font = "700 50px 'Plus Jakarta Sans', sans-serif"; g.fillText(txt, 32, 84);
      });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: textura(c), side: THREE.DoubleSide }));
      pl.position.copy(lado(p, s * (LARG / 2 + 3), 3.6)); pl.rotation.y = anguloFrente(p.h, s, 0.3); cena.add(pl);
      const m = new THREE.Mesh(caixa, matEscuro); m.position.copy(lado(p, s * (LARG / 2 + 3), 1.4)); m.scale.set(0.25, 2.8, 0.25); cena.add(m);
    });
  }

  /* chegada: alfinete de destino e anel pulsando */
  const chegTr = trechoDo("chegada");
  const luzesDestino = [], fogos = [];
  let acesoDestino = 0, tFogos = -1;
  let pino = null, anel = null, pinoBaseY = 3, posAnel = null;
  if (chegTr) {
    const p = em(chegTr.ini + chegTr.L * 0.85);
    pino = new THREE.Group();
    const corpo = new THREE.Mesh(new THREE.ConeGeometry(2.3, 5.5, 24), new THREE.MeshBasicMaterial({ color: COR.m })); corpo.rotation.x = Math.PI; corpo.position.y = 2.75;
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), new THREE.MeshBasicMaterial({ color: COR.m })); cabeca.position.y = 6;
    const miolo = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x0a0c22 })); miolo.position.set(0, 6, 0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBrilho, color: COR.m, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(22, 22, 1); halo.position.y = 5;
    pino.add(corpo, cabeca, miolo, halo);
    /* ---------- o destino: a rodovia termina numa praça em frente ao prédio "Seu site no ar" ---------- */
    const fimP = A[A.length - 1], hF = fimP.h;
    const aqui = (dist, off = 0, alt = 0) => new THREE.Vector3(fimP.x + Math.sin(hF) * dist + Math.cos(hF) * off, fimP.y + alt, fimP.z - Math.cos(hF) * dist + Math.sin(hF) * off);
    chegTr.ponto = aqui(chegTr.marco - TOTAL);
    const virado = anguloFrente(hF);
    const semNevoa = (m) => { m.fog = false; return m; };
    /* praça circular com anéis neon */
    const praca = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 0.4, 64), new THREE.MeshBasicMaterial({ color: 0x0d1030 }));
    praca.position.copy(aqui(20, 0, 0.05)); cena.add(praca);
    [[25.6, 26, COR.c], [17, 17.4, COR.m], [8, 8.3, COR.r]].forEach(([r0, r1, cor]) => {
      const an = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72), semNevoa(aditivo(cor, 0.9))); an.rotation.x = -Math.PI / 2; an.position.copy(aqui(20, 0, 0.3)); cena.add(an);
    });
    /* faixa xadrez de chegada no fim da pista */
    const texX = textura(tela(64, 16, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#eef1ff" : "#05060f"; g.fillRect(i * 4, j * 4, 4, 4); } }));
    const faixaX = new THREE.Mesh(new THREE.PlaneGeometry(LARG + 2, 2.4), new THREE.MeshBasicMaterial({ map: texX }));
    faixaX.rotation.set(-Math.PI / 2, 0, -hF); faixaX.position.copy(aqui(-8, 0, 0.07)); cena.add(faixaX);
    /* pórtico de chegada sobre a pista */
    const cArco = tela(1024, 200, (g, w, h) => {
      g.fillStyle = "#070920"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#ff3df2"; g.lineWidth = 8; g.shadowColor = "#ff3df2"; g.shadowBlur = 24; g.strokeRect(10, 10, w - 20, h - 20); g.shadowBlur = 0;
      g.fillStyle = "#ff3df2"; g.font = "500 40px 'JetBrains Mono', monospace"; g.fillText("KM 11", 50, 112);
      g.fillStyle = "#ffffff"; g.font = "800 84px 'Plus Jakarta Sans', sans-serif"; g.fillText("DESTINO", 250, 130);
    });
    const tArco = textura(cArco), dArco = chegTr.marco - distQuadro(chegTr.cena) - TOTAL - 9;   // logo antes da parada: passa por cima na chegada
    [-1, 1].forEach((sl) => { const m = new THREE.Mesh(caixa, matEscuro); m.position.copy(aqui(dArco, sl * (LARG / 2 + 2), 6)); m.rotation.y = -hF; m.scale.set(0.8, 12, 0.8); cena.add(m); });
    const arco = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.75), semNevoa(new THREE.MeshBasicMaterial({ map: tArco, side: THREE.DoubleSide })));
    arco.position.copy(aqui(dArco, 0, 12.5)); arco.rotation.y = virado; cena.add(arco);
    /* a sede "Seu site no ar": torre em degraus sobre um embasamento de colunas de luz, asas laterais, arco de neon,
       espelhos d'água e fachos no céu. Acende de baixo para cima quando a estrada chega e depois fica acesa. */
    const bloco = (dist, off, y, w, h, dp, mat) => { const m = new THREE.Mesh(caixa, mat); m.position.copy(aqui(dist, off, y)); m.rotation.y = -hF; m.scale.set(w, h, dp); cena.add(m); return m; };
    const plano = (dist, off, y, w, h, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.copy(aqui(dist, off, y)); m.rotation.y = virado; cena.add(m); return m; };
    /* cada luz tem uma ordem (altura) para acender */
    const luz = (mat, ordem, cheio = mat.opacity) => { mat.transparent = true; mat.fog = false; luzesDestino.push({ mat, ordem, cheio }); return mat; };
    const neon = (cor, ordem) => luz(new THREE.MeshBasicMaterial({ color: cor }), ordem, 1);
    const fachada = (rx, ry, cor) => { const t = texJanelas.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return semNevoa(new THREE.MeshBasicMaterial({ map: t, color: cor })); };
    const matCorpo = fachada(4, 4, 0xcbbcff), matAlto = fachada(3, 1.4, 0xd8c8ff), matAsa = fachada(2, 3, 0x9d92e6), matBase = semNevoa(new THREE.MeshBasicMaterial({ color: 0x0e1034 }));
    /* arco de neon atrás da torre */
    [[37, 0.55, COR.m, 0.55, 0.95], [39.4, 0.22, COR.c, 0.6, 0.8]].forEach(([r, e, cor, ord, op]) => { const an = new THREE.Mesh(new THREE.TorusGeometry(r, e, 8, 96), luz(new THREE.MeshBasicMaterial({ color: cor }), ord, op)); an.position.copy(aqui(75, 0, 33)); an.rotation.y = virado; cena.add(an); });
    plano(76, 0, 36, 120, 96, luz(aditivo(COR.r, 0.5, texBrilho), 0.5));
    /* asas em degraus */
    [[27, 13, 36], [40, 12, 25], [51.5, 10, 16]].forEach(([off, w, h], k) => [-1, 1].forEach((sl) => {
      bloco(66 + k * 2, sl * off, h / 2, w, h, 16, matAsa);
      bloco(58 + k * 2, sl * off, h + 0.2, w + 0.4, 0.4, 0.4, neon(sl < 0 ? COR.c : COR.m, 0.3 - k * 0.08));
      [-1, 1].forEach((b) => bloco(57.9 + k * 2, sl * off + (b * w) / 2, h / 2, 0.24, h, 0.24, neon(sl < 0 ? COR.c : COR.m, 0.28 - k * 0.08)));
    }));
    /* torre */
    bloco(63, 0, 28, 34, 36, 22, matCorpo); bloco(64, 0, 51, 25, 10, 17, matAlto); bloco(65, 0, 59.5, 15, 7, 12, matAlto);
    [[34, 46, 51.9, COR.c, 0.6], [25, 56, 55.4, COR.r, 0.75], [15, 63, 58.9, COR.m, 0.88]].forEach(([w, y, z, cor, ord]) => bloco(z, 0, y, w + 0.6, 0.5, 0.5, neon(cor, ord)));
    [[17, 28, 36, 51.9, COR.c, 0.4], [12.5, 51, 10, 55.4, COR.r, 0.7], [7.5, 59.5, 7, 58.9, COR.m, 0.82]].forEach(([x, y, h, z, cor, ord]) => [-1, 1].forEach((sl) => bloco(z, sl * x, y, 0.4, h, 0.4, neon(cor, ord))));
    /* embasamento com colunas de luz e escadaria */
    bloco(58, 0, 5.5, 62, 11, 26, matBase);
    bloco(44.9, 0, 11.1, 62.6, 0.45, 0.4, neon(COR.m, 0.16));
    for (let k = 0; k < 18; k++) { const x = -29.5 + k * (59 / 17); if (Math.abs(x) < 8) continue; bloco(44.9, x, 5.3, 0.5, 9.6, 0.3, luz(new THREE.MeshBasicMaterial({ color: k < 9 ? COR.c : COR.m }), 0.1, 0.8)); }
    [0, 1, 2].forEach((k) => { bloco(41 + k * 1.3, 0, 0.35 + k * 0.45, 30 - k * 3, 0.5, 3, matBase); bloco(39.5 + k * 1.3, 0, 0.62 + k * 0.45, 30 - k * 3, 0.1, 0.12, neon(COR.r, 0.05)); });
    /* portal de entrada */
    const portal = textura(tela(256, 256, (g) => {
      const l = g.createLinearGradient(0, 20, 0, 256); l.addColorStop(0, "#ff8df6"); l.addColorStop(0.6, "#ffe3fb"); l.addColorStop(1, "#ffffff");
      g.fillStyle = l; g.beginPath(); g.moveTo(28, 256); g.lineTo(28, 120); g.arc(128, 120, 100, Math.PI, 0); g.lineTo(228, 256); g.fill();
      g.fillStyle = "rgba(60,14,84,.55)"; [78, 126, 174].forEach((x) => g.fillRect(x, 20, 4, 236)); g.fillRect(28, 116, 200, 4);
    }));
    plano(44.6, 0, 5.4, 11, 9.6, luz(new THREE.MeshBasicMaterial({ map: portal }), 0.02, 0.92));
    plano(44.3, 0, 5, 30, 22, luz(aditivo(COR.m, 0.5, texBrilho), 0.02));
    /* telão: um site no ar na fachada */
    const telaoTex = new THREE.TextureLoader().load("imagens/prints/estetica-n3-topo.webp"); telaoTex.anisotropy = 4;
    bloco(51.7, 0, 32.4, 29.6, 19, 0.5, neon(COR.c, 0.45));
    plano(51.3, 0, 32.4, 28.4, 17.75, luz(new THREE.MeshBasicMaterial({ map: telaoTex }), 0.5, 1));
    /* letreiro SEU SITE NO AR */
    const cLet = tela(2048, 300, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = "800 200px 'Plus Jakarta Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.shadowColor = "#ff3df2"; g.shadowBlur = 36; g.fillStyle = "#ffd9fb"; g.fillText("SEU SITE NO AR", w / 2, h / 2 + 10); g.shadowBlur = 0; g.fillStyle = "#ffffff"; g.fillText("SEU SITE NO AR", w / 2, h / 2 + 10);
    });
    const tLet = textura(cLet);
    bloco(50.4, 0, 16.6, 40, 6.4, 0.5, matBase); [13.3, 19.9].forEach((y) => bloco(50.1, 0, y, 40.4, 0.25, 0.3, neon(COR.m, 0.25)));
    plano(50, 0, 16.6, 41, 6, luz(new THREE.MeshBasicMaterial({ map: tLet, depthWrite: false }), 0.3, 1));
    /* fachos no céu */
    const texFacho = textura(tela(64, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 1 - y / h, l = 0.06 + v * 0.42, b = Math.max(0, 1 - Math.abs(x / w - 0.5) / l), i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255 * b * b * Math.pow(1 - v, 1.5); } g.putImageData(im, 0, 0); }));
    [[-48, 0.42, COR.c], [-30, 0.2, COR.r], [30, -0.2, COR.r], [48, -0.42, COR.m]].forEach(([off, inc, cor]) => {
      const geo = new THREE.PlaneGeometry(22, 120); geo.translate(0, 60, 0);
      const f = new THREE.Mesh(geo, luz(aditivo(cor, 0.4, texFacho), 0.9)); f.position.copy(aqui(78, off, 0)); f.rotation.set(0, virado, inc, "YXZ"); cena.add(f);
    });
    /* espelhos d'água com o reflexo da torre e jatos de luz */
    const texAgua = textura(tela(64, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, "rgba(255,120,240,.95)"); l.addColorStop(0.4, "rgba(120,90,255,.6)"); l.addColorStop(1, "rgba(41,236,255,.25)"); g.fillStyle = l; g.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 8 + Math.random() * 26, 1.4); } }));
    [-1, 1].forEach((sl) => {
      const agua = new THREE.Mesh(new THREE.PlaneGeometry(7, 34), luz(new THREE.MeshBasicMaterial({ map: texAgua }), 0.04, 0.6)); agua.rotation.set(-Math.PI / 2, 0, -hF); agua.position.copy(aqui(17, sl * 14, 0.34)); cena.add(agua);
      for (let k = 0; k < 5; k++) plano(5 + k * 6.4, sl * 14, 3.4, 2.6, 6.4, luz(aditivo(0xbfe9ff, 0.7, texFacho), 0.12));
    });
    /* fogos: estouram uma vez na chegada */
    [[-34, 74, COR.c], [36, 80, COR.m], [-14, 92, COR.a], [20, 98, COR.r], [-50, 60, COR.m], [52, 58, COR.c]].forEach(([off, y, cor], k) => {
      const n = 90, ps = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), t = i % 3 ? 1 : 0.62; ps.set([Math.cos(a) * r * t, u * t, Math.sin(a) * r * t], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(ps, 3));
      const pt = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, map: texBrilho, color: cor, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
      pt.position.copy(aqui(84, off, y)); pt.visible = false; pt.frustumCulled = false; cena.add(pt); fogos.push({ pt, y: pt.position.y, atraso: 0.5 + k * 0.32 });
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { tArco.needsUpdate = true; tLet.needsUpdate = true; });
    /* alfinete flutuando sobre o prédio */
    const pTopo = aqui(65, 0, 0);
    pinoBaseY = fimP.y + 64.2;
    pino.scale.setScalar(1);
    pino.traverse((o) => { if (o.material) o.material.fog = false; });
    pino.position.set(pTopo.x, pinoBaseY, pTopo.z); cena.add(pino);
    posAnel = aqui(20, 0, 0.35);
    miolo.position.set(-Math.sin(hF) * 2.1, 6, Math.cos(hF) * 2.1); miolo.material.color.setHex(0xffffff);
    anel = new THREE.Mesh(new THREE.RingGeometry(3, 3.6, 48), aditivo(COR.m, 0.8)); anel.rotation.x = -Math.PI / 2; if (posAnel) anel.position.copy(posAnel); cena.add(anel);
  }

  let luzAntena = null;
  /* ---------- o ponto de partida: terraço do arranha-céu da Highway ----------
     O topo do site acontece aqui em cima. Na passagem, a câmera gira em volta do prédio
     (heliponto em H e letreiro HIGHWAY) e mergulha até a rodovia lá embaixo. */
  const ALT_TORRE = 82, LADO_TORRE = 30;
  const baseTorre = em(110), centroTorre = lado(baseTorre, LARG / 2 + 92, 0);
  const torreY = ALT_TORRE;
  {
    const texTorre = texJanelas.clone(); texTorre.needsUpdate = true; texTorre.wrapS = texTorre.wrapT = THREE.RepeatWrapping; texTorre.repeat.set(3, 7);
    const corpo = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ map: texTorre, color: 0xb9a8ff }));
    corpo.position.set(centroTorre.x, ALT_TORRE / 2, centroTorre.z); corpo.rotation.y = -baseTorre.h; corpo.scale.set(LADO_TORRE, ALT_TORRE, LADO_TORRE); cena.add(corpo);
    /* laje do terraço */
    const laje = new THREE.Mesh(new THREE.BoxGeometry(LADO_TORRE + 1, 0.8, LADO_TORRE + 1), new THREE.MeshBasicMaterial({ color: 0x0c0f2c }));
    laje.position.set(centroTorre.x, torreY + 0.4, centroTorre.z); laje.rotation.y = -baseTorre.h; cena.add(laje);
    /* parapeito neon nas quatro bordas */
    const ladoT = (LADO_TORRE + 1) / 2;
    [[0, ladoT, LADO_TORRE + 1, 0.25, COR.c], [0, -ladoT, LADO_TORRE + 1, 0.25, COR.m], [ladoT, 0, 0.25, LADO_TORRE + 1, COR.r], [-ladoT, 0, 0.25, LADO_TORRE + 1, COR.c]].forEach(([ox, oz, sx, sz, cor]) => {
      const g = new THREE.Group(); g.position.set(centroTorre.x, torreY + 0.8, centroTorre.z); g.rotation.y = -baseTorre.h;
      const m = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: cor })); m.position.set(ox, 0.9, oz); m.scale.set(sx, 0.18, sz); g.add(m);
      const vidro = new THREE.Mesh(caixa, aditivo(cor, 0.1)); vidro.position.set(ox, 0.45, oz); vidro.scale.set(Math.max(sx, 0.05), 0.9, Math.max(sz, 0.05)); g.add(vidro);
      cena.add(g);
    });
    /* heliponto com o H da marca */
    const texHeli = textura(tela(512, 512, (g, w) => {
      g.clearRect(0, 0, w, w);
      g.strokeStyle = "#29ecff"; g.lineWidth = 16; g.shadowColor = "#29ecff"; g.shadowBlur = 30;
      g.beginPath(); g.arc(w / 2, w / 2, w * 0.42, 0, Math.PI * 2); g.stroke();
      const l = g.createLinearGradient(140, 0, 372, 0); l.addColorStop(0, "#29ecff"); l.addColorStop(0.5, "#b350ff"); l.addColorStop(1, "#ff3df2");
      g.fillStyle = l; g.shadowColor = "#b350ff"; g.shadowBlur = 26;
      g.fillRect(150, 130, 56, 252); g.fillRect(306, 130, 56, 252); g.fillRect(150, 228, 212, 56);
    }));
    const heli = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ map: texHeli, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    heli.rotation.set(-Math.PI / 2, 0, -baseTorre.h); heli.position.set(centroTorre.x, torreY + 0.85, centroTorre.z); cena.add(heli);
    /* letreiro HIGHWAY na borda de trás, virado para a cidade */
    const texLetreiro = textura(tela(2048, 400, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = "900 300px 'Archivo', 'Arial Black', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      const l = g.createLinearGradient(200, 0, w - 200, 0); l.addColorStop(0, "#29ecff"); l.addColorStop(0.35, "#4d8dff"); l.addColorStop(0.65, "#b350ff"); l.addColorStop(1, "#ff3df2");
      g.lineWidth = 12; g.strokeStyle = l; g.shadowColor = "#b350ff"; g.shadowBlur = 40; g.strokeText("HIGHWAY", w / 2, h / 2 + 12);
      g.shadowBlur = 0; g.lineWidth = 5; g.strokeStyle = "rgba(255,255,255,.85)"; g.strokeText("HIGHWAY", w / 2, h / 2 + 12);
    }));
    const matLetreiro = new THREE.MeshBasicMaterial({ map: texLetreiro, transparent: true, side: THREE.FrontSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const letreiro = new THREE.Mesh(new THREE.PlaneGeometry(30, 5.9), matLetreiro);
    const letreiroVerso = new THREE.Mesh(new THREE.PlaneGeometry(30, 5.9), matLetreiro); letreiroVerso.rotation.y = Math.PI; letreiro.add(letreiroVerso);
    const fundoTorre = lado(baseTorre, LARG / 2 + 92 + ladoT - 1, 0);
    letreiro.position.set(fundoTorre.x, torreY + 5.6, fundoTorre.z); letreiro.rotation.y = -baseTorre.h + Math.PI / 2; cena.add(letreiro);
    [-11, 0, 11].forEach((o) => { const m = new THREE.Mesh(caixa, matEscuro); m.position.copy(letreiro.position); m.rotation.y = letreiro.rotation.y; m.translateX(o); m.position.y = torreY + 1.6; m.scale.set(0.25, 2.4, 0.25); cena.add(m); });
    /* casa de máquinas, caixa d'água e antena com luz piscando */
    const casa = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: 0x151a42 })); casa.position.set(centroTorre.x, torreY + 2.2, centroTorre.z); casa.rotation.y = -baseTorre.h; casa.translateX(-10); casa.translateZ(-9); casa.scale.set(6, 3.6, 5); cena.add(casa);
    const antena = new THREE.Mesh(caixa, matEscuro); antena.position.copy(casa.position); antena.position.y = torreY + 9; antena.scale.set(0.3, 11, 0.3); cena.add(antena);
    luzAntena = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBrilho, color: 0xff3355, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    luzAntena.position.set(antena.position.x, torreY + 14.8, antena.position.z); luzAntena.scale.set(4, 4, 1); cena.add(luzAntena);
    /* brilho do letreiro refletido no terraço */
    const reflexo = new THREE.Mesh(new THREE.PlaneGeometry(34, 14), aditivo(COR.r, 0.18, texBrilho)); reflexo.rotation.set(-Math.PI / 2, 0, -baseTorre.h); reflexo.position.set(fundoTorre.x, torreY + 0.86, fundoTorre.z); cena.add(reflexo);
  }

  /* ---------- trânsito: carros de verdade, com lataria, cabine, faróis, lanternas e neon por baixo ---------- */
  cena.add(new THREE.HemisphereLight(0x9aa6ff, 0x2a0a3a, 1.15));
  const sol = new THREE.DirectionalLight(0xff8ff0, 0.55); sol.position.set(-1, 2, 1); cena.add(sol);
  const NC = leve ? 22 : 46;
  const coresLataria = [0x1b2056, 0x2a1450, 0x0f1230, 0x3a1048, 0xd8dcf0, 0x14304a, 0x501030, 0x22264a];
  const carros = Array.from({ length: NC }, (_, k) => {
    const vem = k % 2 === 0;
    return { d: Math.random() * TOTAL, off: vem ? (k % 4 ? -2 : -6) : 6, v: vem ? -rnd(26, 38) : rnd(14, 24), vem, tipo: k % 5 === 0 ? 1 : 0, neon: k % 3 };
  });
  const matCarro = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const matVidro = new THREE.MeshBasicMaterial({ color: 0x0a0d24 });
  const iLataria = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.62, 4.4), matCarro, NC);
  const iCapo = new THREE.InstancedMesh(new THREE.BoxGeometry(1.92, 0.22, 4.2), matCarro, NC);
  const iCabine = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.6, 2.1), matVidro, NC);
  const iTeto = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.08, 1.8), matCarro, NC);
  const iRodas = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.38, 2.12, 12), new THREE.MeshBasicMaterial({ color: 0x05060f }), NC * 2);
  const iNeon = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texBrilho, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), NC);
  const texCone = textura(tela(128, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = y / h, larg = 0.1 + v * 0.42, dx = Math.abs(x / w - 0.5);
      const borda = Math.max(0, 1 - dx / larg); const a = Math.pow(borda, 1.6) * Math.pow(1 - v, 1.4) * Math.min(1, v * 6);
      const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
  }));
  const iFacho = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texCone, color: 0xdff6ff, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), NC);
  const neonCores = [new THREE.Color(COR.c), new THREE.Color(COR.m), new THREE.Color(COR.r)];
  carros.forEach((c, k) => {
    const cor = new THREE.Color(coresLataria[k % coresLataria.length]);
    iLataria.setColorAt(k, cor); iCapo.setColorAt(k, cor); iTeto.setColorAt(k, cor);
    iNeon.setColorAt(k, neonCores[c.neon]);
  });
  [iLataria, iCapo, iCabine, iTeto, iRodas, iNeon, iFacho].forEach((m) => { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cena.add(m); });
  /* lentes redondas dos faróis (2 por carro) e faixa de LED das lanternas */
  const iLente = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20), new THREE.MeshBasicMaterial({ color: 0xf4fbff }), NC * 2);
  const iAnel = new THREE.InstancedMesh(new THREE.TorusGeometry(0.24, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color: 0x9feaff }), NC * 2);
  const iLed = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.1, 0.05), new THREE.MeshBasicMaterial({ color: 0xff2a5a }), NC);
  const iDrl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0xbff3ff }), NC);
  [iLente, iAnel, iLed, iDrl].forEach((m) => { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cena.add(m); });
  /* brilho suave em volta dos faróis e das lanternas: 4 pontos por carro */
  const geoLuzes = new THREE.BufferGeometry();
  const posL = new Float32Array(NC * 4 * 3), corL = new Float32Array(NC * 4 * 3);
  for (let k = 0; k < NC; k++) corL.set([0.95, 0.98, 1, 0.95, 0.98, 1, 1, 0.1, 0.3, 1, 0.1, 0.3], k * 12);
  geoLuzes.setAttribute("position", new THREE.BufferAttribute(posL, 3));
  geoLuzes.setAttribute("color", new THREE.BufferAttribute(corL, 3));
  const ptsLuzes = new THREE.Points(geoLuzes, new THREE.PointsMaterial({ size: 1.6, map: texHalo, opacity: 0.8, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  ptsLuzes.frustumCulled = false; cena.add(ptsLuzes);
  const obj = new THREE.Object3D(), v3 = new THREE.Vector3();
  const local = (x, y, z) => { v3.set(x, y, z); return v3.applyMatrix4(obj.matrix); };
  const moverCarros = (dt) => {
    carros.forEach((c, k) => {
      const VIA = TOTAL - 14;
      if (!reduz) c.d = (c.d + c.v * dt + VIA) % VIA;
      const p = em(c.d), base = lado(p, c.off, 0);
      const giro = -p.h + (c.vem ? Math.PI : 0);
      const pend = (em(c.d + 3).y - em(c.d - 3).y) / 6;
      obj.position.set(base.x, base.y, base.z); obj.rotation.set(c.vem ? -Math.atan(pend) : Math.atan(pend), giro, 0, "YXZ"); obj.scale.set(1, 1, 1); obj.updateMatrix();
      const m = obj.matrix.clone();
      const coloca = (inst, i, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => {
        tmp.position.set(x, y, z); tmp.rotation.set(rx, 0, 0); tmp.scale.set(sx, sy, sz); tmp.updateMatrix();
        tmp.matrix.premultiply(m); inst.setMatrixAt(i, tmp.matrix);
      };
      const longo = c.tipo ? 1.18 : 1;
      coloca(iLataria, k, 0, 0.62, 0, 1, 1, longo);
      coloca(iCapo, k, 0, 1.0, 0.25, 1, 1, longo * 0.9);
      coloca(iCabine, k, 0, 1.38, 0.35, 1, c.tipo ? 1.25 : 1, c.tipo ? 1.5 : 1);
      coloca(iTeto, k, 0, c.tipo ? 1.76 : 1.7, 0.35, 1, 1, c.tipo ? 1.5 : 1);
      coloca(iRodas, k * 2, 0, 0.38, -1.4 * longo, 1, 1, 1);
      coloca(iRodas, k * 2 + 1, 0, 0.38, 1.4 * longo, 1, 1, 1);
      iRodas.setMatrixAt(k * 2, (() => { tmp.position.set(0, 0.38, -1.4 * longo); tmp.rotation.set(0, 0, Math.PI / 2); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); return tmp.matrix.premultiply(m); })());
      iRodas.setMatrixAt(k * 2 + 1, (() => { tmp.position.set(0, 0.38, 1.4 * longo); tmp.rotation.set(0, 0, Math.PI / 2); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); return tmp.matrix.premultiply(m); })());
      coloca(iNeon, k, 0, 0.06, 0, 3.6, 6.4, 1, -Math.PI / 2);
      coloca(iFacho, k, 0, 0.07, -2.2 * longo - 6.6, 6.4, 13, 1, -Math.PI / 2);
      const fr = -2.21 * longo, tr = 2.21 * longo;
      [-0.62, 0.62].forEach((x, j) => {
        coloca(iLente, k * 2 + j, x, 0.76, fr - 0.02, 1, 1, 1, Math.PI / 2);
        coloca(iAnel, k * 2 + j, x, 0.76, fr - 0.03, 1, 1, 1, 0);
      });
      coloca(iDrl, k, 0, 0.98, fr - 0.01, 1, 1, 1);
      coloca(iLed, k, 0, 0.82, tr + 0.01, 1, 1, 1);
      let q = local(-0.62, 0.76, fr - 0.3); posL.set([q.x, q.y, q.z], k * 12);
      q = local(0.62, 0.76, fr - 0.3); posL.set([q.x, q.y, q.z], k * 12 + 3);
      q = local(-0.75, 0.78, tr); posL.set([q.x, q.y, q.z], k * 12 + 6);
      q = local(0.75, 0.78, tr); posL.set([q.x, q.y, q.z], k * 12 + 9);
    });
    [iLataria, iCapo, iCabine, iTeto, iRodas, iNeon, iFacho, iLente, iAnel, iLed, iDrl].forEach((mm) => { mm.instanceMatrix.needsUpdate = true; });
    geoLuzes.attributes.position.needsUpdate = true;
  };

  /* ---------- rolagem → posição na estrada ---------- */
  let ancoras = [];
  /* "anda e para": enquanto uma seção está na tela, a estrada fica parada num ponto de vista do cenário dela.
     A estrada só anda na passagem de uma seção para a próxima (quando a próxima entra na tela). */
  /* ---------- paradas ----------
     Ao carregar, ficam exatamente a INTERVALO uma da outra. Se a janela mudar de tamanho, só a distância de enquadrar se ajusta. */
  const paradas = [];
  const calcularParadas = () => {
    paradas.length = 0;
    if (window.HighwayFoco) window.HighwayFoco.etapas.forEach((e) => { e.parada = undefined; });
    TRECHOS.forEach((tr) => {
      if (!tr.cena) return;
      const D = distQuadro(tr.cena), t = tr.ponto || lado(em(tr.marco), 0);
      tr.parada = tr.marco - D;
      const c = lado(em(tr.parada), 2.6, 3.4), real = Math.hypot(t.x - c.x, t.z - c.z);
      const meio = (Math.atan2(t.y + tr.cena.topo - c.y, real) + Math.atan2(t.y + 0.5 - c.y, real)) / 2;
      paradas.push({ sel: tr.sel, d: tr.parada, alvo: t, incl: Math.tan(meio), dist: D });
    });
    TRECHOS[12].parada = TRECHOS[11].parada;
  };
  const medirAncoras = () => {
    calcularParadas();
    const sy = window.scrollY, vh = window.innerHeight;
    const maxS = Math.max(1, document.documentElement.scrollHeight - vh);
    const stP = window.ScrollTrigger ? window.ScrollTrigger.getAll().find((t) => t.pin && t.trigger && t.trigger.id === "hero") : null;
    ancoras = [{ s: 0, d: D_POUSO, fixo: true }];
    let ultS = stP && stP.end > 2 ? stP.end : 0, dAnt = D_POUSO;
    if (ultS) ancoras.push({ s: ultS, d: D_POUSO, fixo: true });
    TRECHOS.forEach((tr, i) => {
      if (i === 0) return;
      const el = $(tr.sel); if (!el) return;
      const T = el.getBoundingClientRect().top + sy;
      const parada = Math.max(dAnt, tr.parada !== undefined ? tr.parada : (tr.sel === ".rodape" ? TOTAL - 16 : tr.ini - 22));
      const s0 = clamp(T - vh * 0.95, ultS + 1, maxS);
      const s1 = clamp(T - vh * 0.12, s0 + 1, maxS + 0.5);
      ancoras.push({ s: s0, d: dAnt, fixo: true }, { s: s1, d: parada });
      ultS = s1; dAnt = parada;
    });
    ancoras.push({ s: maxS + 2, d: dAnt, fixo: true });
  };
  const suaveA = (t) => t * t * (3 - 2 * t);
  const dDaRolagem = (s) => {
    /* com os tópicos em foco, a estrada dirige até a parada do tópico da vez, sem depender de quanto se rolou */
    const foco = window.HighwayFoco;
    if (foco && foco.etapas.length) {
      const k = foco.alvo();
      if (k < 0) return paradas[0].d;
      const e = foco.etapas[k];
      if (e.parada === undefined) e.parada = paradas.find((p) => e.el.querySelector(p.sel)) || null;
      return e.parada ? e.parada.d : D_POUSO;
    }
    for (let k = 0; k < ancoras.length - 1; k++) {
      const a = ancoras[k], b = ancoras[k + 1];
      if (s < b.s) return a.d + suaveA(clamp((s - a.s) / (b.s - a.s), 0, 1)) * (b.d - a.d);
    }
    return ancoras[ancoras.length - 1].d;
  };

  /* ---------- câmera ---------- */
  let impulso = 0, passT = 0, passS = 0, focoS = 0, focoCss = -1, conta = 0, aquecer = 12;
  const veuFoco = document.querySelector(".estrada-veu");
  let velCam = 0;
  const VEL_MAX = 42, MACIO = 1.15, ACEL_MAX = 80;
  let dCam = D_POUSO, dAntes = D_POUSO, vel = 0, mx = 0, my = 0, alvoMx = 0, alvoMy = 0, tempo = 0;
  window.addEventListener("pointermove", (e) => { alvoMx = e.clientX / window.innerWidth - 0.5; alvoMy = e.clientY / window.innerHeight - 0.5; }, { passive: true });
  const olhar = new THREE.Vector3(), vMira = new THREE.Vector3();
  /* VOO DE ABERTURA: um movimento só, do terraço até a parada do primeiro tópico. A câmera recua por cima do heliponto,
     mostra o H, abre para a rodovia e pousa já enquadrada. O caminho é amostrado, alisado e reparametrizado para que
     deslocamento + giro do olhar andem sempre no mesmo passo: sem puxadas e sem correção no final. */
  let trajeto = null;
  const vTraj = new THREE.Vector3(), vOlhar = new THREE.Vector3();
  const montarTrajeto = () => {
    const C = new THREE.Vector3(centroTorre.x, torreY + 1, centroTorre.z);
    const longe = em(300), kz = window.innerWidth < 760 ? 1.35 : 1, OFF = LARG / 2 + 92;
    const dir0 = new THREE.Vector3(longe.x - C.x, 0, longe.z - C.z).normalize();
    const chega = paradas[0], fimPos = lado(em(chega.d), 2.6, 3.4);
    const fimMira = chega.alvo.clone().sub(fimPos); fimMira.y = 0; fimMira.setLength(26); fimMira.y = 26 * chega.incl; fimMira.add(fimPos);
    const d0 = C.clone().addScaledVector(dir0, 14); d0.y = torreY + 7.5;
    const P = (off, d, alt) => lado(em(d), off, alt);
    const pts = [d0, P(OFF - 4, 112, torreY + 17), P(OFF - 14, 110 - 26 * kz, torreY + 24 * kz), P(OFF - 50, 60, torreY + 14), P(26, 62, 60), P(6, 84, 35), P(2.8, 118, 16), P(2.6, 160, 6.4), fimPos];
    const olh = [new THREE.Vector3(longe.x, 22, longe.z), P(OFF - 14, 170, 40), C.clone(), P(38, 128, 34).lerp(C, 0.35), P(6, 142, 8), P(1, 156, 4), P(1, 176, 3), P(1.6, 200, 3.6), fimMira];
    const cp = new THREE.CatmullRomCurve3(pts, false, "centripetal"), co = new THREE.CatmullRomCurve3(olh, false, "centripetal");
    const N = 360, pos = [], dir = [];
    for (let k = 0; k <= N; k++) { const p = cp.getPoint(k / N), o = co.getPoint(k / N).sub(p).normalize(); pos.push(p); dir.push(o); }
    const alisar = (v, raio) => v.map((_, k) => {
      const s = new THREE.Vector3(); let t = 0; const r = Math.min(raio, k, N - k);
      for (let j = -r; j <= r; j++) { const w = r ? Math.cos((j / (r + 1)) * Math.PI / 2) ** 2 : 1; s.addScaledVector(v[k + j], w); t += w; }
      return s.multiplyScalar(1 / t);
    });
    const pp = alisar(alisar(pos, 36), 36), dd = alisar(alisar(dir, 52), 52).map((v) => v.normalize());
    const passo = [0];
    for (let k = 1; k <= N; k++) passo.push(passo[k - 1] + Math.hypot(pp[k].distanceTo(pp[k - 1]), 115 * dd[k].angleTo(dd[k - 1])));
    trajeto = { pp, dd, passo, N };
  };
  const noTrajeto = (g) => {
    const { pp, dd, passo, N } = trajeto, x = g * passo[N];
    let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (passo[m] <= x) a = m; else b = m; }
    const f = clamp((x - passo[a]) / Math.max(1e-6, passo[b] - passo[a]), 0, 1);
    vTraj.lerpVectors(pp[a], pp[b], f); vOlhar.lerpVectors(dd[a], dd[b], f).normalize().multiplyScalar(60).add(vTraj);
  };

  const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const orbita = new THREE.Vector3(), alvoGiro = new THREE.Vector3();
  const posicionar = () => {
    const p = em(dCam), f = em(dCam + 26), atras = em(dCam - 10);
    const pos = lado(p, 2.6, 3.4);
    olhar.copy(lado(f, 1.2, 1.9));
    let rolagem = clamp(-(f.h - atras.h) * 0.5, -0.06, 0.06);
    /* perto da parada o olhar vai para o cenário dela; ao sair, volta para a pista */
    let mira = 0;
    for (const pa of paradas) {
      const x = pa.d - dCam;
      const w = x >= 0 ? suave(38, 1, x) : suave(-20, 0, x);
      if (w <= mira) continue;
      mira = w; vMira.copy(pa.alvo).sub(pos); vMira.y = 0; vMira.setLength(26); vMira.y = 26 * pa.incl; vMira.add(pos);
    }
    if (mira) { olhar.lerp(vMira, mira); rolagem *= 1 - mira; }
    /* topo e voo de abertura (ver montarTrajeto) */
    const g = passS;
    let modoTerraco = 0;
    if (g < 0.999) {
      if (!trajeto) montarTrajeto();
      noTrajeto(g);
      const inicio = 1 - suave(0, 0.25, g);
      vTraj.x += mx * 2 * inicio; vTraj.y -= my * inicio;
      vOlhar.x += mx * 9 * inicio; vOlhar.y -= my * 3 * inicio;
      pos.copy(vTraj); olhar.copy(vOlhar); rolagem = 0;
      modoTerraco = 1 - suave(0.45, 1, g);
    }
    cena.fog.density = DENS_NEVOA * (1 - modoTerraco) + 0.0032 * modoTerraco;
    cam.position.copy(pos);
    cam.lookAt(olhar);
    cam.rotateZ(rolagem);
    ceu.position.set(pos.x, 0, pos.z);
    horizonte.position.set(pos.x, pos.y - 3.4, pos.z);
    /* ao chegar, a câmera fecha no cenário: é a "entrada" no tópico */
    if (g < 0.999) { cam.fov = FOV_VIAGEM + (fovParada - FOV_VIAGEM) * suave(0.5, 1, g); cam.updateProjectionMatrix(); return; }
    const fov = FOV_VIAGEM + clamp(Math.abs(vel) * 0.18, 0, 4) + impulso * 3 - mira * (FOV_VIAGEM - fovParada);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * 0.12; cam.updateProjectionMatrix(); }
  };

  const ajustar = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  ajustar();
  window.addEventListener("resize", () => { ajustar(); medirAncoras(); trajeto = null; });
  medirAncoras();
  if (window.ScrollTrigger) window.ScrollTrigger.addEventListener("refresh", medirAncoras);
  window.addEventListener("load", medirAncoras);

  if (window.scrollY > window.innerHeight * 3) { passT = passS = 1; }
  let ultimo = performance.now(), visivel = true;
  document.addEventListener("visibilitychange", () => { visivel = !document.hidden; ultimo = performance.now(); });
  const quadro = () => {
    const agora = performance.now(), dt = Math.min((agora - ultimo) / 1000, 0.05); ultimo = agora;
    if (!visivel) return;
    tempo += dt;
    const alvo = dDaRolagem(window.scrollY);
    if (reduz) dCam = alvo;
    else {
      /* a câmera segue o ponto da rolagem com amortecimento crítico: arranca e freia aos poucos,
         sem passar do ponto nem dar ré. MACIO = segundos de freada; VEL_MAX segura o ritmo da viagem. */
      const falta = alvo - dCam, limite = VEL_MAX + Math.max(0, Math.abs(falta) - 60) * 0.6;
      const w = 2 / MACIO, puxa = clamp(falta, -limite * MACIO, limite * MACIO);
      const acel = w * w * puxa - 2 * w * velCam;
      /* só a arrancada tem teto; a freada é livre para nunca passar do ponto */
      velCam += (acel * velCam < 0 ? acel : clamp(acel, -ACEL_MAX, ACEL_MAX)) * dt;
      dCam += velCam * dt;
      if (Math.abs(falta) < 0.02 && Math.abs(velCam) < 0.05) { dCam = alvo; velCam = 0; }
    }
    /* no alto, a estrada já espera na primeira parada: o voo pousa nela, sem andar depois */
    if (passS < 0.98 && window.HighwayFoco && window.HighwayFoco.etapas.length && window.HighwayFoco.alvo() <= 0) { dCam = dAntes = alvo; velCam = 0; }
    vel = (dCam - dAntes) / Math.max(dt, 0.001); dAntes = dCam;
    mx += (alvoMx - mx) * 0.04; my += (alvoMy - my) * 0.04;
    passS += (passT - passS) * Math.min(1, dt * 7);
    if (Math.abs(passT - passS) < 0.0005) passS = passT;
    moverCarros(dt);
    if (cancelas.length) {
      cancelas.forEach((cc) => {
        const perto = dCam > dPraca - 80 + cc.atraso * 12;
        const alvoA = perto ? 1.35 : 0;
        cc.ang += (alvoA - cc.ang) * Math.min(1, dt * 2.6);
        cc.braco.rotation.z = cc.ang;
        cc.luz.material.color.setHex(cc.ang > 0.9 ? 0x3dffa2 : 0xff2a5a);
      });
    }
    if (pino) { pino.position.y = pinoBaseY; }
    /* destino: as luzes sobem pela fachada no fim da viagem; ao se afastar, apagam para acender de novo na volta */
    {
      const dist = TRECHOS[11].parada - dCam;
      const meta = reduz || dist < 34 ? 1 : dist > 78 ? 0 : acesoDestino;
      if (acesoDestino !== meta || !luzesDestino.pronto) {
        acesoDestino = reduz ? 1 : clamp(acesoDestino + Math.sign(meta - acesoDestino) * dt / (meta ? 1.9 : 0.4), 0, 1); luzesDestino.pronto = true;
        luzesDestino.forEach((l) => { l.mat.opacity = l.cheio * (0.08 + 0.92 * suave(l.ordem * 0.75, l.ordem * 0.75 + 0.2, acesoDestino)); });
      }
      if (!reduz && dist < 12 && tFogos === -1) tFogos = 0;
      if (dist > 78) tFogos = -1;
      if (tFogos >= 0 && tFogos < 6) {
        tFogos += dt;
        fogos.forEach((f) => { const t = (tFogos - f.atraso) / 2.2; f.pt.visible = t > 0 && t < 1; if (f.pt.visible) { f.pt.scale.setScalar(20 * (1 - Math.pow(1 - t, 3))); f.pt.position.y = f.y - 7 * t * t; f.pt.material.opacity = Math.min(1, t * 12) * Math.pow(1 - t, 1.3); } });
      }
    }
    const fAlvo = window.HighwayFoco ? window.HighwayFoco.valor() : 0;
    focoS += (fAlvo - focoS) * Math.min(1, dt * 7);
    if (Math.abs(fAlvo - focoS) < 0.004) focoS = fAlvo;
    const fc = Math.round(focoS * 100) / 100;
    if (fc !== focoCss) {
      focoCss = fc;
      cv.style.filter = fc ? `blur(${(fc * (leve ? 8 : 13)).toFixed(1)}px) saturate(${(1 - fc * 0.5).toFixed(2)}) brightness(${(1 - fc * 0.5).toFixed(2)})` : "";
      cv.style.transform = fc ? `scale(${(1 + fc * 0.06).toFixed(3)})` : "";
      if (veuFoco) veuFoco.style.setProperty("--foco", fc);
    }
    /* prepara o desfoque logo na abertura, para a primeira chegada não engasgar */
    if (aquecer > 0 && !fc) cv.style.filter = --aquecer ? "blur(3px) saturate(.9) brightness(.9)" : "";
    posicionar();
    /* desfocada, a estrada não precisa de todos os quadros */
    if (focoS === 1 && Math.abs(vel) < 0.5 && ++conta % 2) return;
    renderer.render(cena, cam);
  };
  if (window.gsap) window.gsap.ticker.add(quadro);
  else { const loop = () => { quadro(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

  window.HighwayEstrada = { medirAncoras, trechos: TRECHOS, paradas, total: TOTAL, impulso: (v) => { impulso = clamp(v, 0, 1); }, estado: () => ({ voo: Math.abs(1 - passS), cam: [cam.position.x, cam.position.y, cam.position.z, cam.quaternion.x, cam.quaternion.y, cam.quaternion.z, cam.quaternion.w, cam.fov], d: dCam, v: vel, alvo: dDaRolagem(window.scrollY) }), saltar: () => { const a = dDaRolagem(window.scrollY); dCam = dAntes = a; velCam = 0; vel = 0; passS = passT; }, passagem: (v) => { passT = clamp(v, 0, 1); } };
})();
