/* =========================================================
   HIGHWAY AGÊNCIA · animações e interações
   GSAP + ScrollTrigger + Lenis (carregados por CDN no index.html)
   ========================================================= */
(() => {
  "use strict";

  /* Ajustes rápidos */
  const ABERTURA = true;            // tela de entrada com o logo (só na 1ª visita da sessão)
  const WPP = "5543984124448";      // WhatsApp da Highway

  const raiz = document.documentElement;
  raiz.classList.add("js");
  const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fino = window.matchMedia("(pointer: fine)").matches;
  const temGSAP = !!(window.gsap && window.ScrollTrigger);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const linkWpp = (msg) => `https://wa.me/${WPP}?text=${encodeURIComponent(msg)}`;
  const animar = temGSAP && !reduz;

  if (temGSAP) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.defaults({ ease: "power3.out" });
  }

  /* entrada ao rolar: fromTo com valores finais explícitos (sobrevive aos refresh do ScrollTrigger) */
  const CONF = ["duration", "stagger", "ease", "delay", "scrollTrigger", "onComplete"];
  const entrar = (alvo, vars) => {
    /* o tópico já surge inteiro; uma segunda entrada por cima fazia o conteúdo piscar */
    if (vars.scrollTrigger && raiz.classList.contains("com-foco")) { const els = gsap.utils.toArray(alvo); if (els.length && els.every((x) => x.closest(".etapa"))) return null; }
    const de = {}, para = {};
    Object.keys(vars).forEach((k) => {
      if (CONF.includes(k)) para[k] = vars[k];
      else { de[k] = vars[k]; para[k] = k === "opacity" || k === "scale" ? 1 : 0; }
    });
    return gsap.fromTo(alvo, de, para);
  };

  /* ---------- rolagem suave (Lenis, só no computador) ---------- */
  let lenis = null;
  if (animar && fino && window.Lenis) {
    lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.95, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  let viajando = false;
  /* ---------- viagem x foco ----------
     A rolagem só escolhe QUAL tópico está na vez. A troca em si roda no tempo e vai até o fim sozinha:
     o tópico some, a estrada dirige até a próxima parada, desfoca, e o próximo tópico surge uma única vez.
     Assim não existe tópico pela metade, por mais devagar (ou de volta) que se role. */
  const foco = (() => {
    const ENTRA = 0.7, SAI = 0.38;      // segundos para surgir e para sumir
    const ESPERA = fino ? 1500 : 1000;                // no máximo quanto o tópico aguarda a estrada chegar (ms)
    const etapas = animar ? $$(".etapa").map((el) => ({ el, sec: el.firstElementChild, topo: 0, alt: 0, vis: 0, frente: false, chave: "" })) : [];
    const N = etapas.length;
    let vh = window.innerHeight, fimHero = 0, iniHero = 0;
    if (!N) return { etapas, medir() {}, valor: () => 0, altura: () => vh, alvo: () => -1, topoDe: (el) => el.getBoundingClientRect().top + window.scrollY, abrir() {}, sincronizar() {} };
    raiz.classList.add("com-foco");
    let zona = -1, alvo = -1, desde = 0, aberta = -1, valor = 0, antes = performance.now();
    let yAntes = window.scrollY, paradoDesde = 0, deslizou = false;
    /* um giro na roda ao fim do tópico já leva ao próximo: a página vai até lá e segura até ele aparecer,
       para ninguém passar direto por um tópico sem ver */
    let chegouEm = 0, roda = -9999, dedo = false, preso = 0, cheioEm = 0;
    window.addEventListener("wheel", () => { roda = performance.now(); }, { passive: true });
    window.addEventListener("touchstart", () => { dedo = true; }, { passive: true });
    ["touchend", "touchcancel"].forEach((t) => window.addEventListener(t, () => { dedo = false; paradoDesde = performance.now(); }, { passive: true }));
    /* TRAVA: dentro do tópico a roda rola só o conteúdo dele. Na borda, é preciso empurrar FORCA pixels para sair,
       o mesmo tanto em todos; se a pessoa para, o empurrão se desfaz. O aviso mostra para onde vai e quanto falta. */
    const FORCA = 520;
    let empurra = 0, sentido = 0, ultRoda = 0, calmo = false;
    const aviso = $("#seguir"), avisoNome = $("#seguirNome");
    const nomes = etapas.map((e) => { const k = $(".km", e.el), b = k && $("b", k); return b ? `${b.textContent.trim()} · ${k.textContent.replace(b.textContent, "").trim()}` : ""; });
    const avisar = (p, para) => {
      if (!aviso) return;
      const nome = para < 0 ? "Início" : nomes[para];
      const on = p > 0.02 && nome !== undefined;
      aviso.classList.toggle("on", on);
      if (on) { avisoNome.textContent = `${para < alvo ? "↑" : "↓"} ${nome}`; aviso.style.setProperty("--p", Math.min(1, p).toFixed(3)); }
    };
    const bordas = (i) => { const e = etapas[i], lo = Math.ceil(e.topo + 1); return [lo, i === N - 1 ? Infinity : Math.max(lo, Math.floor(e.topo + e.alt - vh - 1))]; };
    /* devolve true quando a rolagem foi consumida pela trava */
    const empurrar = (delta) => {
      const agora = performance.now();
      if (agora - ultRoda > 150 || (cheioEm && agora - cheioEm > 1300)) calmo = true;   // descarta o embalo de quem acabou de chegar
      ultRoda = agora;
      if (preso || voando) return true;
      if (alvo <= 0 && window.scrollY < etapas[0].topo - vh * 0.12) {
        if (delta < 0 && window.scrollY <= iniHero + 2) return false;
        if (delta > 0 && window.scrollY + delta < iniHero - 2) return false;
        voar(Math.sign(delta)); return true;
      }
      if (alvo < 0 || !naZona()) return false;
      if (aberta !== alvo || etapas[alvo].vis < 1) return agora - desde < (alvo === N - 1 ? 7500 : 3500);
      if (!calmo) return true;
      const [lo, hi] = bordas(alvo), agoraY = lenis.targetScroll === undefined ? window.scrollY : lenis.targetScroll;
      const dir = Math.sign(delta), borda = dir > 0 ? hi : lo;
      if ((borda - agoraY) * dir > 3) {
        empurra = 0;
        if ((agoraY + delta - borda) * dir <= 0) return false;
        lenis.scrollTo(borda, { duration: 0.5 }); return true;
      }
      if (dir !== sentido) { empurra = 0; sentido = dir; }
      empurra += Math.min(140, Math.abs(delta));
      if (empurra >= FORCA) { empurra = 0; levar(alvo, alvo + dir); }
      return true;
    };
    if (lenis) {
      window.addEventListener("wheel", (ev) => {
        if (ev.ctrlKey || ocupado() || Math.abs(ev.deltaX) > Math.abs(ev.deltaY) || !ev.deltaY) return;
        if (empurrar(ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? vh : 1))) { ev.preventDefault(); ev.stopImmediatePropagation(); }
      }, { passive: false, capture: true });
      const TECLAS = { ArrowDown: 130, ArrowUp: -130, PageDown: 520, PageUp: -520, " ": 520 };
      window.addEventListener("keydown", (ev) => {
        const d = TECLAS[ev.key];
        if (!d || ev.ctrlKey || ev.altKey || ev.metaKey || ocupado() || ev.target.closest("input, textarea, select, button, a, summary, [role=slider], .cf, #pista")) return;
        calmo = true; let resta = Math.abs(d), usou = false;
        while (resta > 0) { const parte = Math.min(130, resta); if (empurrar(Math.sign(d) * (ev.shiftKey && ev.key === " " ? -1 : 1) * parte)) usou = true; else break; resta -= parte; }
        if (usou) ev.preventDefault();
      });
    }
    const ocupado = () => viajando || raiz.matches(".menu-aberto, .visor-aberto");
    const soltar = () => { if (!preso) return; preso = 0; if (lenis && !ocupado()) lenis.start(); };
    const levar = (de, para) => {
      if (para < 0) { voar(-1); return; }
      const e = etapas[para]; if (!e) return;
      const destino = Math.ceil(de < para ? e.topo + 1 : e.topo + e.alt - vh - 1);
      preso = performance.now();
      lenis.scrollTo(destino, { duration: 0.9, lock: true, force: true, onComplete: () => { if (preso) lenis.stop(); } });
    };
    /* VOO DE ABERTURA: um giro na roda (ou um deslize) e a página vai sozinha do topo ao KM 02, ou de volta */
    const VOO = 6.2, VOLTA = 4.2;
    let voando = 0, sentidoVoo = 1, voo = null;
    const pousou = () => {
      voando = 0; voo = null; raiz.classList.remove("voando");
      if (lenis) { if (alvo >= 0) { preso = performance.now(); lenis.stop(); } else if (!ocupado()) lenis.start(); }
    };
    const voar = (dir) => {
      if (voando || ocupado()) return;
      const de = window.scrollY, ate = dir > 0 ? Math.ceil(etapas[0].topo + 1) : iniHero, todo = Math.max(1, etapas[0].topo - iniHero);
      const T = Math.max(1.2, (dir > 0 ? VOO : VOLTA) * Math.sqrt(Math.abs(ate - de) / todo));
      voando = performance.now(); sentidoVoo = dir; raiz.classList.add("voando");
      if (lenis) lenis.stop();
      const o = { y: de };
      voo = gsap.to(o, { y: ate, duration: T, ease: "sine.inOut", onUpdate: () => { if (lenis) lenis.scrollTo(o.y, { immediate: true, force: true }); else window.scrollTo(0, o.y); }, onComplete: pousou });
    };
    const macio = (t) => t * t * (3 - 2 * t);
    const limpar = () => etapas.forEach((e) => { e.el.style.transform = ""; e.chave = ""; });
    const medir = () => {
      limpar();
      vh = window.innerHeight;
      etapas.forEach((e) => { e.sec.style.top = Math.min(0, vh - e.sec.offsetHeight) + "px"; });
      etapas.forEach((e) => { const r = e.el.getBoundingClientRect(); e.topo = r.top + window.scrollY; e.alt = r.height; });
      const h = ScrollTrigger.getAll().find((t) => t.pin && t.trigger && t.trigger.id === "hero");
      fimHero = h ? h.end : 0; iniHero = h ? Math.max(0, Math.ceil(h.start)) : 0;
    };
    /* zona = tópico cuja área está na tela; entre duas zonas, o alvo é sempre o próximo no sentido da rolagem */
    const localizar = (y) => {
      const folga = vh * 0.03;
      let dentro = null;
      if (y <= fimHero + 2) dentro = -1;
      for (let i = 0; i < N && dentro === null; i++) {
        const e = etapas[i], f = alvo === i ? folga : 0;
        if (y >= e.topo - vh * 0.12 - f && (i === N - 1 || y <= e.topo + e.alt - vh + vh * 0.03 + f)) dentro = i;
      }
      if (dentro !== null) { zona = dentro; return dentro; }
      let prox = etapas.findIndex((e) => y < e.topo); if (prox < 0) prox = N - 1;
      return zona < prox ? prox : prox - 1;
    };
    const naZona = () => zona === alvo;
    const aplicar = () => {
      const y = window.scrollY, agora = performance.now(), dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
      const Ev = window.HighwayEstrada;
      if (Ev && Ev.passagem) Ev.passagem((y - iniHero) / Math.max(1, etapas[0].topo - iniHero));
      /* ficou no meio do voo (toque, teclado, barra de rolagem): completa sozinho no sentido em que ia */
      if (Math.abs(y - yAntes) > 0.5 && !voando) sentidoVoo = y > yAntes ? 1 : -1;
      if (!voando && !preso && !dedo && !ocupado() && y > iniHero + 6 && y < etapas[0].topo - vh * 0.12) voar(sentidoVoo);
      const novo = localizar(y);
      if (novo !== alvo) {
        const de = alvo;
        alvo = novo; desde = agora; aberta = -1; calmo = false; empurra = 0;
        if (lenis && !preso && !voando && !ocupado() && agora - roda < 700 && alvo >= 0 && Math.abs(alvo - de) === 1) levar(de, alvo);
      }
      if (aberta === alvo && alvo >= 0 && etapas[alvo].vis === 1) { if (!cheioEm) cheioEm = agora; } else cheioEm = 0;
      if (preso && ((cheioEm && agora - cheioEm > 300) || agora - preso > (alvo === N - 1 ? 7500 : 3500))) soltar();
      /* só abre com a pessoa na área do tópico e a estrada praticamente na parada */
      if (alvo >= 0 && aberta !== alvo && naZona()) {
        const E = window.HighwayEstrada, est = E && E.estado ? E.estado() : null;
        const outroSaindo = etapas.some((e, i) => i !== alvo && e.vis > 0.02);
        /* no destino, a estrada chega e o prédio aparece inteiro antes de o tópico abrir */
        const ultimo = alvo === N - 1;
        if (est && ultimo && Math.abs(est.alvo - est.d) > 6) chegouEm = 0; else if (!chegouEm) chegouEm = agora;
        const perto = !est || (ultimo ? chegouEm && agora - chegouEm > 1100 : Math.abs(est.alvo - est.d) < 32 && est.voo < 0.03);
        if (!outroSaindo && !(voando && est && est.voo > 0.03) && (perto || agora - desde > (ultimo ? 6500 : ESPERA))) { aberta = alvo; etapas[alvo].el.dispatchEvent(new CustomEvent("topico:abriu")); }
      }
      /* parou no meio da estrada: a página desliza sozinha até o tópico da vez */
      if (Math.abs(y - yAntes) > 0.5) { paradoDesde = agora; deslizou = false; }
      yAntes = y;
      if (!deslizou && !preso && !voando && !dedo && alvo >= 0 && !naZona() && agora - paradoDesde > 180 && !ocupado() && y > fimHero) {
        deslizou = true;
        const e = etapas[alvo];
        const destino = Math.ceil(zona < alvo ? e.topo + 1 : e.topo + e.alt - vh - 1);
        if (lenis) lenis.scrollTo(destino, { duration: 0.7 }); else window.scrollTo({ top: destino, behavior: "smooth" });
      }
      /* aviso de saída: no mouse, o empurrão que se desfaz sozinho; no toque, a posição dentro do trecho firme */
      if (lenis) {
        if (empurra && agora - ultRoda > 420) empurra = Math.max(0, empurra - dt * 1100);
        avisar(empurra / FORCA, alvo + sentido);
      } else if (alvo >= 0 && alvo < N - 1 && aberta === alvo) {
        const e = etapas[alvo], trecho = Math.max(1, e.alt - e.sec.offsetHeight), dentro = y - (e.topo + e.alt - vh - trecho);
        avisar(clamp((dentro / trecho - 0.42) / 0.58, 0, 1), alvo + 1);
        /* tópico de uma tela só: ao chegar, a posição vai para dentro do trecho firme, para um esbarrão para cima também não tirar daqui */
        const meio = e.topo + trecho * 0.3;
        if (!dedo && !deslizou && !ocupado() && e.sec.offsetHeight <= vh + 2 && y < meio - 6 && agora - paradoDesde > 180) { deslizou = true; window.scrollTo({ top: meio, behavior: "smooth" }); }
      } else avisar(0, alvo + 1);
      valor = 0;
      etapas.forEach((e, i) => {
        const abre = aberta === i;
        /* o próximo tópico já fica desenhado por trás, invisível: assim ele surge sem engasgar a estrada */
        if (!abre && e.vis === 0 && i === (aberta === alvo ? alvo + 1 : alvo) + (alvo < 0 && aberta !== alvo ? 1 : 0) && agora > 1800 && !ocupado()) {
          const T = Math.round(e.topo - y), ty = i > alvo || T > 0 ? -T : Math.max(0, vh - T - e.alt), ch = "p" + ty;
          if (e.chave !== ch) { e.chave = ch; e.el.classList.add("fora"); e.el.style.opacity = "0.002"; e.el.style.transform = `translate3d(0, ${ty}px, 0)`; }
          return;
        }
        if (!abre && e.vis === 0) { if (e.chave !== "0") { e.chave = "0"; e.el.classList.add("fora"); e.el.style.opacity = "0"; e.el.style.transform = ""; } return; }
        if (abre) { e.vis = Math.min(1, e.vis + dt / ENTRA); e.frente = false; }
        else { if (e.vis === 1) e.frente = alvo > i; e.vis = Math.max(0, e.vis - dt / SAI); }
        const k = macio(e.vis); valor = Math.max(valor, k);
        const T = e.topo - y, B = T + e.alt;
        /* mantém o tópico parado na tela enquanto surge ou some */
        const ty = T > 0 ? -T : (i < N - 1 && B < vh ? vh - B : 0);
        const esc = e.frente ? 1 + 0.1 * (1 - k) : 0.92 + 0.08 * k;
        const chave = k.toFixed(3) + "|" + ty.toFixed(1);
        if (chave === e.chave) return;
        e.chave = chave;
        const st = e.el.style;
        e.el.classList.toggle("fora", !abre);
        st.opacity = k === 1 ? "" : k.toFixed(3);
        if (ty === 0 && k === 1) { st.transform = ""; st.transformOrigin = ""; }
        else { st.transformOrigin = `50% ${(vh / 2 - T - ty).toFixed(0)}px`; st.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${esc.toFixed(4)})`; }
      });
    };
    ScrollTrigger.addEventListener("refreshInit", limpar);
    ScrollTrigger.addEventListener("refresh", () => { medir(); aplicar(); });
    gsap.ticker.add(aplicar);
    medir();
    /* abrir uma pergunta ou a comparação muda a altura do tópico: refaz as paradas */
    if (window.ResizeObserver) {
      let espera = null;
      const obs = new ResizeObserver((lista) => {
        const mudou = lista.some((r) => { const h = r.target.offsetHeight, antesH = r.target._alt; r.target._alt = h; return antesH !== undefined && Math.abs(h - antesH) > 2; });
        if (mudou) { clearTimeout(espera); espera = setTimeout(() => ScrollTrigger.refresh(), 160); }
      });
      etapas.forEach((e) => obs.observe(e.sec));
    }
    return {
      etapas, medir, valor: () => valor, altura: () => vh,
      alvo: () => alvo,
      sincronizar: () => { const n = localizar(window.scrollY); if (n !== alvo) { alvo = n; desde = performance.now(); aberta = -1; } },
      /* chegada pelo menu: a troca acontece por trás da cortina */
      abrir: () => { if (alvo < 0) return; aberta = alvo; etapas[alvo].el.dispatchEvent(new CustomEvent("topico:abriu")); etapas.forEach((e, i) => { e.vis = i === alvo ? 1 : 0; }); },
      topoDe: (el) => {
        const e = etapas.find((x) => x.el.contains(el));
        if (!e) return el.getBoundingClientRect().top + window.scrollY;
        if (el === e.sec || el === $("section", e.sec)) return e.topo;
        const t = e.el.style.transform; e.el.style.transform = "";
        const r = el.getBoundingClientRect().top + window.scrollY; e.el.style.transform = t; return r;
      }
    };
  })();
  window.HighwayFoco = foco;

  const irPara = (alvo) => {
    const topo = parseFloat(getComputedStyle(raiz).getPropertyValue("--topo-h")) || 70;
    if (lenis) lenis.scrollTo(alvo, { offset: alvo === 0 ? 0 : -topo - 10, duration: 1.4 });
    else if (alvo === 0) window.scrollTo({ top: 0, behavior: reduz ? "auto" : "smooth" });
    else alvo.scrollIntoView({ behavior: reduz ? "auto" : "smooth" });
  };
  /* viagem: cortina de estrada fecha, a página pula para a seção (e a rodovia 3D junto) e a estrada abre */
  const viagem = $("#viagem");
  const posicaoDe = (alvo) => {
    const topo = parseFloat(getComputedStyle(raiz).getPropertyValue("--topo-h")) || 70;
    if (alvo === 0) return 0;
    if (foco.etapas.length) return Math.ceil(foco.topoDe(alvo)) + 1;
    return alvo.getBoundingClientRect().top + window.scrollY - (alvo.id === "contato" || alvo.id === "planos" || alvo.id === "duvidas" || alvo.id === "como-funciona" ? topo + 10 : 0);
  };
  const rotuloDe = (alvo) => {
    if (alvo === 0) return ["KM 00", "Início"];
    const k = $(".km", alvo);
    if (!k) return ["", alvo.getAttribute("aria-label") || ""];
    const b = $("b", k);
    return [b ? b.textContent.trim() : "", k.textContent.replace(b ? b.textContent : "", "").trim()];
  };
  const viajarPara = (alvo) => {
    if (!viagem || !animar || viajando) { irPara(alvo); return; }
    viajando = true;
    const [km, nome] = rotuloDe(alvo);
    $("#vgKm").textContent = km; $("#vgNome").textContent = nome;
    const indoParaCima = posicaoDe(alvo) < window.scrollY;
    $("#vgSub").textContent = indoParaCima ? "Voltando para" : "Seguindo para";
    viagem.classList.toggle("volta", indoParaCima);
    const tl = gsap.timeline({ onComplete: () => { viajando = false; viagem.classList.remove("ativa"); } });
    tl.call(() => viagem.classList.add("ativa"))
      .fromTo(".vg-metade.cima", { y: 0, yPercent: -101 }, { yPercent: 0, duration: 0.55, ease: "power3.in" }, 0)
      .fromTo(".vg-metade.baixo", { y: 0, yPercent: 101 }, { yPercent: 0, duration: 0.55, ease: "power3.in" }, 0)
      .fromTo(".vg-faixa", { scaleX: 0, opacity: 1 }, { scaleX: 1, duration: 0.45, ease: "power2.out" }, 0.4)
      .fromTo(".vg-placa", { scale: 0.7, opacity: 0, filter: "blur(10px)" }, { scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.45, ease: "back.out(1.6)" }, 0.5)
      .fromTo(".vg-carro", { left: "0%" }, { left: "100%", duration: 0.9, ease: "power1.inOut" }, 0.55)
      .call(() => {
        const y = posicaoDe(alvo);
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
        ScrollTrigger.update();
        requestAnimationFrame(() => { const E = window.HighwayEstrada; foco.sincronizar(); if (E && E.saltar) E.saltar(); foco.abrir(); });
      }, null, 0.75)
      .to(".vg-placa", { scale: 1.25, opacity: 0, filter: "blur(8px)", duration: 0.35, ease: "power2.in" }, 1.45)
      .to(".vg-faixa", { opacity: 0, duration: 0.25 }, 1.5)
      .to(".vg-metade.cima", { yPercent: -101, duration: 0.7, ease: "power3.inOut" }, 1.55)
      .to(".vg-metade.baixo", { yPercent: 101, duration: 0.7, ease: "power3.inOut" }, 1.55);
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href");
    if (id.length < 2) return;
    const alvo = id === "#inicio" ? 0 : $(id);
    if (alvo === null) return;
    e.preventDefault();
    const doMenu = !!a.closest(".pm-lista, .marca");
    fecharMenu();
    /* qualquer salto longo usa a viagem; rolar o site inteiro de uma vez cansa a vista */
    if (doMenu || Math.abs(posicaoDe(alvo) - window.scrollY) > window.innerHeight * 1.2) viajarPara(alvo); else irPara(alvo);
  });

  /* ---------- botão de menu e painel lateral (estilo Firsight) ---------- */
  const topoFixo = $("#topoFixo");
  const hamb = $("#hamburguer");
  const painel = $("#painelMenu");
  function abrirMenu() {
    raiz.classList.add("menu-aberto");
    painel.inert = false;
    hamb.setAttribute("aria-expanded", "true");
    hamb.setAttribute("aria-label", "Fechar menu");
    if (lenis) lenis.stop();
    setTimeout(() => { const f = $(".pm-fechar", painel); f && f.focus({ preventScroll: true }); }, 80);
  }
  function fecharMenu() {
    if (!raiz.classList.contains("menu-aberto")) return;
    raiz.classList.remove("menu-aberto");
    painel.inert = true;
    hamb.setAttribute("aria-expanded", "false");
    hamb.setAttribute("aria-label", "Abrir menu");
    if (lenis) lenis.start();
  }
  hamb && hamb.addEventListener("click", () => (raiz.classList.contains("menu-aberto") ? fecharMenu() : abrirMenu()));
  $$("[data-fechar]", painel).forEach((el) => el.addEventListener("click", fecharMenu));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && raiz.classList.contains("menu-aberto")) { fecharMenu(); hamb.focus(); } });

  function aoRolar() {
    const y = window.scrollY;
    hamb && hamb.classList.toggle("rolou", y > 60);
    acordarWpp();
  }
  window.addEventListener("scroll", aoRolar, { passive: true });

  /* ---------- abertura ---------- */
  const usarAbertura = ABERTURA && animar && raiz.classList.contains("js-abertura");
  if (usarAbertura) {
    try { sessionStorage.setItem("hw-abertura", "1"); } catch (e) { /* sem storage */ }
  } else raiz.classList.remove("js-abertura");

  /* ---------- título palavra por palavra ---------- */
  function dividirPalavras(el) {
    const novo = document.createDocumentFragment();
    const empacota = (texto, comEm) => {
      texto.split(/(\s+)/).forEach((p) => {
        if (!p) return;
        if (!p.trim()) { novo.appendChild(document.createTextNode(" ")); return; }
        const fora = document.createElement("span");
        fora.className = "pal";
        fora.style.cssText = "display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em;margin-bottom:-.08em";
        const dentro = document.createElement(comEm ? "em" : "span");
        dentro.className = "pal-in";
        dentro.style.display = "inline-block";
        dentro.textContent = p;
        fora.appendChild(dentro);
        novo.appendChild(fora);
      });
    };
    [...el.childNodes].forEach((n) => {
      if (n.nodeType === 3) empacota(n.textContent, false);
      else if (n.tagName === "EM") empacota(n.textContent, true);
      else novo.appendChild(n.cloneNode(true));
    });
    el.textContent = "";
    el.appendChild(novo);
  }

  function introHero() {
    if (!animar) return;
    const tl = gsap.timeline();
    tl.from(".pal-in", { yPercent: 115, duration: 1, stagger: 0.055, ease: "power4.out" })
      .from(".hero .km, .hero-sub, .hero .ctas, .selos", { y: 24, opacity: 0, duration: 0.8, stagger: 0.08 }, "-=0.7")
      .from(".historia", { x: 60, opacity: 0, duration: 1.3, ease: "power4.out" }, "-=1.1")
      .from(".topo-int > *, .botao-menu", { y: -24, opacity: 0, duration: 0.7, stagger: 0.08, clearProps: "transform,opacity" }, "-=1")
      .add(() => { $$(".pal").forEach((p) => { p.style.overflow = "visible"; }); });
  }

  if (animar) dividirPalavras($("#hero-titulo"));

  function rodarAbertura(fim) {
    const ab = $("#abertura");
    if (!usarAbertura) { ab && ab.remove(); fim(); return; }
    if (lenis) lenis.stop();
    const tl = gsap.timeline({
      onComplete: () => { ab.remove(); raiz.classList.remove("js-abertura"); if (lenis) lenis.start(); }
    });
    tl.from(".abertura-logo img", { scale: 0.6, opacity: 0, rotation: -8, duration: 0.7, ease: "back.out(1.6)" })
      .from(".abertura-logo span", { letterSpacing: "0.9em", opacity: 0, duration: 0.7 }, "-=0.45")
      .to(".abertura-velocidade", { opacity: 0.55, backgroundPosition: "-1800px 0", duration: 0.9, ease: "power2.in" }, 0.2)
      .to(".abertura-logo", { scale: 1.15, opacity: 0, duration: 0.45, ease: "power2.in" }, 1.15)
      .to(ab, { clipPath: "inset(50% 0% 50% 0%)", duration: 0.75, ease: "power4.inOut" }, 1.3)
      .add(fim, 1.45);
  }

  /* ---------- topo: referências usadas pelas animações ---------- */
  const hero = $("#hero");
  let alvoX = 0, alvoY = 0, velExtra = 0;

  /* ---------- história animada do topo (busca → site → topo do Google → WhatsApp → projetos → marca) ---------- */
  const hist = $("#historia");
  if (hist) {
    const leg = $("#histLegenda");
    const cena = (n) => $(".hc-" + n, hist);
    const marcos = $$(".hist-rota b", hist);
    const carroRota = $(".hist-carro", hist);
    const escrever = (simples, destaque) => {
      leg.textContent = "";
      const add = (txt, em) => txt.split(" ").filter(Boolean).forEach((p) => {
        const s = document.createElement(em ? "em" : "span");
        s.className = "w"; s.textContent = p; leg.appendChild(s);
      });
      add(simples, false); add(destaque, true);
      return $$(".w", leg);
    };
    const legenda = (tl, pos, simples, destaque) => {
      tl.call(() => {
        const ws = escrever(simples, destaque);
        gsap.fromTo(ws, { opacity: 0, y: 10, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.7, stagger: 0.07, ease: "power2.out" });
      }, null, pos);
    };
    const tirarLegenda = (tl, pos) => tl.call(() => gsap.to($$(".w", leg), { opacity: 0, filter: "blur(8px)", y: -6, duration: 0.4, stagger: 0.02 }), null, pos);
    const marcar = (tl, pos, k) => tl.call(() => {
      marcos.forEach((m, i) => m.classList.toggle("on", i <= k));
      gsap.to(carroRota, { left: (k / (marcos.length - 1)) * 100 + "%", duration: 0.9, ease: "power2.inOut" });
    }, null, pos);
    const entra = (tl, el, pos) => tl.fromTo(el, { autoAlpha: 0, filter: "blur(10px)", scale: 0.97 }, { autoAlpha: 1, filter: "blur(0px)", scale: 1, duration: 0.6, ease: "power2.out" }, pos);
    const sai = (tl, el, pos) => tl.to(el, { autoAlpha: 0, filter: "blur(10px)", scale: 1.02, duration: 0.5, ease: "power2.in" }, pos);
    const digitar = (tl, el, texto, pos, dur) => {
      const o = { n: 0 };
      tl.fromTo(o, { n: 0 }, { n: texto.length, duration: dur, ease: "none", onUpdate: () => { el.textContent = texto.slice(0, Math.round(o.n)); } }, pos);
    };
    const contar = (tl, el, de, ate, pos, dur) => {
      const o = { v: de };
      tl.fromTo(o, { v: de }, { v: ate, duration: dur, ease: "power2.out", onUpdate: () => { el.textContent = Math.round(o.v); } }, pos);
    };

    if (!animar) {
      hist.classList.add("sem-hist");
      escrever("Projetos conceito,", "cada um único.");
      marcos.forEach((m, i) => m.classList.toggle("on", i <= 4));
      carroRota.style.left = "80%";
    } else {
      const tl = gsap.timeline({ repeat: -1, paused: true, defaults: { ease: "power2.out" } });
      /* 1 · busca */
      const cb = cena("busca"), num = $(".hc-num", cb), met = $(".hc-metrica", cb), rot = $(".hc-rotulo", cb), mil = $(".hc-mil", cb);
      tl.addLabel("busca");
      marcar(tl, "busca", 0);
      tl.call(() => { $(".hc-digita", cb).textContent = ""; num.textContent = "0"; rot.textContent = "Buscas por mês"; met.classList.remove("zero"); mil.style.opacity = 1; });
      entra(tl, cb, "busca");
      tl.fromTo($$(".hc-linha", cb), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, stagger: 0.12, duration: 0.4 }, "busca+=0.3");
      digitar(tl, $(".hc-digita", cb), "clínica de estética perto de mim", "busca+=0.4", 1.5);
      tl.fromTo(met, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5 }, "busca+=0.6");
      contar(tl, num, 0, 18, "busca+=0.8", 1.4);
      tl.call(() => { rot.textContent = "Chegam até você"; met.classList.add("zero"); mil.style.opacity = 0; }, null, "busca+=2.6");
      contar(tl, num, 18, 0, "busca+=2.6", 0.8);
      legenda(tl, "busca+=2.8", "Seu cliente busca.", "Não te acha.");
      tirarLegenda(tl, "busca+=5");
      sai(tl, cb, "busca+=5");

      /* 2 · o site */
      const cs = cena("site");
      tl.addLabel("site", "busca+=5.5");
      marcar(tl, "site", 1);
      legenda(tl, "site", "Primeiro,", "um site que convence.");
      tl.set(cs, { autoAlpha: 1, filter: "blur(0px)", scale: 1 }, "site");
      tl.fromTo([$(".hs-barra", cs), $(".hs-titulo", cs), $(".hs-foto", cs), $(".hs-texto", cs), $(".hs-wpp", cs), ...$$(".hs-cards i", cs)],
        { autoAlpha: 0, y: 16, filter: "blur(8px)" }, { autoAlpha: 1, y: 0, filter: "blur(0px)", stagger: 0.16, duration: 0.5 }, "site+=0.2");
      tl.fromTo($$(".hs-titulo i", cs), { scaleX: 0, transformOrigin: "left" }, { scaleX: 1, stagger: 0.12, duration: 0.5 }, "site+=0.5");
      tl.to($(".hs-wpp", cs), { scale: 1.08, duration: 0.25, yoyo: true, repeat: 3, ease: "power1.inOut" }, "site+=2.2");
      tirarLegenda(tl, "site+=4");
      sai(tl, cs, "site+=4");

      /* 3 · topo da busca */
      const ct = cena("topo"), voce = $(".hc-voce", ct);
      tl.addLabel("topo", "site+=4.5");
      marcar(tl, "topo", 2);
      entra(tl, ct, "topo");
      tl.fromTo($$(".hc-resultados .hc-linha", ct), { y: -52 }, { y: 0, duration: 0.6, ease: "power3.out" }, "topo+=0.5");
      tl.fromTo(voce, { autoAlpha: 0, y: -16, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: "back.out(1.6)" }, "topo+=0.5");
      tl.fromTo($(".hc-mapa", ct), { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.5 }, "topo+=0.9");
      tl.fromTo($(".hc-mapa svg", ct), { y: -40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: "bounce.out" }, "topo+=1.1");
      legenda(tl, "topo+=0.6", "Depois,", "o topo da busca.");
      tirarLegenda(tl, "topo+=4");
      sai(tl, ct, "topo+=4");

      /* 4 · WhatsApp */
      const cc = cena("chat"), msgs = $$(".hc-msg", cc);
      tl.addLabel("chat", "topo+=4.5");
      marcar(tl, "chat", 3);
      tl.set(cc, { autoAlpha: 1, filter: "blur(0px)", scale: 1 }, "chat");
      tl.fromTo(msgs, { autoAlpha: 0, y: 26, scale: 0.96, filter: "blur(0px)" }, { autoAlpha: 1, y: 0, scale: 1, filter: "blur(0px)", stagger: 0.55, duration: 0.5, ease: "back.out(1.5)" }, "chat+=0.1");
      legenda(tl, "chat+=0.8", "Aí", "ele chama no WhatsApp.");
      tl.to(msgs.slice(0, 2), { autoAlpha: 0.35, filter: "blur(2px)", stagger: 0.2, duration: 0.4 }, "chat+=3");
      tirarLegenda(tl, "chat+=4");
      sai(tl, cc, "chat+=4");

      /* 5 · projetos */
      const cp = cena("proj"), imgs = $$("img", cp);
      tl.addLabel("proj", "chat+=4.5");
      marcar(tl, "proj", 4);
      tl.set(cp, { autoAlpha: 1, filter: "blur(0px)", scale: 1 }, "proj");
      tl.fromTo(imgs, { autoAlpha: 0, scale: 0.85, filter: "blur(10px)" }, { autoAlpha: 1, scale: 1, filter: "blur(0px)", stagger: 0.14, duration: 0.6 }, "proj+=0.1");
      legenda(tl, "proj+=0.4", "Projetos conceito,", "cada um único.");
      tirarLegenda(tl, "proj+=4");
      sai(tl, cp, "proj+=4");

      /* 6 · marca */
      const cm = cena("marca");
      tl.addLabel("marca", "proj+=4.5");
      marcar(tl, "marca", 5);
      tl.set(cm, { autoAlpha: 1, filter: "blur(0px)", scale: 1 }, "marca");
      tl.fromTo($("img", cm), { autoAlpha: 0, scale: 0.6, rotation: -10 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.7, ease: "back.out(1.7)" }, "marca+=0.1");
      tl.fromTo($("strong", cm), { autoAlpha: 0, letterSpacing: "0.7em" }, { autoAlpha: 1, letterSpacing: "0.24em", duration: 0.9 }, "marca+=0.3");
      tl.fromTo($("small", cm), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5 }, "marca+=0.8");
      sai(tl, cm, "marca+=3.2");
      tl.to({}, { duration: 0.3 });

      let rodando = false;
      const ligar = (sim) => { if (sim && !rodando) { tl.play(); rodando = true; } else if (!sim && rodando) { tl.pause(); rodando = false; } };
      if ("IntersectionObserver" in window) new IntersectionObserver((e) => ligar(e[0].isIntersecting), { threshold: 0.15 }).observe(hist);
      else ligar(true);
    }
  }

  /* toca fn uma vez, por tempo e não por rolagem: quando o tópico já abriu e a peça está na tela */
  const aoVer = (el, fn, parte = 0.3) => {
    if (!el) return;
    const et = foco.etapas.length ? el.closest(".etapa") : null;
    let aberto = !et, visto = false, feito = false;
    const tentar = () => { if (aberto && visto && !feito) { feito = true; obs.disconnect(); fn(); } };
    const obs = new IntersectionObserver((l) => { visto = l[l.length - 1].isIntersecting; tentar(); }, { threshold: parte });
    obs.observe(el);
    if (et) et.addEventListener("topico:abriu", () => gsap.delayedCall(0.45, () => { aberto = true; tentar(); }), { once: true });
  };

  /* inclinação suave da história e a avenida seguindo o mouse */
  if (animar && fino && hero) {
    const moldura = $(".hist-moldura");
    const BASE_Y = -16, BASE_X = 8;
    if (moldura) gsap.set(moldura, { rotationY: BASE_Y, rotationX: BASE_X });
    const rx = moldura && gsap.quickTo(moldura, "rotationX", { duration: 1.1, ease: "power3.out" }), ry = moldura && gsap.quickTo(moldura, "rotationY", { duration: 1.1, ease: "power3.out" });
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      alvoX = (e.clientX - r.left) / r.width - 0.5;
      alvoY = (e.clientY - r.top) / r.height - 0.5;
      if (moldura) { ry(BASE_Y + alvoX * 18); rx(BASE_X - alvoY * 12); }
    });
    hero.addEventListener("pointerleave", () => { alvoX = alvoY = 0; if (moldura) { ry(BASE_Y); rx(BASE_X); } });
  }
  if (animar) {
    /* passagem do topo para a rodovia: o topo segura em tela cheia, o conteúdo sai,
       as faixas de velocidade aceleram, "PÉ NA ESTRADA" passa pela câmera e a rodovia assume */
    const veuP = $(".estrada-veu");
    /* a primeira transparência do quadro 3D custa um engasgo: paga logo na abertura, com a página parada */
    setTimeout(() => {
      const hi = $(".historia"); if (!hi || window.scrollY > 4) return;
      const o = hi.style.opacity; hi.style.opacity = "0.985"; setTimeout(() => { if (hi.style.opacity === "0.985") hi.style.opacity = o; }, 90);
    }, 1300);
    const passagem = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: hero, pin: true, scrub: 1.1, anticipatePin: 1,
        start: () => (hero.offsetHeight > window.innerHeight + 4 ? "bottom bottom" : "top top"),
        end: () => "+=" + Math.round(window.innerHeight * (window.innerWidth > 900 ? 2.5 : 1.9)),
        invalidateOnRefresh: true,
        onUpdate: (s) => {
          const p = s.progress;
          const E = window.HighwayEstrada;
          if (E && E.passagem && !foco.etapas.length) E.passagem(p);
          if (veuP) veuP.style.setProperty("--veu", (0.12 + clamp((p - 0.78) / 0.22, 0, 1) * (foco.etapas.length ? -0.04 : 0.34)).toFixed(3));
        }
      }
    });
    passagem
      .fromTo(".hero-txt", { y: 0, opacity: 1 }, { y: -70, opacity: 0, duration: 0.24, ease: "power1.inOut" }, 0)
      .fromTo(".historia", { x: 0, opacity: 1, rotationY: 0 }, { x: 120, opacity: 0, rotationY: -20, duration: 0.24, ease: "power1.inOut" }, 0.02)
      .fromTo(hero, { "--hero-veu": 1 }, { "--hero-veu": 0, duration: 0.3, ease: "power1.inOut" }, 0)
      .fromTo(".hero-passagem", { autoAlpha: 0.002 }, { autoAlpha: 1, duration: 0.04 }, 0.36)
      .fromTo(".hp-frase", { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.14, ease: "power2.out" }, 0.38)
      .to(".hp-frase", { y: -26, opacity: 0, duration: 0.14, ease: "power2.in" }, 0.66)
      .to(".hero-passagem", { autoAlpha: 0, duration: 0.03 }, 0.97);
  }

  /* ---------- KM 02 · caminho do cliente ---------- */
  const termos = ["clínica de estética perto de mim", "advogado de família em Londrina", "ótica perto de mim", "dentista aberto sábado", "psicóloga em Maringá", "contador para MEI"];
  const termoEl = $("#termoBusca");
  if (termoEl && !reduz) {
    let t = 0, c = termos[0].length, apagando = true;
    const digita = () => {
      const alvo = termos[t];
      if (apagando) {
        c--;
        if (c <= 0) { apagando = false; t = (t + 1) % termos.length; }
      } else {
        c++;
        if (c >= termos[t].length) { apagando = true; termoEl.textContent = termos[t]; setTimeout(digita, 2200); return; }
      }
      termoEl.textContent = (apagando ? alvo : termos[t]).slice(0, Math.max(c, 0));
      setTimeout(digita, apagando ? 28 : 55);
    };
    setTimeout(digita, 2600);
  }
  if (animar) {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1081px)", () => {
      const cenas = $$(".cena");
      gsap.set(cenas, { opacity: 0.38, y: 26, "--prog": 0, "--aceso": 0 });
      const tl = gsap.timeline({ paused: true });
      /* acendem um a um quando o tópico abre, e ficam acesos */
      const tocar = () => gsap.delayedCall(0.5, () => tl.play());
      const etapaCam = $("#caminho").closest(".etapa");
      etapaCam.addEventListener("topico:abriu", tocar);
      gsap.set(cenas[0], { opacity: 1, y: 0 });
      cenas.forEach((cena, k) => {
        tl.to(cena, { opacity: 1, y: 0, duration: 0.6 }, k === 0 ? ">-0.2" : ">")
          .to(cena, { "--prog": 1, duration: 0.6, ease: "none" }, "<")
          .to(cena, { "--aceso": 1, duration: 0.35, ease: "power2.out" }, "<0.25");
        if (k === 1) tl.from(".resultado.vazio", { scale: 0.85, opacity: 0, duration: 0.4, ease: "back.out(2)" }, "<0.2");
        if (k === 2) tl.from(".cena-site img", { scale: 1.3, rotation: -4, opacity: 0, duration: 0.6 }, "<");
        if (k === 3) tl.from(".balao", { y: 24, opacity: 0, stagger: 0.25, duration: 0.4 }, "<0.1");
        tl.to({}, { duration: 0.25 });
      });
      tl.to(cenas, { scale: 1.02, duration: 0.25, yoyo: true, repeat: 1, stagger: 0.05 });
      return () => { etapaCam.removeEventListener("topico:abriu", tocar); gsap.set(cenas, { clearProps: "all" }); };
    });
    mm.add("(max-width: 1080px)", () => {
      $$(".cena").forEach((cena) => {
        const baloes = $$(".balao", cena);
        gsap.set(cena, { "--aceso": 0 }); if (baloes.length) gsap.set(baloes, { y: 20, opacity: 0 });
        aoVer(cena, () => {
          gsap.to(cena, { "--aceso": 1, duration: 0.8 });
          if (baloes.length) gsap.to(baloes, { y: 0, opacity: 1, stagger: 0.35, duration: 0.5, delay: 0.2 });
        }, 0.45);
      });
    });
  }

  /* ---------- KM 03 · faixa de nichos ---------- */
  const trilhoNichos = $(".esteira-trilho");
  if (trilhoNichos) {
    trilhoNichos.innerHTML += trilhoNichos.innerHTML;
    $$("span", trilhoNichos).forEach((s, k, arr) => { if (k >= arr.length / 2) s.setAttribute("aria-hidden", "true"); });
    if (animar) {
      const esteira = gsap.to(trilhoNichos, { xPercent: -50, duration: 34, ease: "none", repeat: -1 });
      let dir = 1;
      ScrollTrigger.create({
        trigger: ".nichos", start: "top bottom", end: "bottom top",
        onUpdate: (s) => {
          dir = s.direction;
          const v = clamp(Math.abs(s.getVelocity()) / 260, 0, 6);
          gsap.to(esteira, { timeScale: dir * (1 + v), duration: 0.2, overwrite: true });
          gsap.to(esteira, { timeScale: dir, duration: 1.2, delay: 0.2, overwrite: false });
        }
      });
    }
  }

  /* ---------- KM 04 · manifesto ---------- */
  const manif = $("#manifesto-texto");
  if (manif) {
    const quebra = (no) => {
      [...no.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const f = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((p) => {
            if (!p) return;
            if (!p.trim()) { f.appendChild(document.createTextNode(" ")); return; }
            const s = document.createElement("span"); s.className = "p"; s.textContent = p; f.appendChild(s);
          });
          n.replaceWith(f);
        } else if (n.nodeType === 1) quebra(n);
      });
    };
    quebra(manif);
    const pals = $$(".p", manif);
    const acender = (k) => { const n = Math.round(k * pals.length); pals.forEach((s, i) => s.classList.toggle("on", i < n)); };
    if (animar) {
      ScrollTrigger.create({ trigger: manif, start: "top 80%", end: "bottom 40%", scrub: true, onUpdate: (s) => acender(s.progress) });
    } else acender(1);
  }

  /* ---------- KM 04 · portfólio em carrossel 3D por nível + visor com o site de verdade ---------- */
  const NIVEIS = {
    1: { nome: "Nível 1 · Essencial", txt: "Uma página direta, rápida no celular, com botão de WhatsApp e mapa. A partir de R$ 597,90." },
    2: { nome: "Nível 2 · Profissional", txt: "Mais seções para passar confiança: equipe, galeria, avaliações, perguntas e formulário. A partir de R$ 997,90." },
    3: { nome: "Nível 3 · Premium", txt: "Topo interativo, teste que indica o serviço, agendamento e páginas por serviço. A partir de R$ 1.297,90." }
  };
  const cf = $("#coverflow");
  let visorAberto = false, fecharVisor = () => {};
  if (cf) {
    const cards = $$(".cf-card", cf), N = cards.length;
    const secao = $("#portfolio");
    const infoNv = $("#cfInfoNv"), infoNome = $("#cfInfoNome"), infoDesc = $("#cfInfoDesc"), nivelTxt = $("#cfNivelTxt"), carroCf = $("#cfCarro");
    const botoesNv = $$(".cf-nv");
    let pos = 0, alvo = 0, atualIdx = -1, nivelAtual = 0, mexeu = false;

    const atualizarInfo = (k) => {
      const c = cards[k], nv = +c.dataset.nivel;
      const trocar = () => { infoNv.textContent = NIVEIS[nv].nome; infoNome.textContent = c.dataset.nome; infoDesc.textContent = c.dataset.local; };
      if (animar) gsap.fromTo([infoNv, infoNome, infoDesc], { opacity: 0, y: 8, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.45, stagger: 0.05, overwrite: true, onStart: trocar });
      else trocar();
      if (nv !== nivelAtual) {
        nivelAtual = nv;
        secao.style.setProperty("--nv-atual", `var(--n${nv})`);
        nivelTxt.textContent = NIVEIS[nv].txt;
        if (animar) gsap.fromTo(nivelTxt, { opacity: 0, x: 12 }, { opacity: 1, x: 0, duration: 0.5 });
        botoesNv.forEach((b) => b.classList.toggle("ativo", +b.dataset.ir === nv));
      }
    };
    const desenhar = () => {
      const estreito = window.innerWidth < 760;
      const passo = cards[0].offsetWidth * (estreito ? 0.66 : 0.52);
      cards.forEach((c, i) => {
        const d = i - pos, ad = Math.abs(d);
        const x = Math.sign(d) * (Math.min(ad, 1) * passo + Math.max(0, ad - 1) * passo * 0.4);
        const rot = -Math.sign(d) * Math.min(ad, 1.4) * (estreito ? 26 : 34);
        const z = -Math.min(ad, 4) * (estreito ? 110 : 170);
        c.style.transform = `translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${rot.toFixed(2)}deg)`;
        c.style.zIndex = String(100 - Math.round(ad * 10));
        c.style.opacity = clamp(3.6 - ad, 0, 1).toFixed(3);
        c.style.setProperty("--esc", clamp(ad * 0.34, 0, 0.72).toFixed(3));
        c.style.visibility = ad > 3.7 ? "hidden" : "visible";
        c.classList.toggle("centro", ad < 0.5);
        c.tabIndex = ad < 0.5 ? 0 : -1;
      });
      carroCf.style.left = ((pos + 0.5) / N) * 100 + "%";
      const k = clamp(Math.round(pos), 0, N - 1);
      if (k !== atualIdx) { atualIdx = k; atualizarInfo(k); }
    };
    desenhar();
    if (temGSAP && !reduz) {
      gsap.ticker.add(() => {
        if (Math.abs(alvo - pos) < 0.0005) return;
        pos += (alvo - pos) * 0.12;
        if (Math.abs(alvo - pos) < 0.0005) pos = alvo;
        desenhar();
      });
    }
    const mover = (i) => { alvo = clamp(i, 0, N - 1); if (!temGSAP || reduz) { pos = alvo; desenhar(); } };
    const irCard = (i) => {
      i = clamp(i, 0, N - 1);
      mexeu = true;
      mover(i);
    };
    window.addEventListener("resize", desenhar);

    if (animar) {
      /* os sites passam sozinhos, um de cada vez, até a pessoa mexer (setas, arrastar, níveis ou mouse em cima) */
      const etapaPf = cf.closest(".etapa");
      let vez = 1, sobre = false, desdeCard = 0;
      cf.addEventListener("pointerenter", () => { sobre = true; });
      cf.addEventListener("pointerleave", () => { sobre = false; });
      cf.addEventListener("focusin", () => { mexeu = true; });
      if (etapaPf) etapaPf.addEventListener("topico:abriu", () => { desdeCard = performance.now(); });
      setInterval(() => {
        if (mexeu || sobre || visorAberto || document.hidden || !foco.etapas.length || foco.alvo() !== foco.etapas.findIndex((x) => x.el === etapaPf) || foco.valor() < 1) return;
        if (performance.now() - desdeCard < 2400) return;
        desdeCard = performance.now();
        let i = Math.round(alvo) + vez; if (i > N - 1 || i < 0) { vez = -vez; i = Math.round(alvo) + vez; }
        mover(i);
      }, 200);
      entrar(".portfolio .cab > *, .cf-niveis", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".portfolio", start: "top 75%" } });
      entrar(".cf, .cf-rodape", { y: 60, opacity: 0, stagger: 0.12, duration: 1, scrollTrigger: { trigger: ".portfolio", start: "top 70%" } });
    }

    $("#cfAnt").addEventListener("click", () => irCard(Math.round(alvo) - 1));
    $("#cfProx").addEventListener("click", () => irCard(Math.round(alvo) + 1));
    botoesNv.forEach((b) => b.addEventListener("click", () => irCard((+b.dataset.ir - 1) * 3)));

    /* arrastar para os lados (celular e quando não está preso à rolagem) */
    let arrastando = false, arrastou = false, x0 = 0, y0 = 0, alvo0 = 0;
    cf.addEventListener("dragstart", (e) => e.preventDefault());
    cf.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".cf-seta")) return;
      arrastando = true; arrastou = false; mexeu = true; x0 = e.clientX; y0 = e.clientY; alvo0 = alvo;
    });
    window.addEventListener("pointermove", (e) => {
      if (!arrastando) return;
      const dx = e.clientX - x0;
      if (!arrastou && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - y0)) arrastou = true;
      if (arrastou) mover(alvo0 - dx / (cards[0].offsetWidth * 0.6));
    });
    window.addEventListener("pointerup", () => {
      if (!arrastando) return;
      arrastando = false;
      if (arrastou) mover(Math.round(alvo));
    });
    cf.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); irCard(Math.round(alvo) - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); irCard(Math.round(alvo) + 1); }
    });

    /* visor */
    const visor = $("#visor"), frame = $("#visorFrame"), janela = $("#visorJanela"), carreg = $("#visorCarregando");
    const fora = [$("main"), $("#topoFixo"), $("#hamburguer"), $(".rodape"), $("#wppFlutuante")].filter(Boolean);
    let vIdx = 0, focoAntes = null;
    const dois = (n) => String(n).padStart(2, "0");
    const mostrar = (i) => {
      vIdx = (i + N) % N;
      const c = cards[vIdx], nv = c.dataset.nivel;
      visor.style.setProperty("--nv", `var(--n${nv})`);
      $("#visorNv").textContent = NIVEIS[nv].nome;
      $("#visorNome").textContent = c.dataset.nome;
      $("#visorDesc").textContent = c.dataset.local + " · Projeto conceito";
      $("#visorUrl").textContent = c.dataset.dominio;
      $("#visorAbrir").href = c.getAttribute("href");
      $("#visorConta").textContent = `${dois(vIdx + 1)} / ${dois(N)}`;
      carreg.classList.remove("some");
      frame.title = `Site conceito ${c.dataset.nome}, ${NIVEIS[nv].nome}`;
      frame.src = c.getAttribute("href");
      if (animar) gsap.fromTo(".visor-txt > *", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.05, overwrite: true });
    };
    frame.addEventListener("load", () => { if (frame.src && !frame.src.startsWith("about:")) carreg.classList.add("some"); });
    const abrirVisor = (i) => {
      focoAntes = document.activeElement;
      mostrar(i);
      visor.hidden = false; visorAberto = true;
      raiz.classList.add("visor-aberto");
      fora.forEach((el) => { el.inert = true; });
      if (lenis) lenis.stop();
      if (animar) {
        gsap.fromTo(visor, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power2.out" });
        gsap.fromTo(janela, { y: 50, scale: 0.95, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.7, ease: "power4.out", clearProps: "transform" });
      }
      $("#visorFechar").focus();
    };
    window.HighwayAbrirSite = (href) => { const i = cards.findIndex((c) => c.getAttribute("href") === href); if (i >= 0) abrirVisor(i); else window.open(href, "_blank", "noopener"); };
    fecharVisor = () => {
      if (!visorAberto) return;
      visorAberto = false;
      const fim = () => {
        visor.hidden = true; frame.src = "about:blank";
        raiz.classList.remove("visor-aberto");
        fora.forEach((el) => { el.inert = false; });
        if (lenis) lenis.start();
        mover(vIdx);
        if (focoAntes && focoAntes.focus) focoAntes.focus({ preventScroll: true });
      };
      if (animar) gsap.to(visor, { opacity: 0, duration: 0.3, onComplete: fim }); else fim();
    };
    cards.forEach((c, i) => c.addEventListener("click", (e) => {
      e.preventDefault();
      if (arrastou) { arrastou = false; return; }
      if (Math.abs(i - pos) > 0.5) irCard(i); else abrirVisor(i);
    }));
    $("#visorFechar").addEventListener("click", fecharVisor);
    $("#visorAnt").addEventListener("click", () => mostrar(vIdx - 1));
    $("#visorProx").addEventListener("click", () => mostrar(vIdx + 1));
    $$(".visor-telas button").forEach((b) => b.addEventListener("click", () => {
      $$(".visor-telas button").forEach((x) => { x.classList.toggle("ativo", x === b); x.setAttribute("aria-pressed", String(x === b)); });
      janela.classList.toggle("cel", b.dataset.tela === "cel");
    }));
    document.addEventListener("keydown", (e) => {
      if (!visorAberto) return;
      if (e.key === "Escape") fecharVisor();
      if (e.key === "ArrowLeft" && !e.target.closest("iframe")) mostrar(vIdx - 1);
      if (e.key === "ArrowRight" && !e.target.closest("iframe")) mostrar(vIdx + 1);
    });
  }

  /* ---------- KM 06 · três níveis ---------- */
  const comp = $("#comparador");
  if (comp) {
    const tela = $(".comp-tela", comp);
    const linha = $("#compLinha");
    const nivelTxt = $("#compNivel");
    const itens = $$("#niveisLista li");
    const nomes = ["Nível 1", "Nível 2", "Nível 3"];
    const estado = { p: 0 };
    let atual = -1;
    const render = () => {
      const p = estado.p;
      const p2 = clamp(p, 0, 1) * 100, p3 = clamp(p - 1, 0, 1) * 100;
      tela.style.setProperty("--p2", p2 + "%");
      tela.style.setProperty("--p3", p3 + "%");
      const emTransicao = (p > 0.01 && p < 0.99) || (p > 1.01 && p < 1.99);
      tela.style.setProperty("--linha-x", (p <= 1 ? 100 - p2 : 100 - p3) + "%");
      tela.style.setProperty("--linha-o", emTransicao ? 1 : 0);
      const n = clamp(Math.round(p), 0, 2);
      if (n !== atual) {
        atual = n;
        nivelTxt.textContent = nomes[n];
        itens.forEach((li, i) => li.classList.toggle("ativo", i <= n));
      }
    };
    render();
    let stNiveis = null;
    if (animar) {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 901px)", () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: ".niveis", start: "top top", end: "+=180%", pin: true, scrub: 0.6, anticipatePin: 1 } });
        tl.to({}, { duration: 0.3 })
          .to(estado, { p: 1, duration: 1, ease: "power1.inOut", onUpdate: render })
          .to({}, { duration: 0.4 })
          .to(estado, { p: 2, duration: 1, ease: "power1.inOut", onUpdate: render })
          .to({}, { duration: 0.3 });
        stNiveis = tl.scrollTrigger;
        return () => { stNiveis = null; };
      });
      entrar(".niveis-txt > *", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".niveis", start: "top 70%" } });
      entrar(comp, { y: 60, opacity: 0, rotationX: 12, duration: 1.1, scrollTrigger: { trigger: ".niveis", start: "top 70%" } });
    }
    itens.forEach((li, n) => {
      $("button", li).addEventListener("click", () => {
        if (stNiveis) {
          const pos = { 0: 0.1, 1: 0.55, 2: 0.98 }[n];
          const y = stNiveis.start + (stNiveis.end - stNiveis.start) * pos;
          if (lenis) lenis.scrollTo(y, { duration: 1.2 }); else window.scrollTo({ top: y, behavior: "smooth" });
        } else if (temGSAP && !reduz) gsap.to(estado, { p: n, duration: 0.9, ease: "power2.inOut", onUpdate: render });
        else { estado.p = n; render(); }
      });
    });
    const urls = { estetica: "clinica-alba.com.br", advocacia: "rafaelduarte.adv.br", otica: "oticamirante.com.br" };
    $$(".abas .chip").forEach((b) => {
      b.addEventListener("click", () => {
        const nicho = b.dataset.nicho;
        $$(".abas .chip").forEach((x) => { x.classList.toggle("ativo", x === b); x.setAttribute("aria-selected", String(x === b)); });
        const imgs = [$(".c1", tela), $(".c2", tela), $(".c3", tela)];
        const trocar = () => {
          imgs.forEach((im, i) => { im.src = `imagens/prints/${nicho}-n${i + 1}-topo.webp`; });
          $("#compUrl").textContent = urls[nicho];
        };
        if (animar) gsap.to(tela, { opacity: 0, duration: 0.25, onComplete: () => { trocar(); gsap.to(tela, { opacity: 1, duration: 0.4, delay: 0.05 }); } });
        else trocar();
      });
    });
  }

  /* ---------- KM 07 · planos ---------- */
  if (animar) {
    entrar(".planos .cab > *", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".planos", start: "top 75%" } });
    entrar(".plano", { y: 90, opacity: 0, rotationX: 14, stagger: 0.14, duration: 1.1, ease: "power4.out", scrollTrigger: { trigger: ".planos-grade", start: "top 82%" } });
    const fmt = (n) => "R$ " + n.toLocaleString("pt-BR") + '<span class="cent">,90</span>';
    $$(".preco .valor").forEach((el) => {
      if (foco.etapas.length) return; /* o preço já surge pronto junto com o tópico */
      const alvo = +el.dataset.valor, obj = { v: 0 };
      gsap.to(obj, { v: alvo, duration: 1.6, ease: "power2.out", onUpdate: () => { el.innerHTML = fmt(Math.round(obj.v)); }, scrollTrigger: { trigger: el, start: "top 88%" } });
    });
  }

  /* abrir e fechar com altura suave (comparativo e dúvidas) */
  $$("details").forEach((d) => {
    const s = $("summary", d), corpo = d.querySelector(".comparativo-corpo, .faq-corpo");
    if (!corpo || !temGSAP || reduz) return;
    s.addEventListener("click", (e) => {
      e.preventDefault();
      if (d.open) {
        d.classList.add("fechando");
        gsap.to(corpo, { height: 0, opacity: 0, duration: 0.45, ease: "power2.inOut", onComplete: () => { d.open = false; d.classList.remove("fechando"); gsap.set(corpo, { clearProps: "all" }); ScrollTrigger.refresh(); } });
      } else {
        d.open = true;
        gsap.fromTo(corpo, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.55, ease: "power2.out", onComplete: () => { gsap.set(corpo, { clearProps: "all" }); ScrollTrigger.refresh(); } });
        if (d.id === "comparativo") gsap.from($$("tbody tr", d), { x: -20, opacity: 0, stagger: 0.03, duration: 0.4, delay: 0.1 });
        const tk = $(".ticket", d);
        if (tk) gsap.fromTo(tk, { y: -26, clipPath: "inset(0 0 100% 0)" }, { y: 0, clipPath: "inset(0 0 0% 0)", duration: 0.7, delay: 0.15, ease: "power3.out" });
      }
    });
  });

  /* ---------- KM 08 · qual plano é o seu ---------- */
  const quiz = $("#quizCaixa");
  if (quiz) {
    const etapas = $$(".quiz-etapa", quiz);
    const carro = $(".quiz-pista", quiz);
    const passoTxt = $("#quizPasso");
    const resp = [];
    let etapa = 0;
    const planos = {
      Essencial: { nv: "Nível 1", motivo: "Para começar com o pé direito: um site direto, rápido no celular, que aparece no Google e leva o cliente ao seu WhatsApp. Quando tiver mais fotos e avaliações, dá para fazer o upgrade." },
      Profissional: { nv: "Nível 2", motivo: "Você já tem o que mostrar. O Profissional coloca equipe, espaço e avaliações em destaque e traz o formulário que chega pronto no WhatsApp, para passar mais confiança." },
      Premium: { nv: "Nível 3", motivo: "Você quer ser a referência da cidade. O Premium traz um topo interativo exclusivo, teste que indica o serviço, pedido de agendamento e uma página para cada serviço no Google." }
    };
    const mostrar = (n) => {
      const de = etapas[etapa], para = etapas[n];
      carro.style.setProperty("--q", (Math.min(n, 3) / 3) * 100 + "%");
      passoTxt.textContent = n < 3 ? `Pergunta ${n + 1} de 3` : "Pronto!";
      if (animar) {
        gsap.to(de, { x: -50, opacity: 0, duration: 0.35, ease: "power2.in", onComplete: () => { de.classList.remove("ativa"); gsap.set(de, { clearProps: "all" }); } });
        para.classList.add("ativa");
        gsap.fromTo(para, { x: 50, opacity: 0 }, { x: 0, opacity: 1, duration: 0.55, delay: 0.3 });
        if (n === 3) gsap.from("#quizPlano", { scale: 0.6, opacity: 0, duration: 0.7, delay: 0.55, ease: "back.out(2)" });
      } else { de.classList.remove("ativa"); para.classList.add("ativa"); }
      etapa = n;
    };
    const resultado = () => {
      const pontos = resp[0] * 1.5 + resp[1] + resp[2];
      const nome = pontos < 1.5 ? "Essencial" : pontos < 3.5 ? "Profissional" : "Premium";
      $("#quizPlano").textContent = nome;
      $("#quizMotivo").textContent = planos[nome].motivo;
      $("#quizLink").href = linkWpp(`Oi! Fiz o teste no site da Highway e o plano indicado foi o ${nome} (${planos[nome].nv}). Quero saber mais!`);
    };
    $$(".quiz-opcoes button", quiz).forEach((b) => {
      b.addEventListener("click", () => {
        const n = +b.closest(".quiz-etapa").dataset.etapa;
        resp[n] = parseFloat(b.dataset.valor);
        if (n === 2) resultado();
        mostrar(n + 1);
      });
    });
    $("#quizRefazer").addEventListener("click", () => { resp.length = 0; mostrar(0); });
    if (animar) entrar(quiz, { y: 60, opacity: 0, duration: 1, scrollTrigger: { trigger: quiz, start: "top 85%" } });
  }

  /* ---------- KM 09 · como funciona ---------- */
  const passos = $("#passos");
  if (passos) {
    const lista = $$(".passo", passos);
    const acende = (p) => {
      passos.style.setProperty("--passos-p", p);
      lista.forEach((el, i) => el.classList.toggle("aceso", p >= i / (lista.length - 1) - 0.04));
    };
    if (animar) {
      const etapaPassos = foco.etapas.length ? passos.closest(".etapa") : null;
      if (etapaPassos) {
        /* o caminho acende sozinho, passo a passo, quando o tópico abre; depois fica aceso */
        const luz = { p: 0 }; acende(0);
        etapaPassos.addEventListener("topico:abriu", () => gsap.to(luz, { p: 1, duration: 2.6, delay: 0.5, ease: "none", overwrite: true, onUpdate: () => acende(luz.p) }), { once: true });
      } else ScrollTrigger.create({ trigger: passos, start: "top 75%", end: "bottom 45%", scrub: true, onUpdate: (s) => acende(s.progress) });
      entrar(lista, { y: 40, opacity: 0, stagger: 0.12, duration: 0.8, scrollTrigger: { trigger: passos, start: "top 85%" } });
      entrar(".processo .cab > *", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".processo", start: "top 75%" } });
    } else acende(1);
  }

  /* ---------- KM 10 · por que a Highway ---------- */
  const troca = $$("#troca img");
  if (troca.length && !reduz) {
    let k = 0, timer = null;
    const passar = () => { troca[k].classList.remove("ativa"); k = (k + 1) % troca.length; troca[k].classList.add("ativa"); };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((e) => {
        if (e[0].isIntersecting && !timer) timer = setInterval(passar, 2400);
        else if (!e[0].isIntersecting && timer) { clearInterval(timer); timer = null; }
      }).observe($("#troca"));
    }
  }
  if (animar) {
    entrar(".porque .cab > *", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".porque", start: "top 75%" } });
    if (!foco.etapas.length) gsap.set(".porque .painel", { y: 60, opacity: 0 });
    if (!foco.etapas.length) ScrollTrigger.batch(".porque .painel", { start: "top 88%", once: true, onEnter: (els) => gsap.to(els, { y: 0, opacity: 1, stagger: 0.12, duration: 0.9 }) });
    $$(".icone").forEach((svg) => {
      const tracos = $$("path, rect, circle", svg);
      tracos.forEach((t) => { const L = t.getTotalLength ? t.getTotalLength() : 120; t.style.strokeDasharray = L; t.style.strokeDashoffset = L; });
      aoVer(svg, () => gsap.to(tracos, { strokeDashoffset: 0, duration: 1.4, stagger: 0.2, ease: "power2.inOut" }));
    });
  }

  /* ---------- KM 09 · equipe ---------- */
  if (animar) {
    entrar(".equipe .cab > *", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".equipe", start: "top 75%" } });
    $$(".piloto").forEach((pc, k) => {
      entrar(pc, { y: 70, opacity: 0, rotationY: k ? -12 : 12, duration: 1.1, ease: "power3.out", scrollTrigger: { trigger: pc, start: "top 85%" } });
    });
  }
  if (animar && fino) {
    $$(".piloto").forEach((pc) => {
      const f = $(".piloto-foto", pc);
      pc.addEventListener("pointermove", (e) => { const r = pc.getBoundingClientRect(); gsap.to(f, { rotationY: ((e.clientX - r.left) / r.width - 0.5) * 10, rotationX: (0.5 - (e.clientY - r.top) / r.height) * 8, duration: 0.6 }); });
      pc.addEventListener("pointerleave", () => gsap.to(f, { rotationY: 0, rotationX: 0, duration: 0.8 }));
    });
  }

  /* ---------- KM 10 · dúvidas ---------- */
  if (animar) {
    entrar(".duvidas .cab > *", { y: 30, opacity: 0, stagger: 0.08, duration: 0.8, scrollTrigger: { trigger: ".duvidas", start: "top 75%" } });
    entrar(".faq details", { x: 50, opacity: 0, stagger: 0.07, duration: 0.7, scrollTrigger: { trigger: ".faq", start: "top 85%" } });
    entrar(".faq-placa", { rotationX: -90, opacity: 0, duration: 1, ease: "back.out(1.6)", scrollTrigger: { trigger: ".duvidas", start: "top 70%" } });
  }

  /* ---------- KM 11 · destino ---------- */
  if (animar) {
    entrar("#pino", { y: -160, opacity: 0, duration: 1.3, ease: "bounce.out", scrollTrigger: { trigger: ".destino", start: "top 70%" } });
    entrar(".destino-txt > *:not(#pino)", { y: 40, opacity: 0, stagger: 0.1, duration: 0.9, delay: 0.2, scrollTrigger: { trigger: ".destino", start: "top 70%" } });
    entrar(".formulario", { x: 60, opacity: 0, duration: 1.1, scrollTrigger: { trigger: ".destino", start: "top 70%" } });
    entrar(".parada", { x: 40, opacity: 0, stagger: 0.12, duration: 0.8, delay: 0.3, scrollTrigger: { trigger: ".destino", start: "top 70%" } });
    const mapaAnim = gsap.timeline({ paused: true });
    mapaAnim.fromTo(".mapa .via-base, .mapa .ramo-base", { strokeDasharray: 600, strokeDashoffset: 600 }, { strokeDashoffset: 0, duration: 1.6, stagger: 0.15, ease: "power2.inOut", onComplete: function () { this.targets().forEach((t) => { t.style.strokeDasharray = "none"; }); } }, 0);
    mapaAnim.fromTo(".mapa .predio", { scale: 0, transformOrigin: "50% 100%" }, { scale: 1, duration: 0.6, stagger: 0.1, delay: 0.9, ease: "back.out(2)" }, 0);
    mapaAnim.fromTo(".mapa-pino", { scale: 0, transformOrigin: "50% 100%" }, { scale: 0.65, duration: 0.6, stagger: 0.12, delay: 1.3, ease: "back.out(2.5)" }, 0);
    aoVer($(".mapa"), () => mapaAnim.play());
    const letras = $$(".marca-gigante tspan");
    gsap.set(letras, { strokeOpacity: 0.06 });
    gsap.timeline({ scrollTrigger: { trigger: ".rodape", start: "top 85%" } })
      .to(letras, { keyframes: [{ strokeOpacity: 1, duration: 0.05 }, { strokeOpacity: 0.15, duration: 0.07 }, { strokeOpacity: 1, duration: 0.06 }, { strokeOpacity: 0.4, duration: 0.05 }, { strokeOpacity: 1, duration: 0.12 }], stagger: 0.13 })
      .fromTo(".marca-gigante svg", { y: 30 }, { y: 0, duration: 1.2, ease: "power3.out" }, 0);
  }
  const form = $("#formulario");
  if (form) {
    const nome = $("#fNome"), neg = $("#fNegocio"), plano = $("#fPlano"), aceite = $("#fAceite"), erro = $("#formErro");
    const paradas = $$(".parada", form), cartoes = $$(".saida", form), ramos = $$(".mapa-saida", form);
    const via = $("#viaPrincipal"), viaLuz = $("#viaLuz"), carro = $("#mapaCarro"), dica = $("#mapaDica");
    const LP = via.getTotalLength();
    viaLuz.style.strokeDasharray = LP; viaLuz.style.strokeDashoffset = LP;
    let escolha = null, ramoPath = null, LR = 0;
    const estado = { d: 0 };
    const pontoEm = (d) => {
      if (!ramoPath || d <= LP) { const p = via.getPointAtLength(Math.min(d, LP)), q = via.getPointAtLength(Math.min(d + 1, LP)); return [p, q, d >= LP - 0.5]; }
      const r = Math.min(d - LP, LR), p = ramoPath.getPointAtLength(r), q = ramoPath.getPointAtLength(Math.min(r + 1, LR));
      return [p, q, false];
    };
    const desenhar = () => {
      const [p, q] = pontoEm(estado.d);
      const ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
      carro.setAttribute("transform", `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
      viaLuz.style.strokeDashoffset = Math.max(0, LP - estado.d);
      if (ramoPath) { const luz = ramoPath.parentNode.querySelector(".ramo-luz"); luz.style.strokeDashoffset = Math.max(0, LR - (estado.d - LP)); }
    };
    const irPara = (d, dur = 0.9) => {
      if (animar) gsap.to(estado, { d, duration: dur, ease: "power2.inOut", onUpdate: desenhar, overwrite: true });
      else { estado.d = d; desenhar(); }
    };
    const alvo = () => {
      const n = !!nome.value.trim(), g = !!neg.value.trim();
      if (escolha && aceite.checked) return LP + LR;
      if (escolha) return LP + LR * 0.55;
      return LP * (0.08 + (n ? 0.42 : 0) + (g ? 0.42 : 0));
    };
    const atualizar = (dur) => {
      const feitos = [!!nome.value.trim(), !!neg.value.trim(), !!escolha, aceite.checked];
      paradas.forEach((p, i) => p.classList.toggle("feita", feitos[i]));
      form.classList.toggle("pronta", feitos.every(Boolean));
      form.classList.toggle("chegou-destino", !!escolha && aceite.checked);
      dica.textContent = !escolha ? (feitos[0] && feitos[1] ? "Agora escolha uma das 4 saídas no mapa" : "Preencha os dados e escolha uma das 4 saídas no mapa")
        : aceite.checked ? "Chegou! É só iniciar a rota no WhatsApp" : "Saída escolhida. Confirme o envio para chegar ao destino";
      irPara(alvo(), dur);
    };
    const escolher = (valor) => {
      const ramo = ramos.find((r) => r.dataset.valor === valor);
      const trocou = escolha && escolha !== valor;
      escolha = valor; plano.value = valor;
      ramos.forEach((r) => { const on = r === ramo; r.classList.toggle("ativa", on); r.setAttribute("aria-checked", String(on)); });
      cartoes.forEach((c) => { const on = c.dataset.valor === valor; c.classList.toggle("ativa", on); c.setAttribute("aria-checked", String(on)); });
      form.classList.add("tem-saida");
      if (ramoPath) { const luzVelha = ramoPath.parentNode.querySelector(".ramo-luz"); luzVelha.style.strokeDashoffset = LR; }
      ramoPath = ramo.querySelector(".ramo-base"); LR = ramoPath.getTotalLength();
      const luz = ramo.querySelector(".ramo-luz"); luz.style.strokeDasharray = LR; luz.style.strokeDashoffset = LR;
      if (trocou || estado.d > LP) { gsap.killTweensOf(estado); estado.d = Math.min(estado.d, LP); desenhar(); }
      if (animar) gsap.fromTo(ramo.querySelector(".mapa-pino"), { scale: 0.4, transformOrigin: "50% 100%" }, { scale: 0.65, duration: 0.6, ease: "back.out(3)" });
      atualizar(1.3);
    };
    ramos.forEach((r) => {
      r.addEventListener("click", () => escolher(r.dataset.valor));
      r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(r.dataset.valor); } });
    });
    cartoes.forEach((c) => c.addEventListener("click", () => escolher(c.dataset.valor)));
    cartoes.forEach((c) => { c.classList.remove("ativa"); c.setAttribute("aria-checked", "false"); });
    [nome, neg].forEach((c) => c.addEventListener("input", () => { c.classList.remove("erro"); atualizar(0.8); }));
    aceite.addEventListener("change", () => atualizar(1.1));
    $$(".parada input", form).forEach((c) => {
      c.addEventListener("focus", () => c.closest(".parada").classList.add("foco"));
      c.addEventListener("blur", () => c.closest(".parada").classList.remove("foco"));
    });
    estado.d = LP * 0.08; desenhar();
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      [nome, neg].forEach((c) => c.classList.toggle("erro", !c.value.trim()));
      if (!nome.value.trim() || !neg.value.trim()) { erro.textContent = "Preencha seu nome e o nome do seu negócio para continuar."; (nome.value.trim() ? neg : nome).focus(); return; }
      if (!escolha) { erro.textContent = "Escolha uma das 4 saídas no mapa (se não souber, use a Rota livre)."; return; }
      if (!aceite.checked) { erro.textContent = "Marque a caixa de concordância para continuar."; aceite.focus(); return; }
      erro.textContent = "";
      const msg = `Oi! Meu nome é ${nome.value.trim()}, do negócio ${neg.value.trim()}. Vim pelo site da Highway e tenho interesse no plano: ${plano.value}.`;
      const url = linkWpp(msg);
      const w = window.open(url, "_blank", "noopener");
      if (!w) window.location.href = url;
      if (animar) gsap.fromTo(".mapa-saida.ativa .mapa-pino", { y: 0 }, { y: -10, duration: 0.3, yoyo: true, repeat: 3, ease: "power2.out" });
    });
  }

  /* ---------- WhatsApp flutuante chama atenção quando a página fica parada ---------- */
  const wpp = $("#wppFlutuante");
  let timerWpp = null;
  function acordarWpp() {
    if (!wpp || reduz) return;
    wpp.classList.remove("chama");
    clearTimeout(timerWpp);
    timerWpp = setTimeout(() => wpp.classList.add("chama"), 7000);
  }
  acordarWpp();
  if (animar && wpp) gsap.fromTo(wpp, { scale: 0, transition: "none" }, { scale: 1, duration: 0.6, ease: "back.out(2)", delay: usarAbertura ? 2.4 : 1, clearProps: "transform,transition" });

  /* ---------- cidade neon do rodapé ---------- */
  const cidadeRodape = $("#cidade");
  if (cidadeRodape) {
    const L = 1600, A = 170, cores = ["#29ecff", "#ff3df2", "#b350ff", "#ffb84d"];
    let svg = `<svg viewBox="0 0 ${L} ${A}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gPredio" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141848"/><stop offset="1" stop-color="#060816"/></linearGradient></defs>`;
    let x = 0, k = 0;
    while (x < L) {
      const w = 34 + Math.random() * 80, h = 30 + Math.random() * (A - 40) * (0.5 + 0.5 * Math.sin((x / L) * Math.PI));
      svg += `<rect x="${x.toFixed(0)}" y="${(A - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="url(#gPredio)"/>`;
      if (Math.random() < 0.4) svg += `<rect x="${x.toFixed(0)}" y="${(A - h).toFixed(0)}" width="${w.toFixed(0)}" height="2" fill="${cores[k++ % 3]}" opacity=".7"/>`;
      for (let yy = A - h + 8; yy < A - 6; yy += 10) {
        for (let xx = x + 5; xx < x + w - 6; xx += 8) {
          if (Math.random() < 0.16) svg += `<rect x="${xx.toFixed(0)}" y="${yy.toFixed(0)}" width="3" height="4" fill="${cores[Math.random() < 0.6 ? 3 : Math.floor(Math.random() * 3)]}" opacity="${(0.35 + Math.random() * 0.5).toFixed(2)}"/>`;
        }
      }
      x += w + 2 + Math.random() * 5;
    }
    cidadeRodape.innerHTML = svg + "</svg>";
  }

  /* ---------- botões magnéticos e cards que inclinam ---------- */
  if (animar && fino) {
    $$(".mag").forEach((b) => {
      b.addEventListener("pointermove", (e) => {
        const r = b.getBoundingClientRect();
        b.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5) * 14 + "px");
        b.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5) * 10 + "px");
      });
      b.addEventListener("pointerleave", () => { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); });
    });
    $$(".tilt").forEach((c) => {
      c.addEventListener("pointermove", (e) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--ry", ((e.clientX - r.left) / r.width - 0.5) * 9 + "deg");
        c.style.setProperty("--rx", (0.5 - (e.clientY - r.top) / r.height) * 7 + "deg");
      });
      c.addEventListener("pointerleave", () => { c.style.setProperty("--rx", "0deg"); c.style.setProperty("--ry", "0deg"); });
    });
  }


  /* ---------- placas de KM descem como sinalização e o véu sobre a estrada 3D ---------- */
  if (animar) {
    $$("section:not(.hero) .km").filter((x) => !foco.etapas.length || !x.closest(".etapa")).forEach((k) => {
      gsap.fromTo(k, { rotationX: -100, opacity: 0, transformPerspective: 700, transformOrigin: "50% 0%" },
        { rotationX: 0, opacity: 1, duration: 1.1, ease: "back.out(1.7)", scrollTrigger: { trigger: k, start: "top 88%" } });
    });
    $$("section:not(.hero) .cab h2, .titulo-grande, .niveis-txt h2").filter((x) => !foco.etapas.length || !x.closest(".etapa")).forEach((t) => {
      gsap.fromTo(t, { rotationX: 38, z: -120, opacity: 0, transformPerspective: 900, transformOrigin: "50% 100%" },
        { rotationX: 0, z: 0, opacity: 1, duration: 1.2, ease: "power3.out", scrollTrigger: { trigger: t, start: "top 90%" } });
    });
  }

  /* ---------- menu marca a seção atual ---------- */
  if (temGSAP) {
    ["portfolio", "planos", "como-funciona", "equipe", "duvidas"].forEach((id) => {
      const link = $(`.pm-lista a[href="#${id}"]`), sec = $("#" + id);
      if (!link || !sec) return;
      ScrollTrigger.create({ trigger: sec, start: "top 50%", end: "bottom 50%", onToggle: (s) => link.classList.toggle("atual", s.isActive) });
    });
  }

  /* ---------- começar ---------- */
  const iniciar = () => rodarAbertura(introHero);
  if (temGSAP) {
    window.addEventListener("load", () => { ScrollTrigger.refresh(); });
  } else {
    window.addEventListener("load", () => {});
  }
  if (temGSAP) iniciar(); else { const ab = $("#abertura"); ab && ab.remove(); }
  aoRolar();
})();
