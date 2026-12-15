const CFG = {
  apiKey: "AIzaSyDAg-djDQH00STZxPI2oXJ9I-AmFyA8tuQ",
  authDomain: "guarda-roupa-e6716.firebaseapp.com",
  projectId: "guarda-roupa-e6716",
  storageBucket: "guarda-roupa-e6716.firebasestorage.app",
  messagingSenderId: "319746855853",
  appId: "1:319746855853:web:6de1cd4f278fdcd9a28724"
};

const CAT = {
  parte_de_cima: ["camiseta", "camisa", "moletom"],
  parte_de_baixo: ["calca_jeans", "calca_cargo", "calca_jogger", "calca_chino", "calca_esportiva", "bermuda", "bermuda_agua"],
  calcado: ["tenis_skate", "tenis_casual", "tenis_esportivo", "chinelo_sandalia"],
  terceira_peca: ["jaqueta", "overshirt"],
  acessorio: ["bone", "oculos", "relogio", "corrente", "bag"]
};
const MOD = ["slim", "regular", "oversized", "reta", "larga_baggy"];
const FAMS = ["neutra_clara", "neutra_escura", "terrosa", "ponto_de_cor"];
const ACAB = ["liso", "estampado", "estonado", "texturizado"];
const EST = ["streetwear", "casual", "esportivo_treino", "alinhado"];
const LAB = {
  parte_de_cima: "Parte de cima", parte_de_baixo: "Parte de baixo", calcado: "Calçado", terceira_peca: "3ª Peça", acessorio: "Acessório",
  camiseta: "Camiseta", camisa: "Camisa", moletom: "Moletom", jaqueta: "Jaqueta", overshirt: "Overshirt",
  calca_jeans: "Calça jeans", calca_cargo: "Calça cargo", calca_jogger: "Calça jogger", calca_chino: "Calça chino", calca_esportiva: "Calça esportiva",
  bermuda: "Bermuda", bermuda_agua: "Bermuda de água",
  tenis_skate: "Tênis skate", tenis_casual: "Tênis casual", tenis_esportivo: "Tênis esportivo", chinelo_sandalia: "Chinelo / Sandália",
  bone: "Boné", oculos: "Óculos", relogio: "Relógio", corrente: "Corrente", bag: "Shoulder Bag",
  neutra_clara: "Neutra clara", neutra_escura: "Neutra escura", terrosa: "Terrosa", ponto_de_cor: "Ponto de cor",
  larga_baggy: "Larga/Baggy", esportivo_treino: "Esportivo/Treino"
};

const $ = id => document.getElementById(id);
const lab = k => LAB[k] || (k || "").replace(/_/g, " ");
let P = [], FAV = [], PROVED = {}, USED = {}, BASE_IMG = null;
let dbh = null, fbAuth = null, fbDb = null, uid = null;
let curFilter = "all", visibleCount = 6, groupedPicks = [];

/* ---------- INDEXED DB LOCAL ---------- */
function openDB() {
  return new Promise(res => {
    const req = indexedDB.open("guarda-roupa-v3", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      ["pecas", "favs", "meta"].forEach(s => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" }); });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => res(null);
  });
}
const dbAll = s => new Promise(r => {
  if (!dbh) return r([]);
  const q = dbh.transaction(s).objectStore(s).getAll();
  q.onsuccess = () => r(q.result || []);
  q.onerror = () => r([]);
});
const dbPut = (s, o) => dbh && dbh.transaction(s, "readwrite").objectStore(s).put(o);
const dbDel = (s, id) => dbh && dbh.transaction(s, "readwrite").objectStore(s).delete(id);

/* ---------- FIREBASE CLOUD ---------- */
function initFirebase() {
  try {
    if (!window.firebase) return;
    if (!firebase.apps.length) firebase.initializeApp(CFG);
    fbAuth = firebase.auth();
    fbDb = firebase.firestore();
    fbAuth.onAuthStateChanged(async user => {
      if (user) {
        uid = user.uid;
        $("syncBadge").textContent = "☁️ Nuvem";
        $("authBox").innerHTML = `<p class="mut">Conectado como <b>${user.email}</b></p><div class="row"><button id="btnPushCloud">⬆️ Sincronizar locais</button><button class="d" id="btnLogout">Sair</button></div>`;
        $("btnLogout").onclick = () => fbAuth.signOut();
        $("btnPushCloud").onclick = pushLocalToCloud;
        await pullFromCloud();
      } else {
        uid = null;
        $("syncBadge").textContent = "💾 Local";
        $("authBox").innerHTML = `<button class="p" id="btnLoginGoogle">Entrar com Google</button><p class="mut">Sincroniza suas peças e fotos entre celular e computador.</p>`;
        $("btnLoginGoogle").onclick = () => {
          const prov = new firebase.auth.GoogleAuthProvider();
          fbAuth.signInWithPopup(prov).catch(() => fbAuth.signInWithRedirect(prov));
        };
      }
    });
  } catch (e) {
    console.warn("Firebase init:", e);
  }
}

async function cloudSave(col, id, data) {
  if (!uid || !fbDb) return;
  try { await fbDb.collection("users").doc(uid).collection(col).doc(String(id)).set(data); } catch (e) {}
}
async function cloudDel(col, id) {
  if (!uid || !fbDb) return;
  try { await fbDb.collection("users").doc(uid).collection(col).doc(String(id)).delete(); } catch (e) {}
}
async function pushLocalToCloud() {
  if (!uid || !fbDb) return;
  for (const p of P) await cloudSave("pecas", p.id, p);
  for (const f of FAV) await cloudSave("favs", f.id, f);
  if (BASE_IMG) await cloudSave("meta", "base_img", { id: "base_img", data: BASE_IMG });
  await cloudSave("meta", "proved", { id: "proved", map: PROVED });
  await cloudSave("meta", "used", { id: "used", map: USED });
  alert("Sincronização concluída!");
}
async function pullFromCloud() {
  if (!uid || !fbDb) return;
  try {
    const snapP = await fbDb.collection("users").doc(uid).collection("pecas").get();
    if (!snapP.empty) {
      P = snapP.docs.map(d => d.data());
      P.forEach(p => dbPut("pecas", p));
    } else if (P.length) {
      await pushLocalToCloud();
    }
    const snapF = await fbDb.collection("users").doc(uid).collection("favs").get();
    if (!snapF.empty) {
      FAV = snapF.docs.map(d => d.data());
      FAV.forEach(f => dbPut("favs", f));
    }
    const docBase = await fbDb.collection("users").doc(uid).collection("meta").doc("base_img").get();
    if (docBase.exists && docBase.data().data) {
      BASE_IMG = docBase.data().data;
      dbPut("meta", { id: "base_img", data: BASE_IMG });
    }
    const docProv = await fbDb.collection("users").doc(uid).collection("meta").doc("proved").get();
    if (docProv.exists && docProv.data().map) {
      PROVED = { ...PROVED, ...docProv.data().map };
      dbPut("meta", { id: "proved", map: PROVED });
    }
    const docUsed = await fbDb.collection("users").doc(uid).collection("meta").doc("used").get();
    if (docUsed.exists && docUsed.data().map) {
      USED = { ...USED, ...docUsed.data().map };
      dbPut("meta", { id: "used", map: USED });
    }
    renderPecas();
    renderBaseImg();
    refreshLockOptions();
  } catch (e) {
    console.warn("Pull error:", e);
  }
}

/* ---------- IMAGEM & NAVEGAÇÃO ---------- */
function resizeImage(file, maxDim = 540) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function showTab(n) {
  [1, 2, 3, 4, 5].forEach(i => {
    const sec = $("s" + i), tab = $("t" + i);
    if (sec) sec.classList.toggle("hidden", i !== n);
    if (tab) tab.classList.toggle("on", i === n);
  });
  if (n === 2) { refreshLockOptions(); renderFavs(); }
}
[1, 2, 3, 4, 5].forEach(i => { if ($("t" + i)) $("t" + i).onclick = () => showTab(i); });

/* ---------- API GEMINI (VISÃO) ---------- */
function loadSettings() {
  const k = localStorage.getItem("gemini_api_key") || "";
  $("apiKey").value = k;
  const m = localStorage.getItem("gemini_vision_model") || "";
  $("keyStatus").textContent = k ? `✅ Chave salva${m ? " (" + m + ")" : ""}.` : "⚠️ Cole sua Gemini API Key acima.";
}
$("saveKey").onclick = () => {
  const v = $("apiKey").value.trim();
  if (!v) return;
  localStorage.setItem("gemini_api_key", v);
  loadSettings();
};
$("toggleKey").onclick = () => {
  const inp = $("apiKey");
  inp.type = inp.type === "password" ? "text" : "password";
  $("toggleKey").textContent = inp.type === "password" ? "Mostrar" : "Ocultar";
};
$("delKey").onclick = () => {
  localStorage.removeItem("gemini_api_key");
  localStorage.removeItem("gemini_vision_model");
  loadSettings();
};
$("testKey").onclick = async () => {
  const k = $("apiKey").value.trim();
  if (!k) { $("keyStatus").textContent = "⚠️ Cole a chave primeiro."; return; }
  localStorage.setItem("gemini_api_key", k);
  $("keyStatus").textContent = "⏳ Testando chave...";
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${k}`);
    if (!res.ok) throw new Error("Erro HTTP " + res.status);
    const data = await res.json();
    const names = (data.models || []).map(m => m.name.replace("models/", "")).filter(n => !n.includes("2.5-flash"));
    const pick = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen"].find(c => names.includes(c)) || names.find(n => n.includes("flash")) || "gemini-3.5-flash-lite";
    localStorage.setItem("gemini_vision_model", pick);
    $("keyStatus").textContent = `✅ Chave ativa! Modelo: ${pick}`;
  } catch (e) {
    $("keyStatus").textContent = "❌ Falha: " + e.message;
  }
};

async function analisarImagemComIA(dataUrl) {
  const key = localStorage.getItem("gemini_api_key");
  if (!key) {
    return { _source: "Manual (sem API Key)", categoria: "parte_de_cima", subtipo: "camiseta", modelagem: "oversized", cor_principal: "preto", familia_cor: "neutra_escura", acabamento: "liso", estilo: ["streetwear", "casual"] };
  }
  const base64 = dataUrl.split(",")[1];
  const prompt = `Classifique a peça principal da imagem em JSON válido:
- categoria: "parte_de_cima" | "parte_de_baixo" | "calcado" | "terceira_peca" | "acessorio"
- subtipo:
  * cima: "camiseta" | "camisa" | "moletom"
  * baixo: "calca_jeans" | "calca_cargo" | "calca_jogger" | "calca_chino" | "calca_esportiva" | "bermuda" | "bermuda_agua"
  * calcado: "tenis_skate" | "tenis_casual" | "tenis_esportivo" | "chinelo_sandalia"
  * terceira_peca: "jaqueta" | "overshirt"
  * acessorio: "bone" | "oculos" | "relogio" | "corrente" | "bag"
- modelagem: "slim" | "regular" | "oversized" | "reta" | "larga_baggy"
- familia_cor: "neutra_clara" | "neutra_escura" | "terrosa" | "ponto_de_cor"
- cor_principal: nome da cor em snake_case (ex: verde_musgo, off_white, preto)
- acabamento: "liso" | "estampado" | "estonado" | "texturizado"
- estilo: array com 1 ou mais entre ["streetwear", "casual", "esportivo_treino", "alinhado"]`;

  const saved = localStorage.getItem("gemini_vision_model");
  const candidates = [...new Set([saved, "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen"].filter(Boolean))];
  for (const mod of candidates) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: base64 } }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
        })
      });
      if (res.status === 503 || res.status === 429) { await new Promise(r => setTimeout(r, 1200)); continue; }
      if (!res.ok) continue;
      const json = await res.json();
      const parsed = JSON.parse(json.candidates[0].content.parts[0].text);
      parsed._source = "✨ IA Gemini (" + mod + ")";
      return parsed;
    } catch (e) {}
  }
  return { _source: "⚠️ IA ocupada (confirme manual)", categoria: "parte_de_cima", subtipo: "camiseta", modelagem: "regular", cor_principal: "preto", familia_cor: "neutra_escura", acabamento: "liso", estilo: ["casual"] };
}

/* ---------- FOTO BASE ---------- */
function renderBaseImg() {
  if (BASE_IMG) {
    $("basePrev").src = BASE_IMG;
    $("basePrev").classList.remove("hidden");
    $("baseDel").classList.remove("hidden");
  } else {
    $("basePrev").classList.add("hidden");
    $("baseDel").classList.add("hidden");
  }
}
$("baseCam").onclick = () => $("inBaseCam").click();
$("baseGal").onclick = () => $("inBaseGal").click();
const handleBase = async e => {
  const f = e.target.files[0];
  if (!f) return;
  BASE_IMG = await resizeImage(f, 540);
  dbPut("meta", { id: "base_img", data: BASE_IMG });
  cloudSave("meta", "base_img", { id: "base_img", data: BASE_IMG });
  renderBaseImg();
  e.target.value = "";
};
$("inBaseCam").onchange = handleBase;
$("inBaseGal").onchange = handleBase;
$("baseDel").onclick = () => {
  BASE_IMG = null;
  dbDel("meta", "base_img");
  cloudDel("meta", "base_img");
  renderBaseImg();
};

/* ---------- MODAL DE PEÇA ---------- */
function openModal(item, isNew = true) {
  const state = JSON.parse(JSON.stringify(item));
  if (!Array.isArray(state.estilo) || !state.estilo.length) state.estilo = ["casual"];
  const render = () => {
    const subs = CAT[state.categoria] || [];
    if (!subs.includes(state.subtipo)) state.subtipo = subs[0];
    $("sh").innerHTML = `
      <span class="badge">${state._source || "Editando peça"}</span>
      <h3 style="margin-top:0">${isNew ? "Confirmar etiquetas" : "Editar peça"}</h3>
      <img src="${state.imagem_url}">
      <label class="mut">Categoria</label>
      <div class="chips" id="c_cat">${Object.keys(CAT).map(c => `<button type="button" class="chip ${state.categoria===c?'on':''}" data-v="${c}">${lab(c)}</button>`).join("")}</div>
      <label class="mut">Tipo</label>
      <div class="chips" id="c_sub">${subs.map(s => `<button type="button" class="chip ${state.subtipo===s?'on':''}" data-v="${s}">${lab(s)}</button>`).join("")}</div>
      <label class="mut">Modelagem</label>
      <div class="chips" id="c_mod">${MOD.map(m => `<button type="button" class="chip ${state.modelagem===m?'on':''}" data-v="${m}">${lab(m)}</button>`).join("")}</div>
      <label class="mut">Família de cor</label>
      <div class="chips" id="c_fam">${FAMS.map(f => `<button type="button" class="chip ${state.familia_cor===f?'on':''}" data-v="${f}">${lab(f)}</button>`).join("")}</div>
      <label class="mut">Cor principal</label>
      <input id="inpCor" value="${(state.cor_principal || "").replace(/_/g, " ")}" style="margin-bottom:10px">
      <label class="mut">Acabamento</label>
      <div class="chips" id="c_acab">${ACAB.map(a => `<button type="button" class="chip ${state.acabamento===a?'on':''}" data-v="${a}">${lab(a)}</button>`).join("")}</div>
      <label class="mut">Estilo</label>
      <div class="chips" id="c_est">${EST.map(e => `<button type="button" class="chip ${state.estilo.includes(e)?'on':''}" data-v="${e}">${lab(e)}</button>`).join("")}</div>
      <div class="row" style="margin-top:12px">
        <button type="button" class="p" id="btnSaveItem" style="flex:1">Salvar peça</button>
        <button type="button" id="btnCancelItem">Cancelar</button>
      </div>
    `;
    const bind = (id, key, multi = false) => {
      $(id).querySelectorAll(".chip").forEach(b => b.onclick = () => {
        const v = b.dataset.v;
        if (multi) {
          state.estilo = state.estilo.includes(v) ? state.estilo.filter(x => x !== v) : [...state.estilo, v];
          if (!state.estilo.length) state.estilo = [v];
        } else state[key] = v;
        render();
      });
    };
    bind("c_cat", "categoria");
    bind("c_sub", "subtipo");
    bind("c_mod", "modelagem");
    bind("c_fam", "familia_cor");
    bind("c_acab", "acabamento");
    bind("c_est", "estilo", true);
    $("inpCor").oninput = e => state.cor_principal = e.target.value.trim().toLowerCase().replace(/\s+/g, "_");
    $("btnCancelItem").onclick = () => $("md").classList.remove("on");
    $("btnSaveItem").onclick = () => {
      delete state._source;
      state.nome = `${lab(state.subtipo)} ${state.modelagem === "oversized" ? "Oversized " : ""}${(state.cor_principal || "").replace(/_/g, " ")}`.trim();
      const idx = P.findIndex(x => x.id === state.id);
      if (idx >= 0) P[idx] = state; else P.unshift(state);
      dbPut("pecas", state);
      cloudSave("pecas", state.id, state);
      renderPecas();
      refreshLockOptions();
      $("md").classList.remove("on");
    };
  };
  render();
  $("md").classList.add("on");
}

/* ---------- UPLOAD PEÇAS ---------- */
$("btnCam").onclick = () => $("inCam").click();
$("btnGal").onclick = () => $("inGal").click();
$("btnManual").onclick = () => {
  const blank = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="100%" height="100%" fill="#dedcd5"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#555">Sem foto</text></svg>');
  openModal({ id: Date.now() + "-man", imagem_url: blank, _source: "Cadastro manual", categoria: "parte_de_cima", subtipo: "camiseta", modelagem: "oversized", cor_principal: "preto", familia_cor: "neutra_escura", acabamento: "liso", estilo: ["streetwear", "casual"] }, true);
};
const handleFiles = async e => {
  const files = Array.from(e.target.files || []);
  for (const f of files) {
    $("st").textContent = "⏳ Analisando...";
    const dataUrl = await resizeImage(f, 540);
    const tags = await analisarImagemComIA(dataUrl);
    $("st").textContent = "";
    openModal({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 6), imagem_url: dataUrl, ...tags }, true);
  }
  e.target.value = "";
};
$("inCam").onchange = handleFiles;
$("inGal").onchange = handleFiles;

/* ---------- FILTROS & VERSATILIDADE ---------- */
$("catFilter").querySelectorAll(".chip").forEach(b => b.onclick = () => {
  $("catFilter").querySelectorAll(".chip").forEach(x => x.classList.remove("on"));
  b.classList.add("on");
  curFilter = b.dataset.f;
  renderPecas();
});

function isValidBase(top, bot, oc) {
  if (oc !== "qualquer" && (!top.estilo.includes(oc) || !bot.estilo.includes(oc))) return false;
  if (top.modelagem === "oversized" && (bot.modelagem === "slim" || bot.subtipo === "calca_esportiva")) return false;
  const topSport = top.estilo.length === 1 && top.estilo[0] === "esportivo_treino";
  const botSport = bot.estilo.length === 1 && bot.estilo[0] === "esportivo_treino";
  if (topSport !== botSport) return false;
  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa" && top.cor_principal === bot.cor_principal) return false;
  return true;
}

function isValidShoe(top, bot, shoe) {
  const shoeSport = shoe.estilo.length === 1 && shoe.estilo[0] === "esportivo_treino";
  const topSport = top.estilo.length === 1 && top.estilo[0] === "esportivo_treino";
  if (shoeSport !== topSport) return false;
  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa" && shoe.familia_cor !== "neutra_clara") return false;
  return true;
}

function calcVersatility(item) {
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  let count = 0;
  if (item.categoria === "parte_de_cima") {
    for (const b of bots) if (isValidBase(item, b, "qualquer")) count += Math.max(1, shoes.filter(s => isValidShoe(item, b, s)).length);
  } else if (item.categoria === "parte_de_baixo") {
    for (const t of tops) if (isValidBase(t, item, "qualquer")) count += Math.max(1, shoes.filter(s => isValidShoe(t, item, s)).length);
  } else if (item.categoria === "calcado") {
    for (const t of tops) for (const b of bots) if (isValidBase(t, b, "qualquer") && isValidShoe(t, b, item)) count++;
  } else {
    count = tops.length * bots.length;
  }
  return count;
}

function renderPecas() {
  const list = curFilter === "all" ? P : P.filter(x => x.categoria === curFilter);
  $("pecas").innerHTML = list.map(p => {
    const v = calcVersatility(p);
    return `<div class="card item"><button class="x" onclick="delPeca('${p.id}')">×</button><img src="${p.imagem_url}" onclick="editPeca('${p.id}')"><div class="f"><b>${p.nome}</b><span class="mut">${lab(p.modelagem)} · ${lab(p.familia_cor)}</span><div style="margin-top:4px"><span class="badge">🔗 ${v} looks</span></div></div></div>`;
  }).join("") || `<p class="mut">Nenhuma peça nesta categoria.</p>`;
}
window.delPeca = id => { P = P.filter(x => x.id !== id); dbDel("pecas", id); cloudDel("pecas", id); renderPecas(); refreshLockOptions(); };
window.editPeca = id => { const it = P.find(x => x.id === id); if (it) openModal(it, false); };

function refreshLockOptions() {
  const sel = $("lockItem");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = `<option value="">🔒 Peça obrigatória: Todas</option>` +
    P.map(p => `<option value="${p.id}">🔒 ${p.nome}</option>`).join("");
  if (P.some(p => p.id === prev)) sel.value = prev;
}

/* ---------- MOTOR DE LOOKS AGRUPADO + TOP 5 ---------- */
function scoreGroup(top, bot, shoes, per, cl) {
  let score = 10;
  const isBermuda = bot.subtipo === "bermuda" || bot.subtipo === "bermuda_agua";
  const isWater = bot.subtipo === "bermuda_agua";
  const hasChinelo = shoes.some(s => s.subtipo === "chinelo_sandalia");

  if (cl === "praia") {
    if (isWater) score += 25;
    else if (isBermuda) score += 15;
    if (hasChinelo) score += 15;
    if (top.subtipo === "moletom") score -= 12;
  } else if (cl === "calor") {
    if (isBermuda && !isWater) score += 16;
    if (isWater) score += 5;
    if (top.subtipo === "moletom") score -= 10;
  } else if (cl === "frio") {
    if (!isBermuda) score += 16;
    if (top.subtipo === "moletom" || top.subtipo === "camisa") score += 10;
  }

  if (per === "dia") {
    if (top.familia_cor === "neutra_clara" || top.acabamento === "estonado" || top.familia_cor === "terrosa") score += 10;
    if (top.familia_cor === "neutra_escura" && bot.familia_cor === "neutra_escura") score -= 6;
  } else if (per === "noite") {
    if (bot.familia_cor === "neutra_escura") score += 10;
    if (top.familia_cor !== bot.familia_cor) score += 6;
  }

  const baseKey = `${top.id}_${bot.id}`;
  if (USED[baseKey]) score -= 8;
  return score;
}

$("gen").onclick = () => {
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  const thirds = P.filter(x => x.categoria === "terceira_peca");
  const accs = P.filter(x => x.categoria === "acessorio");

  if (!tops.length || !bots.length || !shoes.length) {
    $("msg").textContent = "Cadastre pelo menos 1 parte de cima, 1 parte de baixo e 1 calçado.";
    return;
  }

  const per = $("per").value, cl = $("cl").value, oc = $("oc").value, lockId = $("lockItem").value;
  const groups = [];

  for (const t of tops) {
    for (const b of bots) {
      if (!isValidBase(t, b, oc)) continue;
      let compatShoes = shoes.filter(s => isValidShoe(t, b, s));
      if (!compatShoes.length) continue;

      if (lockId) {
        const matchBase = t.id === lockId || b.id === lockId;
        const matchShoe = compatShoes.some(s => s.id === lockId);
        const matchThird = thirds.some(th => th.id === lockId);
        const matchAcc = accs.some(ac => ac.id === lockId);
        if (!matchBase && !matchShoe && !matchThird && !matchAcc) continue;
        if (matchShoe) compatShoes = compatShoes.filter(s => s.id === lockId);
      }

      // Ordena tênis compatíveis pelo clima/período
      compatShoes.sort((a, z) => {
        const sa = (cl === "praia" && a.subtipo === "chinelo_sandalia" ? 10 : 0) + (per === "dia" && a.familia_cor === "neutra_clara" ? 5 : 0);
        const sz = (cl === "praia" && z.subtipo === "chinelo_sandalia" ? 10 : 0) + (per === "dia" && z.familia_cor === "neutra_clara" ? 5 : 0);
        return sz - sa;
      });

      const selThird = thirds.find(th => th.id === lockId) || (cl === "frio" && thirds.length ? thirds[0] : null);
      const selAcc = accs.find(ac => ac.id === lockId) || (accs.length ? accs[0] : null);

      groups.push({
        top: t,
        bot: b,
        shoes: compatShoes,
        selShoeIdx: 0,
        thirds,
        selThirdId: selThird ? selThird.id : "",
        accs,
        selAccId: selAcc ? selAcc.id : "",
        score: scoreGroup(t, b, compatShoes, per, cl) + Math.random() * 2
      });
    }
  }

  if (!groups.length) {
    $("msg").textContent = "Nenhuma combinação encontrada para esse filtro.";
    $("out").innerHTML = "";
    $("btnMore").classList.add("hidden");
    return;
  }

  groups.sort((a, b) => b.score - a.score);
  groupedPicks = groups;
  visibleCount = 6;
  $("msg").textContent = `${groups.length} base(s) de look encontrada(s) (Top 5 melhores no topo):`;
  renderGroups();
};

function getComboKey(g) {
  const sh = g.shoes[g.selShoeIdx];
  return [g.top.id, g.bot.id, sh.id, g.selThirdId, g.selAccId].filter(Boolean).join("_");
}

function renderGroups() {
  const slice = groupedPicks.slice(0, visibleCount);
  $("out").innerHTML = slice.map((g, i) => {
    const sh = g.shoes[g.selShoeIdx];
    const th = P.find(x => x.id === g.selThirdId);
    const ac = P.find(x => x.id === g.selAccId);
    const cKey = getComboKey(g);
    const baseKey = `${g.top.id}_${g.bot.id}`;
    const provedImg = PROVED[cKey];
    const usedDate = USED[baseKey];

    return `
      <div class="box">
        <div class="row" style="justify-content:space-between;margin-bottom:6px">
          <div>
            ${i < 5 ? `<span class="badge top">⭐ Top #${i + 1}</span>` : `<span class="badge">Look #${i + 1}</span>`}
            ${provedImg ? `<span class="badge ok">✅ Já provado</span>` : ""}
            ${usedDate ? `<span class="badge">📅 Usado: ${usedDate}</span>` : ""}
          </div>
          <span class="mut">${g.shoes.length} calçado(s)</span>
        </div>

        <div class="look">
          <div><img src="${g.top.imagem_url}"><span>${g.top.nome}</span></div>
          <div><img src="${g.bot.imagem_url}"><span>${g.bot.nome}</span></div>
          <div><img src="${sh.imagem_url}"><span>${sh.nome}</span></div>
        </div>

        <div style="margin:8px 0">
          <span class="mut">👟 Trocar calçado (${g.shoes.length}):</span>
          <div class="thumbs">
            ${g.shoes.map((s, si) => `<img src="${s.imagem_url}" title="${s.nome}" class="thumb ${si === g.selShoeIdx ? 'on' : ''}" onclick="pickShoe(${i}, ${si})">`).join("")}
          </div>
        </div>

        ${g.thirds.length ? `
        <div style="margin:8px 0">
          <span class="mut">🧥 3ª Peça opcional:</span>
          <div class="thumbs">
            <button type="button" class="chip ${!g.selThirdId ? 'on' : ''}" onclick="pickThird(${i}, '')">Sem</button>
            ${g.thirds.map(t => `<img src="${t.imagem_url}" title="${t.nome}" class="thumb ${g.selThirdId === t.id ? 'on' : ''}" onclick="pickThird(${i}, '${t.id}')">`).join("")}
          </div>
        </div>` : ""}

        ${g.accs.length ? `
        <div style="margin:8px 0">
          <span class="mut">⌚ Acessório opcional:</span>
          <div class="thumbs">
            <button type="button" class="chip ${!g.selAccId ? 'on' : ''}" onclick="pickAcc(${i}, '')">Sem</button>
            ${g.accs.map(a => `<img src="${a.imagem_url}" title="${a.nome}" class="thumb ${g.selAccId === a.id ? 'on' : ''}" onclick="pickAcc(${i}, '${a.id}')">`).join("")}
          </div>
        </div>` : ""}

        ${th || ac ? `<p class="mut">Extras selecionados: ${[th?.nome, ac?.nome].filter(Boolean).join(" + ")}</p>` : ""}

        <div class="row" style="margin-top:10px;margin-bottom:0">
          <button class="p" onclick="vestirNoGemini(${i})">✨ Vestir no Gemini</button>
          <button onclick="anexarFotoLook(${i})">📸 Anexar foto</button>
          <button onclick="marcarUsado(${i})">📅 Usei hoje</button>
          <button onclick="favLook(${i})">⭐</button>
        </div>
        <div id="tryRes_${i}">${provedImg ? `<img src="${provedImg}" class="tryon-img">` : ""}</div>
      </div>
    `;
  }).join("");

  const rem = groupedPicks.length - visibleCount;
  if (rem > 0) {
    $("btnMore").classList.remove("hidden");
    $("btnMore").textContent = `➕ Mostrar mais (${rem} restantes)`;
  } else {
    $("btnMore").classList.add("hidden");
  }
}

$("btnMore").onclick = () => { visibleCount += 6; renderGroups(); };
window.pickShoe = (gi, si) => { groupedPicks[gi].selShoeIdx = si; renderGroups(); };
window.pickThird = (gi, id) => { groupedPicks[gi].selThirdId = id; renderGroups(); };
window.pickAcc = (gi, id) => { groupedPicks[gi].selAccId = id; renderGroups(); };

window.marcarUsado = gi => {
  const g = groupedPicks[gi];
  const baseKey = `${g.top.id}_${g.bot.id}`;
  const hoje = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  USED[baseKey] = hoje;
  dbPut("meta", { id: "used", map: USED });
  cloudSave("meta", "used", { id: "used", map: USED });
  renderGroups();
};

/* ---------- VESTIR NO GEMINI + ANEXAR FOTO ---------- */
function dataURLtoFile(dataurl, filename) {
  const arr = dataurl.split(','), mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], filename, { type: mime });
}

window.vestirNoGemini = async gi => {
  const g = groupedPicks[gi];
  const sh = g.shoes[g.selShoeIdx];
  const th = P.find(x => x.id === g.selThirdId);
  const ac = P.find(x => x.id === g.selAccId);
  const resBox = $("tryRes_" + gi);

  if (!BASE_IMG) {
    resBox.innerHTML = `<p class="mut">⚠️ Cadastre sua <b>Foto base de corpo inteiro</b> na aba <b>Perfil</b> primeiro.</p>`;
    return;
  }

  let idxImg = 2;
  const lines = [
    `1. Parte de cima (imagem ${idxImg++}): ${g.top.nome} (modelagem ${g.top.modelagem}, ${g.top.acabamento}).`,
    `2. Parte de baixo (imagem ${idxImg++}): ${g.bot.nome} (modelagem ${g.bot.modelagem}).`,
    `3. Calçado (imagem ${idxImg++}): ${sh.nome}.`
  ];
  const files = [
    dataURLtoFile(BASE_IMG, "1-pessoa-base.jpg"),
    dataURLtoFile(g.top.imagem_url, "2-cima.jpg"),
    dataURLtoFile(g.bot.imagem_url, "3-baixo.jpg"),
    dataURLtoFile(sh.imagem_url, "4-calcado.jpg")
  ];

  if (th) {
    lines.push(`4. Terceira peça (imagem ${idxImg++}): ${th.nome} usada aberta por cima.`);
    files.push(dataURLtoFile(th.imagem_url, "5-terceira-peca.jpg"));
  }
  if (ac) {
    lines.push(`${th ? 5 : 4}. Acessório (imagem ${idxImg++}): ${ac.nome}.`);
    files.push(dataURLtoFile(ac.imagem_url, "6-acessorio.jpg"));
  }

  const prompt = `Vista a pessoa da primeira foto usando exatamente as peças das imagens seguintes, mantendo perfeitamente o rosto, o corpo, a pose e o fundo originais da pessoa:
${lines.join("
")}
Respeite o caimento realista do tecido e iluminação natural.`;

  try { await navigator.clipboard.writeText(prompt); } catch (e) {}

  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, text: prompt });
      resBox.innerHTML = `<p class="mut">✅ Prompt copiado! Cole no Gemini, gere a foto e depois clique em <b>📸 Anexar foto</b>.</p>`;
      return;
    } catch (e) {}
  }

  resBox.innerHTML = `
    <p class="mut">📋 Prompt copiado! Baixe as imagens abaixo e cole no Gemini:</p>
    <div class="row">
      ${files.map(f => `<a href="${URL.createObjectURL(f)}" download="${f.name}"><button type="button">⬇ ${f.name}</button></a>`).join("")}
    </div>
  `;
};

window.anexarFotoLook = gi => {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = "image/*";
  inp.onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const url = await resizeImage(f, 680);
    const cKey = getComboKey(groupedPicks[gi]);
    PROVED[cKey] = url;
    dbPut("meta", { id: "proved", map: PROVED });
    cloudSave("meta", "proved", { id: "proved", map: PROVED });
    renderGroups();
  };
  inp.click();
};

window.favLook = gi => {
  const g = groupedPicks[gi];
  const sh = g.shoes[g.selShoeIdx];
  const cKey = getComboKey(g);
  const fav = { id: Date.now() + "", top: g.top, bot: g.bot, shoe: sh, tryon_url: PROVED[cKey] || null };
  FAV.unshift(fav);
  dbPut("favs", fav);
  cloudSave("favs", fav.id, fav);
  renderFavs();
};

function renderFavs() {
  $("favs").innerHTML = FAV.length ? FAV.map(f => `
    <div class="card" style="margin-bottom:10px">
      <button class="x" onclick="delFav('${f.id}')">×</button>
      <div class="look">
        <div><img src="${f.top.imagem_url}"><span>${f.top.nome}</span></div>
        <div><img src="${f.bot.imagem_url}"><span>${f.bot.nome}</span></div>
        <div><img src="${f.shoe.imagem_url}"><span>${f.shoe.nome}</span></div>
      </div>
      ${f.tryon_url ? `<img src="${f.tryon_url}" class="tryon-img">` : ""}
    </div>
  `).join("") : `<p class="mut">Nenhum look favoritado ainda.</p>`;
}
window.delFav = id => { FAV = FAV.filter(x => x.id !== id); dbDel("favs", id); cloudDel("favs", id); renderFavs(); };

/* ---------- ABA 3: PLANEJADOR DE MALA (MÚLTIPLA ESCOLHA) ---------- */
$("malaDestinos").querySelectorAll(".chip").forEach(b => b.onclick = () => {
  b.classList.toggle("on");
  if (!document.querySelectorAll("#malaDestinos .chip.on").length) b.classList.add("on");
});

$("genMala").onclick = () => {
  const dias = Math.max(1, Math.min(30, parseInt($("malaDias").value || "4", 10)));
  const dests = Array.from(document.querySelectorAll("#malaDestinos .chip.on")).map(b => b.dataset.v);

  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  const thirds = P.filter(x => x.categoria === "terceira_peca");
  const accs = P.filter(x => x.categoria === "acessorio");

  if (!tops.length || !bots.length || !shoes.length) {
    $("malaOut").innerHTML = `<p class="mut">Cadastre peças na aba <b>Peças</b> primeiro.</p>`;
    return;
  }

  const scoreForTrip = item => {
    let s = calcVersatility(item);
    if (dests.includes("praia")) {
      if (item.subtipo === "bermuda_agua") s += 30;
      if (item.subtipo === "bermuda") s += 18;
      if (item.subtipo === "chinelo_sandalia") s += 25;
      if (item.subtipo === "oculos" || item.subtipo === "bone") s += 15;
    }
    if (dests.includes("cidade") || dests.includes("misto")) {
      if (item.subtipo === "bermuda" || item.subtipo === "calca_cargo" || item.subtipo === "calca_jeans") s += 15;
      if (item.categoria === "calcado" && item.subtipo !== "chinelo_sandalia") s += 18;
      if (item.subtipo === "camisa" || item.familia_cor === "neutra_clara") s += 10;
    }
    if (dests.includes("frio")) {
      if (item.categoria === "parte_de_baixo" && !item.subtipo.includes("bermuda")) s += 25;
      if (item.subtipo === "moletom" || item.categoria === "terceira_peca") s += 25;
    }
    return s;
  };

  const nTops = Math.min(tops.length, dias);
  const nBots = Math.min(bots.length, Math.max(2, Math.ceil(dias / 2)));
  const nShoes = Math.min(shoes.length, dests.includes("praia") && dests.length > 1 ? 2 : 1);

  const pickTops = [...tops].sort((a, b) => scoreForTrip(b) - scoreForTrip(a)).slice(0, nTops);
  const pickBots = [...bots].sort((a, b) => scoreForTrip(b) - scoreForTrip(a)).slice(0, nBots);
  const pickShoes = [...shoes].sort((a, b) => scoreForTrip(b) - scoreForTrip(a)).slice(0, nShoes);
  const pickThird = (dests.includes("frio") || dests.includes("misto")) && thirds.length ? [[...thirds].sort((a, b) => scoreForTrip(b) - scoreForTrip(a))[0]] : [];
  const pickAccs = [...accs].sort((a, b) => scoreForTrip(b) - scoreForTrip(a)).slice(0, 2);

  const allBag = [...pickTops, ...pickBots, ...pickShoes, ...pickThird, ...pickAccs];
  const combosCount = pickTops.length * pickBots.length;

  $("malaOut").innerHTML = `
    <div class="box">
      <h3 style="margin-top:0">🎒 Checklist (${dias} dias · ${dests.map(d => d.toUpperCase()).join(" + ")})</h3>
      <p class="mut"><b>${allBag.length} peças</b> selecionadas que geram até <b>${combosCount} combinações</b>:</p>
      <div class="grid" style="margin-top:10px">
        ${allBag.map(p => `<div class="card item"><img src="${p.imagem_url}"><div class="f"><b>${p.nome}</b><span class="mut">${lab(p.categoria)}</span></div></div>`).join("")}
      </div>
    </div>
  `;
};

/* ---------- ABA 4: SIMULADOR DE COMPRA ---------- */
$("btnBuyGal").onclick = () => $("inBuyGal").click();
$("inBuyGal").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  $("buyOut").innerHTML = `<p class="mut">⏳ Analisando peça de loja e cruzando com seu armário...</p>`;
  const url = await resizeImage(f, 540);
  const tags = await analisarImagemComIA(url);
  const cand = { id: "buy-" + Date.now(), imagem_url: url, ...tags };
  cand.nome = `${lab(cand.subtipo)} ${cand.modelagem === "oversized" ? "Oversized " : ""}${(cand.cor_principal || "").replace(/_/g, " ")}`.trim();

  const matches = [];
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");

  if (cand.categoria === "parte_de_cima") {
    for (const b of bots) if (isValidBase(cand, b, "qualquer")) {
      const s = shoes.find(sh => isValidShoe(cand, b, sh));
      if (s) matches.push({ top: cand, bot: b, shoe: s });
    }
  } else if (cand.categoria === "parte_de_baixo") {
    for (const t of tops) if (isValidBase(t, cand, "qualquer")) {
      const s = shoes.find(sh => isValidShoe(t, cand, sh));
      if (s) matches.push({ top: t, bot: cand, shoe: s });
    }
  } else if (cand.categoria === "calcado") {
    for (const t of tops) for (const b of bots) if (isValidBase(t, b, "qualquer") && isValidShoe(t, b, cand)) {
      matches.push({ top: t, bot: b, shoe: cand });
    }
  }

  $("buyOut").innerHTML = `
    <div class="box">
      <h3 style="margin-top:0">${cand.nome}</h3>
      <p class="mut">${lab(cand.categoria)} · ${lab(cand.modelagem)} · ${lab(cand.familia_cor)}</p>
      <p><b>Desbloqueia ${matches.length} look(s)</b> com as peças que você já tem!</p>
      ${matches.slice(0, 3).map((m, idx) => `
        <div class="look" style="border-top:1px solid var(--bd);padding-top:8px">
          <div><img src="${m.top.imagem_url}"><span>${m.top.nome}</span></div>
          <div><img src="${m.bot.imagem_url}"><span>${m.bot.nome}</span></div>
          <div><img src="${m.shoe.imagem_url}"><span>${m.shoe.nome}</span></div>
        </div>
      `).join("")}
      <div class="row" style="margin-top:10px">
        <button class="p" id="btnAddBought">✅ Comprei! Mover para Peças</button>
      </div>
    </div>
  `;
  $("btnAddBought").onclick = () => {
    delete cand._source;
    cand.id = Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    P.unshift(cand);
    dbPut("pecas", cand);
    cloudSave("pecas", cand.id, cand);
    renderPecas();
    refreshLockOptions();
    $("buyOut").innerHTML = `<p class="mut">✅ Peça adicionada ao seu guarda-roupa!</p>`;
  };
  e.target.value = "";
};

/* ---------- BOOT ---------- */
(async () => {
  dbh = await openDB();
  P = await dbAll("pecas");
  FAV = await dbAll("favs");
  const meta = await dbAll("meta");
  const b = meta.find(x => x.id === "base_img");
  if (b) BASE_IMG = b.data;
  const pr = meta.find(x => x.id === "proved");
  if (pr && pr.map) PROVED = pr.map;
  const us = meta.find(x => x.id === "used");
  if (us && us.map) USED = us.map;

  loadSettings();
  renderPecas();
  renderBaseImg();
  refreshLockOptions();
  initFirebase();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
