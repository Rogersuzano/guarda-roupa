// Guarda-Roupa Inteligente v18 - script.js
window.onerror = function(msg, url, line) {
  const errBox = document.getElementById("globalErr");
  if (errBox) {
    errBox.style.display = "block";
    errBox.textContent = "Erro JS: " + msg + " (L" + line + ")";
  }
};

const CAT = {
  parte_de_cima: ["camiseta", "camisa", "moletom"],
  parte_de_baixo: ["calca_jeans", "calca_cargo", "calca_jogger", "calca_chino", "calca_esportiva", "bermuda", "bermuda_agua"],
  calcado: ["tenis_skate", "tenis_casual", "tenis_esportivo", "chinelo_sandalia"],
  terceira_peca: ["jaqueta"],
  acessorio: ["bone_chapeu", "relogio_pulseira", "corrente_colar", "oculos", "bag_mochila"]
};

const MOD = ["slim", "regular", "oversized", "reta", "larga_baggy"];
const FAMS = ["neutra_clara", "neutra_escura", "terrosa", "ponto_de_cor"];
const ACAB = ["liso", "estampado", "estonado", "texturizado"];
const EST = ["streetwear", "casual", "esportivo_treino", "alinhado"];

const LAB = {
  parte_de_cima: "Parte de cima",
  parte_de_baixo: "Parte de baixo",
  calcado: "Calçado",
  terceira_peca: "3ª Peça",
  acessorio: "Acessório",
  camiseta: "Camiseta",
  camisa: "Camisa",
  moletom: "Moletom",
  jaqueta: "Jaqueta",
  calca_jeans: "Calça jeans",
  calca_cargo: "Calça cargo",
  calca_jogger: "Calça jogger",
  calca_chino: "Calça chino",
  calca_esportiva: "Calça esportiva",
  bermuda: "Bermuda",
  bermuda_agua: "Bermuda de água",
  tenis_skate: "Tênis skate",
  tenis_casual: "Tênis casual",
  tenis_esportivo: "Tênis esportivo",
  chinelo_sandalia: "Chinelo / Sandália",
  bone_chapeu: "Boné / Chapéu",
  relogio_pulseira: "Relógio / Pulseira",
  corrente_colar: "Corrente / Colar",
  oculos: "Óculos",
  bag_mochila: "Bag / Mochila",
  neutra_clara: "Neutra clara",
  neutra_escura: "Neutra escura",
  terrosa: "Terrosa",
  ponto_de_cor: "Ponto de cor",
  larga_baggy: "Larga/Baggy",
  esportivo_treino: "Esportivo/Treino"
};

const $ = id => document.getElementById(id);
const lab = k => LAB[k] || (k ? k.replace(/_/g, " ") : "");

let P = [];
let FAV = [];
let USED_MAP = {};
let BASE_IMG = null;
let dbh = null;
let currentFilter = "todas";
let currentGroups = [];
let shownCount = 6;
let currentBuyItem = null;

// --- NAVEGAÇÃO IMEDIATA (ANTES DE QUALQUER COISA ASSÍNCRONA) ---
function showTab(n) {
  [1, 2, 3, 4, 5].forEach(i => {
    const sec = $("s" + i);
    const tab = $("t" + i);
    if (sec) sec.classList.toggle("hidden", i !== n);
    if (tab) tab.classList.toggle("on", i === n);
  });
  if (n === 2) {
    updateLockSelect();
    renderFavs();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  [1, 2, 3, 4, 5].forEach(i => {
    const btn = $("t" + i);
    if (btn) btn.onclick = () => showTab(i);
  });
  initApp();
});

// --- INDEXED DB LOCAL ---
function openDB() {
  return new Promise(res => {
    try {
      const req = indexedDB.open("guarda-roupa-v2", 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("pecas")) db.createObjectStore("pecas", { keyPath: "id" });
        if (!db.objectStoreNames.contains("favs")) db.createObjectStore("favs", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "id" });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(null);
    } catch (e) {
      res(null);
    }
  });
}

const dbAll = s => new Promise(r => {
  if (!dbh) return r([]);
  try {
    const q = dbh.transaction(s).objectStore(s).getAll();
    q.onsuccess = () => r(q.result || []);
    q.onerror = () => r([]);
  } catch (e) { r([]); }
});

const dbPut = (s, o) => {
  if (!dbh) return;
  try { dbh.transaction(s, "readwrite").objectStore(s).put(o); } catch (e) {}
};

const dbDel = (s, id) => {
  if (!dbh) return;
  try { dbh.transaction(s, "readwrite").objectStore(s).delete(id); } catch (e) {}
};

// --- FIREBASE (CARREGAMENTO SEGURO) ---
let fbAuth = null, fbDb = null, currentUser = null;
const firebaseConfig = {
  apiKey: "AIzaSyDAg-djDQH00STZxPI2oXJ9I-AmFyA8tuQ",
  authDomain: "guarda-roupa-e6716.firebaseapp.com",
  projectId: "guarda-roupa-e6716",
  storageBucket: "guarda-roupa-e6716.firebasestorage.app",
  messagingSenderId: "319746855853",
  appId: "1:319746855853:web:6de1cd4f278fdcd9a28724"
};

async function initFirebase() {
  try {
    const appMod = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    const authMod = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
    const fsMod = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");

    const app = appMod.initializeApp(firebaseConfig);
    fbAuth = authMod.getAuth(app);
    fbDb = fsMod.getFirestore(app);

    window._fb = { authMod, fsMod };

    authMod.onAuthStateChanged(fbAuth, async user => {
      currentUser = user;
      const badge = $("syncBadge");
      const authStatus = $("authStatus");
      if (user) {
        if (badge) badge.textContent = "☁️ Nuvem";
        if (authStatus) authStatus.textContent = "Conectado como " + (user.email || user.displayName);
        if ($("btnLogin")) $("btnLogin").classList.add("hidden");
        if ($("btnLogout")) $("btnLogout").classList.remove("hidden");
        if ($("btnSyncUp")) $("btnSyncUp").classList.remove("hidden");
        await syncFromCloud();
      } else {
        if (badge) badge.textContent = "💾 Local";
        if (authStatus) authStatus.textContent = "Entre com sua conta Google para sincronizar entre celular e computador.";
        if ($("btnLogin")) $("btnLogin").classList.remove("hidden");
        if ($("btnLogout")) $("btnLogout").classList.add("hidden");
        if ($("btnSyncUp")) $("btnSyncUp").classList.add("hidden");
      }
    });
  } catch (err) {
    console.warn("Firebase offline ou bloqueado:", err);
    if ($("authStatus")) $("authStatus").textContent = "Modo offline ativo (nuvem indisponível nesta rede).";
  }
}

async function syncToCloud(colName, docId, dataObj) {
  if (!currentUser || !fbDb || !window._fb) return;
  try {
    const { doc, setDoc } = window._fb.fsMod;
    await setDoc(doc(fbDb, "users", currentUser.uid, colName, String(docId)), dataObj);
  } catch (e) { console.warn("Erro syncToCloud:", e); }
}

async function deleteFromCloud(colName, docId) {
  if (!currentUser || !fbDb || !window._fb) return;
  try {
    const { doc, deleteDoc } = window._fb.fsMod;
    await deleteDoc(doc(fbDb, "users", currentUser.uid, colName, String(docId)));
  } catch (e) { console.warn("Erro deleteFromCloud:", e); }
}

async function syncFromCloud() {
  if (!currentUser || !fbDb || !window._fb) return;
  try {
    const { collection, getDocs } = window._fb.fsMod;
    const pSnap = await getDocs(collection(fbDb, "users", currentUser.uid, "pecas"));
    const cloudP = [];
    pSnap.forEach(d => cloudP.push(d.data()));

    if (cloudP.length > 0) {
      P = cloudP;
      for (const item of P) dbPut("pecas", item);
    } else if (P.length > 0) {
      for (const item of P) await syncToCloud("pecas", item.id, item);
    }

    const fSnap = await getDocs(collection(fbDb, "users", currentUser.uid, "favs"));
    const cloudF = [];
    fSnap.forEach(d => cloudF.push(d.data()));
    if (cloudF.length > 0) {
      FAV = cloudF;
      for (const f of FAV) dbPut("favs", f);
    }

    const mSnap = await getDocs(collection(fbDb, "users", currentUser.uid, "meta"));
    mSnap.forEach(d => {
      const data = d.data();
      if (d.id === "base_img" && data.data) {
        BASE_IMG = data.data;
        dbPut("meta", { id: "base_img", data: BASE_IMG });
      }
      if (d.id === "used_map" && data.map) {
        USED_MAP = data.map;
        dbPut("meta", { id: "used_map", map: USED_MAP });
      }
    });

    renderBaseImg();
    renderPecas();
    updateLockSelect();
    renderFavs();
  } catch (e) {
    console.warn("Erro syncFromCloud:", e);
  }
}

// --- UTILITÁRIOS DE IMAGEM ---
function resizeImage(file, maxDim = 650) {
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
        resolve(c.toDataURL("image/jpeg", 0.78));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// --- IA GEMINI VISÃO ---
async function analisarImagemComIA(dataUrl) {
  const key = localStorage.getItem("gemini_api_key");
  const fallbackManual = {
    _source: "Manual (sem API Key)",
    categoria: "parte_de_cima",
    subtipo: "camiseta",
    modelagem: "regular",
    cor_principal: "preto",
    familia_cor: "neutra_escura",
    acabamento: "liso",
    estilo: ["casual"]
  };
  if (!key) return fallbackManual;

  const base64 = dataUrl.split(",")[1];
  const prompt = `Classifique esta peça de roupa, calçado ou acessório masculino e retorne APENAS JSON válido:
{
  "categoria": "parte_de_cima | parte_de_baixo | calcado | terceira_peca | acessorio",
  "subtipo": "camiseta | camisa | moletom | calca_jeans | calca_cargo | calca_jogger | calca_chino | calca_esportiva | bermuda | bermuda_agua | tenis_skate | tenis_casual | tenis_esportivo | chinelo_sandalia | jaqueta | bone_chapeu | relogio_pulseira | corrente_colar | oculos | bag_mochila",
  "modelagem": "slim | regular | oversized | reta | larga_baggy",
  "cor_principal": "nome_da_cor_em_portugues",
  "familia_cor": "neutra_clara | neutra_escura | terrosa | ponto_de_cor",
  "acabamento": "liso | estampado | estonado | texturizado",
  "estilo": ["streetwear", "casual", "esportivo_treino", "alinhado"]
}`;

  const savedModel = localStorage.getItem("gemini_vision_model");
  const models = [savedModel, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-hydrogen", "gemini-3.8-flash"].filter(Boolean);
  const uniqueModels = [...new Set(models)];

  for (const mod of uniqueModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: base64 } }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
          })
        });
        if (res.status === 503 || res.status === 429) {
          await new Promise(r => setTimeout(r, 1200));
          continue;
        }
        if (!res.ok) break;
        const json = await res.json();
        const txt = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) {
          localStorage.setItem("gemini_vision_model", mod);
          const parsed = JSON.parse(txt);
          parsed._source = "✨ IA (" + mod + ")";
          return parsed;
        }
      } catch (e) {
        await new Promise(r => setTimeout(r, 800));
      }
    }
  }
  fallbackManual._source = "⚠️ IA ocupada — marque abaixo";
  return fallbackManual;
}

// --- MODAL DE CONFIRMAÇÃO / EDIÇÃO ---
function openModal(item, isNew = true, onSaveCallback = null) {
  const state = JSON.parse(JSON.stringify(item));
  if (!Array.isArray(state.estilo) || !state.estilo.length) state.estilo = ["casual"];

  const render = () => {
    const subs = CAT[state.categoria] || ["camiseta"];
    if (!subs.includes(state.subtipo)) state.subtipo = subs[0];

    $("sh").innerHTML = `
      <span class="badge">${state._source || "Editando"}</span>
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
        <button type="button" class="p" id="btnSaveItem" style="flex:1">${onSaveCallback ? "Analisar compra" : "Salvar peça"}</button>
        <button type="button" id="btnCancelItem">Cancelar</button>
      </div>
    `;

    const bind = (id, key, multi = false) => {
      const el = $(id);
      if (!el) return;
      el.querySelectorAll(".chip").forEach(b => b.onclick = () => {
        const v = b.dataset.v;
        if (multi) {
          state.estilo = state.estilo.includes(v) ? state.estilo.filter(x => x !== v) : [...state.estilo, v];
          if (!state.estilo.length) state.estilo = [v];
        } else {
          state[key] = v;
        }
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
    $("btnSaveItem").onclick = async () => {
      delete state._source;
      const modTxt = (state.modelagem === "oversized" && state.categoria === "parte_de_cima") ? "Oversized " : "";
      state.nome = `${lab(state.subtipo)} ${modTxt}${(state.cor_principal || "").replace(/_/g, " ")}`.trim();
      $("md").classList.remove("on");

      if (onSaveCallback) {
        onSaveCallback(state);
        return;
      }

      const idx = P.findIndex(x => x.id === state.id);
      if (idx >= 0) P[idx] = state; else P.unshift(state);
      dbPut("pecas", state);
      await syncToCloud("pecas", state.id, state);
      renderPecas();
      updateLockSelect();
    };
  };

  render();
  $("md").classList.add("on");
}

// --- REGRAS DE COMPATIBILIDADE E VERSATILIDADE ---
function isCompatiblePair(top, bot, shoe) {
  if (!top || !bot || !shoe) return false;
  if (top.modelagem === "oversized" && (bot.modelagem === "slim" || bot.subtipo === "calca_esportiva")) return false;
  const topSport = top.estilo.length === 1 && top.estilo[0] === "esportivo_treino";
  const botSport = bot.estilo.length === 1 && bot.estilo[0] === "esportivo_treino";
  if (topSport !== botSport) return false;

  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa") {
    if (top.cor_principal === bot.cor_principal) return false;
    if (shoe.familia_cor !== "neutra_clara") return false;
  }
  return true;
}

function calcVersatility(item, list = P) {
  const tops = list.filter(x => x.categoria === "parte_de_cima");
  const bots = list.filter(x => x.categoria === "parte_de_baixo");
  const shoes = list.filter(x => x.categoria === "calcado");
  let count = 0;

  if (item.categoria === "parte_de_cima") {
    for (const b of bots) if (shoes.some(s => isCompatiblePair(item, b, s))) count++;
  } else if (item.categoria === "parte_de_baixo") {
    for (const t of tops) if (shoes.some(s => isCompatiblePair(t, item, s))) count++;
  } else if (item.categoria === "calcado") {
    for (const t of tops) for (const b of bots) if (isCompatiblePair(t, b, item)) count++;
  } else {
    count = tops.length * bots.length;
  }
  return count;
}

function renderPecas() {
  const grid = $("pecas");
  if (!grid) return;
  const filtered = currentFilter === "todas" ? P : P.filter(p => p.categoria === currentFilter);
  if (!filtered.length) {
    grid.innerHTML = `<p class="mut" style="grid-column:1/-1">Nenhuma peça nesta categoria.</p>`;
    return;
  }
  grid.innerHTML = filtered.map(p => {
    const vCount = calcVersatility(p, P);
    return `
      <div class="card item">
        <button class="x" onclick="delPeca('${p.id}')">×</button>
        <img src="${p.imagem_url}" onclick="editPeca('${p.id}')">
        <div class="f">
          <b>${p.nome}</b>
          <span class="mut">${lab(p.modelagem)} · ${lab(p.familia_cor)}</span>
          <span class="vtag">🔗 ${vCount} combinações</span>
        </div>
      </div>`;
  }).join("");
}

window.delPeca = async id => {
  P = P.filter(x => x.id !== id);
  dbDel("pecas", id);
  await deleteFromCloud("pecas", id);
  renderPecas();
  updateLockSelect();
};

window.editPeca = id => {
  const it = P.find(x => x.id === id);
  if (it) openModal(it, false);
};

// --- SELETOR DE PEÇA OBRIGATÓRIA ---
function updateLockSelect() {
  const sel = $("lockItem");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = `<option value="">🔒 Peça obrigatória: Todas</option>` +
    P.map(p => `<option value="${p.id}">🔒 ${p.nome} (${lab(p.categoria)})</option>`).join("");
  if (P.some(p => p.id === prev)) sel.value = prev;
}

// --- MOTOR DE LOOKS AGRUPADOS + TOP 5 ---
function scoreGroup(top, bot, shoes, periodo, clima, estilo) {
  let score = 50;

  if (estilo !== "qualquer") {
    if (top.estilo.includes(estilo)) score += 15;
    if (bot.estilo.includes(estilo)) score += 15;
  }

  // Período: Dia vs Noite (sem bloquear nada)
  if (periodo === "dia") {
    if (top.familia_cor === "neutra_clara" || top.acabamento === "estonado" || top.familia_cor === "terrosa") score += 14;
    if (bot.familia_cor === "neutra_clara" || bot.subtipo === "calca_jeans") score += 8;
    if (shoes.some(s => s.familia_cor === "neutra_clara")) score += 8;
  } else if (periodo === "noite") {
    if (bot.familia_cor === "neutra_escura") score += 15;
    if (top.familia_cor === "neutra_escura" || top.familia_cor === "neutra_clara") score += 10;
    if (shoes.some(s => s.subtipo === "tenis_skate" || s.familia_cor === "neutra_escura")) score += 8;
  }

  // Clima: Praia / Calor / Frio (sem bloquear calça no calor nem bermuda no frio)
  if (clima === "praia") {
    if (bot.subtipo === "bermuda_agua") score += 28;
    else if (bot.subtipo === "bermuda") score += 18;
    if (shoes.some(s => s.subtipo === "chinelo_sandalia")) score += 15;
    if (top.subtipo === "camiseta") score += 10;
  } else if (clima === "calor") {
    if (bot.subtipo === "bermuda") score += 20;
    if (bot.subtipo === "bermuda_agua") score += 10;
    if (top.subtipo === "camiseta") score += 10;
    if (top.subtipo === "moletom") score -= 12;
  } else if (clima === "frio") {
    if (bot.categoria === "parte_de_baixo" && !bot.subtipo.startsWith("bermuda")) score += 20;
    if (top.subtipo === "moletom" || top.subtipo === "camisa") score += 14;
    if (shoes.some(s => s.subtipo !== "chinelo_sandalia")) score += 10;
  }

  // Penalidade leve se usado recentemente
  const key = `${top.id}_${bot.id}`;
  if (USED_MAP[key]) score -= 18;

  return score;
}

function generateGroupedLooks() {
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  const thirds = P.filter(x => x.categoria === "terceira_peca");
  const accs = P.filter(x => x.categoria === "acessorio");

  if (!tops.length || !bots.length || !shoes.length) {
    $("msg").textContent = "Cadastre pelo menos 1 parte de cima, 1 parte de baixo e 1 calçado na aba Peças.";
    $("out").innerHTML = "";
    return;
  }

  const periodo = $("per").value;
  const clima = $("cl").value;
  const estilo = $("oc").value;
  const lockId = $("lockItem").value;

  const groups = [];
  for (const t of tops) {
    for (const b of bots) {
      const compatShoes = shoes.filter(s => isCompatiblePair(t, b, s));
      if (!compatShoes.length) continue;

      // Ordena tênis compatíveis conforme clima/período
      compatShoes.sort((a, z) => {
        let sa = 0, sz = 0;
        if (clima === "praia") {
          if (a.subtipo === "chinelo_sandalia") sa += 20;
          if (z.subtipo === "chinelo_sandalia") sz += 20;
        } else if (clima === "frio") {
          if (a.subtipo === "chinelo_sandalia") sa -= 20;
          if (z.subtipo === "chinelo_sandalia") sz -= 20;
        }
        if (periodo === "dia") {
          if (a.familia_cor === "neutra_clara") sa += 10;
          if (z.familia_cor === "neutra_clara") sz += 10;
        }
        return sz - sa;
      });

      // Filtro de peça obrigatória
      if (lockId) {
        const matchBase = (t.id === lockId || b.id === lockId);
        const matchShoe = compatShoes.some(s => s.id === lockId);
        const matchThird = thirds.some(th => th.id === lockId);
        const matchAcc = accs.some(ac => ac.id === lockId);
        if (!matchBase && !matchShoe && !matchThird && !matchAcc) continue;
      }

      const selShoe = compatShoes.find(s => s.id === lockId) || compatShoes[0];
      const selThird = thirds.find(th => th.id === lockId) || (clima === "frio" && thirds.length ? thirds[0] : null);
      const selAcc = accs.find(ac => ac.id === lockId) || null;

      groups.push({
        baseKey: `${t.id}_${b.id}`,
        top: t,
        bot: b,
        shoes: compatShoes,
        thirds: thirds,
        accs: accs,
        selShoeId: selShoe.id,
        selThirdId: selThird ? selThird.id : "",
        selAccId: selAcc ? selAcc.id : "",
        score: scoreGroup(t, b, compatShoes, periodo, clima, estilo)
      });
    }
  }

  if (!groups.length) {
    $("msg").textContent = "Nenhuma combinação encontrada para essa trava/filtro. Tente trocar a peça obrigatória.";
    $("out").innerHTML = "";
    return;
  }

  groups.sort((a, b) => b.score - a.score);
  currentGroups = groups;
  shownCount = 6;
  renderGroupedLooks();
}

function renderGroupedLooks() {
  const slice = currentGroups.slice(0, shownCount);
  $("msg").textContent = `${currentGroups.length} base(s) de look encontrada(s) · Top 5 mais indicadas no topo:`;

  $("out").innerHTML = slice.map((g, idx) => {
    const selShoe = g.shoes.find(s => s.id === g.selShoeId) || g.shoes[0];
    const selThird = g.thirds.find(th => th.id === g.selThirdId) || null;
    const selAcc = g.accs.find(ac => ac.id === g.selAccId) || null;
    const comboKey = `${g.top.id}_${g.bot.id}_${selShoe.id}_${selThird ? selThird.id : "0"}_${selAcc ? selAcc.id : "0"}`;
    const savedFav = FAV.find(f => f.combo_key === comboKey);
    const usedDate = USED_MAP[g.baseKey];

    return `
      <div class="box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
          <h3 style="margin:0">${idx < 5 ? `<span class="topbadge">⭐ Top #${idx + 1}</span>` : `Look #${idx + 1}`}</h3>
          <div>
            ${savedFav && savedFav.tryon_url ? `<span class="okbadge">✅ Já provado</span>` : ""}
            ${usedDate ? `<span class="badge">Usado em ${usedDate}</span>` : ""}
          </div>
        </div>

        <div class="look">
          <div><img src="${g.top.imagem_url}"><span>${g.top.nome}</span></div>
          <div><img src="${g.bot.imagem_url}"><span>${g.bot.nome}</span></div>
          <div><img src="${selShoe.imagem_url}"><span>${selShoe.nome}</span></div>
        </div>

        <div class="mut" style="margin-top:6px">👟 Calçados que combinam (${g.shoes.length}):</div>
        <div class="mini-row">
          ${g.shoes.map(s => `<img src="${s.imagem_url}" title="${s.nome}" class="mini-opt ${s.id === selShoe.id ? 'on' : ''}" onclick="selectOpt(${idx}, 'shoe', '${s.id}')">`).join("")}
        </div>

        ${g.thirds.length ? `
          <div class="mut" style="margin-top:6px">🧥 3ª Peça opcional:</div>
          <div class="mini-row">
            <button type="button" class="chip ${!selThird ? 'on' : ''}" onclick="selectOpt(${idx}, 'third', '')">Sem 3ª peça</button>
            ${g.thirds.map(th => `<img src="${th.imagem_url}" title="${th.nome}" class="mini-opt ${selThird && selThird.id === th.id ? 'on' : ''}" onclick="selectOpt(${idx}, 'third', '${th.id}')">`).join("")}
          </div>` : ""}

        ${g.accs.length ? `
          <div class="mut" style="margin-top:6px">⌚ Acessórios (${g.accs.length}):</div>
          <div class="mini-row">
            <button type="button" class="chip ${!selAcc ? 'on' : ''}" onclick="selectOpt(${idx}, 'acc', '')">Nenhum</button>
            ${g.accs.map(ac => `<img src="${ac.imagem_url}" title="${ac.nome}" class="mini-opt ${selAcc && selAcc.id === ac.id ? 'on' : ''}" onclick="selectOpt(${idx}, 'acc', '${ac.id}')">`).join("")}
          </div>` : ""}

        ${savedFav && savedFav.tryon_url ? `<img src="${savedFav.tryon_url}" class="tryon-img">` : ""}

        <div class="row" style="margin-top:10px;margin-bottom:0">
          <button type="button" class="p" onclick="vestirNoGemini(${idx})">✨ Vestir no Gemini</button>
          <button type="button" onclick="triggerAttach(${idx})">📸 Anexar foto</button>
          <button type="button" onclick="markUsed(${idx})">📅 Usei hoje</button>
          <button type="button" onclick="favGroup(${idx})">⭐ Salvar</button>
        </div>
        <div id="st_${idx}" class="mut"></div>
      </div>`;
  }).join("") + (shownCount < currentGroups.length ? `<button type="button" style="width:100%;margin-bottom:14px" onclick="showMoreLooks()">➕ Mostrar mais (${currentGroups.length - shownCount} restantes)</button>` : "");
}

window.selectOpt = (idx, type, id) => {
  const g = currentGroups[idx];
  if (!g) return;
  if (type === "shoe") g.selShoeId = id;
  if (type === "third") g.selThirdId = id;
  if (type === "acc") g.selAccId = id;
  renderGroupedLooks();
};

window.showMoreLooks = () => {
  shownCount += 6;
  renderGroupedLooks();
};

window.markUsed = async idx => {
  const g = currentGroups[idx];
  if (!g) return;
  const today = new Date().toLocaleDateString("pt-BR");
  USED_MAP[g.baseKey] = today;
  dbPut("meta", { id: "used_map", map: USED_MAP });
  await syncToCloud("meta", "used_map", { map: USED_MAP });
  renderGroupedLooks();
};

// --- PROVADOR VIA GEMINI + ANEXAR RESULTADO ---
function dataURLtoFile(dataUrl, filename) {
  const arr = dataUrl.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], filename, { type: mime });
}

window.vestirNoGemini = async idx => {
  const g = currentGroups[idx];
  const st = $("st_" + idx);
  if (!BASE_IMG) {
    st.textContent = "⚠️ Cadastre sua Foto base de corpo inteiro na aba Perfil primeiro.";
    return;
  }
  const selShoe = g.shoes.find(s => s.id === g.selShoeId) || g.shoes[0];
  const selThird = g.thirds.find(th => th.id === g.selThirdId) || null;
  const selAcc = g.accs.find(ac => ac.id === g.selAccId) || null;

  let extras = "";
  const files = [
    dataURLtoFile(BASE_IMG, "1-pessoa-base.jpg"),
    dataURLtoFile(g.top.imagem_url, "2-cima.jpg"),
    dataURLtoFile(g.bot.imagem_url, "3-baixo.jpg"),
    dataURLtoFile(selShoe.imagem_url, "4-calcado.jpg")
  ];
  let imgIdx = 5;
  if (selThird) {
    files.push(dataURLtoFile(selThird.imagem_url, `${imgIdx}-terceira-peca.jpg`));
    extras += `
- Terceira peça (imagem ${imgIdx}): ${selThird.nome}.`;
    imgIdx++;
  }
  if (selAcc) {
    files.push(dataURLtoFile(selAcc.imagem_url, `${imgIdx}-acessorio.jpg`));
    extras += `
- Acessório (imagem ${imgIdx}): ${selAcc.nome}.`;
  }

  const prompt = `Vista a pessoa da imagem 1 usando exatamente as peças das imagens seguintes, mantendo perfeitamente o rosto, o corpo, a pose e o fundo originais da pessoa:
- Parte de cima (imagem 2): ${g.top.nome} (${g.top.modelagem}).
- Parte de baixo (imagem 3): ${g.bot.nome} (${g.bot.modelagem}).
- Calçado (imagem 4): ${selShoe.nome}.${extras}
Respeite o caimento realista do tecido, estampas e iluminação natural.`;

  try { await navigator.clipboard.writeText(prompt); } catch (e) {}

  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title: "Provador Virtual", text: prompt });
      st.textContent = "✅ Prompt copiado! Cole no Gemini, gere a imagem e depois toque em 📸 Anexar foto.";
      return;
    } catch (e) {}
  }

  st.innerHTML = `📋 Prompt copiado! Baixe as imagens abaixo, cole no Gemini e anexe o resultado depois:<br>
    <div class="row" style="margin-top:6px">
      ${files.map(f => `<a href="${URL.createObjectURL(f)}" download="${f.name}"><button type="button">⬇ ${f.name}</button></a>`).join("")}
    </div>`;
};

let pendingAttachIdx = null;
window.triggerAttach = idx => {
  pendingAttachIdx = idx;
  $("inAttach").click();
};

window.favGroup = async (idx, tryonUrl = null) => {
  const g = currentGroups[idx];
  const selShoe = g.shoes.find(s => s.id === g.selShoeId) || g.shoes[0];
  const selThird = g.thirds.find(th => th.id === g.selThirdId) || null;
  const selAcc = g.accs.find(ac => ac.id === g.selAccId) || null;
  const comboKey = `${g.top.id}_${g.bot.id}_${selShoe.id}_${selThird ? selThird.id : "0"}_${selAcc ? selAcc.id : "0"}`;

  let existing = FAV.find(f => f.combo_key === comboKey);
  if (existing) {
    if (tryonUrl) existing.tryon_url = tryonUrl;
  } else {
    existing = {
      id: Date.now() + "",
      combo_key: comboKey,
      top: g.top,
      bot: g.bot,
      shoe: selShoe,
      third: selThird,
      acc: selAcc,
      tryon_url: tryonUrl
    };
    FAV.unshift(existing);
  }
  dbPut("favs", existing);
  await syncToCloud("favs", existing.id, existing);
  renderGroupedLooks();
  renderFavs();
};

function renderFavs() {
  const box = $("favs");
  if (!box) return;
  box.innerHTML = FAV.length ? FAV.map(f => `
    <div class="card" style="margin-bottom:10px">
      <button class="x" onclick="delFav('${f.id}')">×</button>
      <div class="look">
        <div><img src="${f.top.imagem_url}"><span>${f.top.nome}</span></div>
        <div><img src="${f.bot.imagem_url}"><span>${f.bot.nome}</span></div>
        <div><img src="${f.shoe.imagem_url}"><span>${f.shoe.nome}</span></div>
      </div>
      ${f.tryon_url ? `<img src="${f.tryon_url}" class="tryon-img">` : ""}
    </div>`).join("") : `<p class="mut">Nenhum look salvo ainda.</p>`;
}

window.delFav = async id => {
  FAV = FAV.filter(x => x.id !== id);
  dbDel("favs", id);
  await deleteFromCloud("favs", id);
  renderFavs();
};

// --- PLANEJADOR DE MALA DE VIAGEM (MÚLTIPLA ESCOLHA) ---
function gerarMala() {
  const dias = Math.max(1, parseInt($("malaDias").value || "3", 10));
  const destinos = Array.from(document.querySelectorAll("#malaDestinos .chip.on")).map(b => b.dataset.v);
  if (!destinos.length) destinos.push("misto");

  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  const thirds = P.filter(x => x.categoria === "terceira_peca");
  const accs = P.filter(x => x.categoria === "acessorio");

  if (!tops.length || !bots.length || !shoes.length) {
    $("malaOut").innerHTML = `<p class="mut">Cadastre peças na aba Peças primeiro para montar a mala.</p>`;
    return;
  }

  const isPraia = destinos.includes("praia");
  const isCidade = destinos.includes("cidade");
  const isFrio = destinos.includes("frio");
  const isMisto = destinos.includes("misto");

  const nTops = Math.min(tops.length, dias);
  const nBots = Math.min(bots.length, Math.max(2, Math.ceil(dias / 2)));

  // Pontua partes de cima
  const scoredTops = [...tops].sort((a, b) => {
    let sa = calcVersatility(a), sb = calcVersatility(b);
    if (isPraia || isCidade) {
      if (a.subtipo === "camiseta") sa += 15;
      if (b.subtipo === "camiseta") sb += 15;
      if (a.subtipo === "moletom") sa -= 15;
      if (b.subtipo === "moletom") sb -= 15;
    }
    if (isFrio || isMisto) {
      if (a.subtipo === "moletom" || a.subtipo === "camisa") sa += 12;
      if (b.subtipo === "moletom" || b.subtipo === "camisa") sb += 12;
    }
    return sb - sa;
  }).slice(0, nTops);

  // Pontua partes de baixo
  const scoredBots = [...bots].sort((a, b) => {
    let sa = calcVersatility(a), sb = calcVersatility(b);
    if (isPraia) {
      if (a.subtipo === "bermuda_agua") sa += 30;
      if (b.subtipo === "bermuda_agua") sb += 30;
      if (a.subtipo === "bermuda") sa += 18;
      if (b.subtipo === "bermuda") sb += 18;
    }
    if (isCidade) {
      if (a.subtipo === "bermuda") sa += 20;
      if (b.subtipo === "bermuda") sb += 20;
    }
    if (isFrio || isMisto) {
      if (!a.subtipo.startsWith("bermuda")) sa += 16;
      if (!b.subtipo.startsWith("bermuda")) sb += 16;
    }
    return sb - sa;
  });

  const selBots = scoredBots.slice(0, nBots);
  // Garante pelo menos 1 calça se marcou Praia + Misto/Frio
  if ((isMisto || isFrio) && !selBots.some(b => !b.subtipo.startsWith("bermuda"))) {
    const calca = scoredBots.find(b => !b.subtipo.startsWith("bermuda"));
    if (calca && selBots.length) selBots[selBots.length - 1] = calca;
  }

  // Pontua calçados
  const selShoes = [];
  if (isPraia) {
    const chinelo = shoes.find(s => s.subtipo === "chinelo_sandalia");
    if (chinelo) selShoes.push(chinelo);
  }
  const tenis = shoes.filter(s => s.subtipo !== "chinelo_sandalia")
    .sort((a, b) => calcVersatility(b) - calcVersatility(a))[0];
  if (tenis) selShoes.push(tenis);
  if (!selShoes.length && shoes.length) selShoes.push(shoes[0]);

  const selThirds = (isFrio || isMisto) && thirds.length ? [thirds[0]] : [];
  const selAccs = accs.slice(0, 2);

  const lista = [...scoredTops, ...selBots, ...selShoes, ...selThirds, ...selAccs];

  $("malaOut").innerHTML = `
    <div class="box">
      <h3 style="margin-top:0">Checklist da Mala (${lista.length} itens para ${dias} dias)</h3>
      <p class="mut">Destinos: ${destinos.map(d => d.toUpperCase()).join(" + ")}</p>
      <div class="grid">
        ${lista.map(it => `<div class="card item"><img src="${it.imagem_url}"><div class="f"><b>${it.nome}</b><span class="mut">${lab(it.categoria)}</span></div></div>`).join("")}
      </div>
    </div>`;
}

// --- SIMULADOR DE COMPRA ---
function renderBuyResult(cand) {
  const newList = [cand, ...P];
  const novasCombos = calcVersatility(cand, newList);
  const compatTops = P.filter(x => x.categoria === "parte_de_cima" && P.some(s => s.categoria === "calcado" && isCompatiblePair(x, cand, s)));
  const compatBots = P.filter(x => x.categoria === "parte_de_baixo" && P.some(s => s.categoria === "calcado" && isCompatiblePair(cand, x, s)));

  let paresTxt = "";
  if (cand.categoria === "parte_de_cima") paresTxt = compatBots.map(b => b.nome).join(", ");
  else if (cand.categoria === "parte_de_baixo") paresTxt = compatTops.map(t => t.nome).join(", ");
  else paresTxt = `${novasCombos} combinações do seu armário`;

  $("buyResult").innerHTML = `
    <div class="box">
      <h3 style="margin-top:0">${cand.nome}</h3>
      <p><b>🔗 Desbloqueia ${novasCombos} combinações novas</b> no seu guarda-roupa.</p>
      <p class="mut">${paresTxt ? "Combina com: " + paresTxt : "⚠️ Poucas peças compatíveis no seu armário atual."}</p>
      <div class="row" style="margin-top:10px;margin-bottom:0">
        <button type="button" class="p" id="btnBuyMove">✅ Comprei! Mover para Peças</button>
      </div>
    </div>`;

  $("btnBuyMove").onclick = async () => {
    P.unshift(cand);
    dbPut("pecas", cand);
    await syncToCloud("pecas", cand.id, cand);
    renderPecas();
    updateLockSelect();
    $("buyResult").innerHTML = `<p class="mut">✅ Peça adicionada ao seu guarda-roupa!</p>`;
  };
}

// --- INICIALIZAÇÃO GERAL DOS EVENTOS ---
async function initApp() {
  dbh = await openDB();
  P = await dbAll("pecas");
  FAV = await dbAll("favs");
  const meta = await dbAll("meta");
  const b = meta.find(x => x.id === "base_img");
  if (b) BASE_IMG = b.data;
  const u = meta.find(x => x.id === "used_map");
  if (u && u.map) USED_MAP = u.map;

  renderPecas();
  renderBaseImg();
  updateLockSelect();
  renderFavs();
  loadSettings();

  // Filtros de peças
  document.querySelectorAll("#catFilter .chip").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll("#catFilter .chip").forEach(x => x.classList.remove("on"));
      btn.classList.add("on");
      currentFilter = btn.dataset.f;
      renderPecas();
    };
  });

  // Upload de peças
  $("btnCam").onclick = () => $("inCam").click();
  $("btnGal").onclick = () => $("inGal").click();
  $("btnManual").onclick = () => {
    const c = document.createElement("canvas");
    c.width = 200; c.height = 200;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#dedcd5"; ctx.fillRect(0, 0, 200, 200);
    ctx.fillStyle = "#555"; ctx.font = "16px sans-serif"; ctx.fillText("Sem foto", 65, 105);
    openModal({
      id: Date.now() + "",
      imagem_url: c.toDataURL("image/jpeg", 0.7),
      _source: "Cadastro manual",
      categoria: "parte_de_cima",
      subtipo: "camiseta",
      modelagem: "regular",
      cor_principal: "preto",
      familia_cor: "neutra_escura",
      acabamento: "liso",
      estilo: ["casual"]
    }, true);
  };

  const handlePieceFiles = async e => {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      $("st").textContent = "⏳ Analisando peça...";
      const dataUrl = await resizeImage(f, 650);
      const tags = await analisarImagemComIA(dataUrl);
      $("st").textContent = "";
      openModal({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 5), imagem_url: dataUrl, ...tags }, true);
    }
    e.target.value = "";
  };
  $("inCam").onchange = handlePieceFiles;
  $("inGal").onchange = handlePieceFiles;

  // Botões Looks
  $("gen").onclick = generateGroupedLooks;
  $("inAttach").onchange = async e => {
    const f = e.target.files[0];
    if (!f || pendingAttachIdx === null) return;
    const url = await resizeImage(f, 750);
    await window.favGroup(pendingAttachIdx, url);
    pendingAttachIdx = null;
    e.target.value = "";
  };

  // Mala de Viagem (chips múltipla escolha)
  document.querySelectorAll("#malaDestinos .chip").forEach(btn => {
    btn.onclick = () => btn.classList.toggle("on");
  });
  $("btnMala").onclick = gerarMala;

  // Simulador de compra
  $("btnBuy").onclick = () => $("inBuy").click();
  $("inBuy").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    $("buySt").textContent = "⏳ Analisando print da loja...";
    const dataUrl = await resizeImage(f, 650);
    const tags = await analisarImagemComIA(dataUrl);
    $("buySt").textContent = "";
    openModal({ id: Date.now() + "", imagem_url: dataUrl, ...tags }, true, cand => {
      currentBuyItem = cand;
      renderBuyResult(cand);
    });
    e.target.value = "";
  };

  // Perfil & IA
  $("saveKey").onclick = () => {
    const v = $("apiKey").value.trim();
    if (!v) return;
    localStorage.setItem("gemini_api_key", v);
    loadSettings();
  };
  $("testKey").onclick = async () => {
    const k = $("apiKey").value.trim() || localStorage.getItem("gemini_api_key");
    if (!k) { $("keyStatus").textContent = "⚠️ Cole uma chave primeiro."; return; }
    $("keyStatus").textContent = "⏳ Testando chave...";
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${k}`);
      if (!r.ok) throw new Error("HTTP " + r.status);
      localStorage.setItem("gemini_api_key", k);
      $("keyStatus").textContent = "✅ Chave Gemini válida e ativa!";
    } catch (e) {
      $("keyStatus").textContent = "❌ Falha ao validar chave: " + e.message;
    }
  };
  $("delKey").onclick = () => {
    localStorage.removeItem("gemini_api_key");
    loadSettings();
  };

  $("baseCam").onclick = () => $("inBaseCam").click();
  $("baseGal").onclick = () => $("inBaseGal").click();
  const handleBase = async e => {
    const f = e.target.files[0];
    if (!f) return;
    BASE_IMG = await resizeImage(f, 750);
    dbPut("meta", { id: "base_img", data: BASE_IMG });
    await syncToCloud("meta", "base_img", { data: BASE_IMG });
    renderBaseImg();
    e.target.value = "";
  };
  $("inBaseCam").onchange = handleBase;
  $("inBaseGal").onchange = handleBase;
  $("baseDel").onclick = async () => {
    BASE_IMG = null;
    dbDel("meta", "base_img");
    await deleteFromCloud("meta", "base_img");
    renderBaseImg();
  };

  // Botões Login Google
  $("btnLogin").onclick = async () => {
    if (!fbAuth || !window._fb) {
      $("authStatus").textContent = "⚠️ Firebase ainda não carregou. Recarregue a página.";
      return;
    }
    try {
      const provider = new window._fb.authMod.GoogleAuthProvider();
      await window._fb.authMod.signInWithPopup(fbAuth, provider);
    } catch (e) {
      $("authStatus").textContent = "❌ Erro no login: " + e.message;
    }
  };
  $("btnLogout").onclick = async () => {
    if (fbAuth && window._fb) await window._fb.authMod.signOut(fbAuth);
  };
  $("btnSyncUp").onclick = async () => {
    if (!currentUser) return;
    $("authStatus").textContent = "⏳ Enviando peças para a nuvem...";
    for (const item of P) await syncToCloud("pecas", item.id, item);
    if (BASE_IMG) await syncToCloud("meta", "base_img", { data: BASE_IMG });
    $("authStatus").textContent = "✅ Tudo sincronizado com a nuvem!";
  };

  // Inicia Firebase e Service Worker por último
  initFirebase();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

function loadSettings() {
  const k = localStorage.getItem("gemini_api_key") || "";
  if ($("apiKey")) $("apiKey").value = k;
  if ($("keyStatus")) {
    $("keyStatus").textContent = k ? "✅ API Key salva neste aparelho." : "⚠️ Cole sua chave AIza... acima e clique em Salvar.";
  }
}

function renderBaseImg() {
  if (!$("basePrev")) return;
  if (BASE_IMG) {
    $("basePrev").src = BASE_IMG;
    $("basePrev").classList.remove("hidden");
    $("baseDel").classList.remove("hidden");
  } else {
    $("basePrev").classList.add("hidden");
    $("baseDel").classList.add("hidden");
  }
}
