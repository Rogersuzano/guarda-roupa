import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, deleteDoc, getDocs } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDAg-djDQH00STZxPI2oXJ9I-AmFyA8tuQ",
  authDomain: "guarda-roupa-e6716.firebaseapp.com",
  projectId: "guarda-roupa-e6716",
  storageBucket: "guarda-roupa-e6716.firebasestorage.app",
  messagingSenderId: "319746855853",
  appId: "1:319746855853:web:6de1cd4f278fdcd9a28724"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

const CAT = {
  parte_de_cima: ["camiseta", "camisa", "moletom"],
  parte_de_baixo: ["calca_jeans", "calca_cargo", "calca_jogger", "calca_chino", "calca_esportiva", "bermuda"],
  calcado: ["tenis_skate", "tenis_casual", "tenis_esportivo"],
  terceira_peca: ["jaqueta", "moletom_aberto", "overshirt"],
  acessorio: ["bone", "corrente", "relogio", "oculos", "bag"]
};
const MOD = ["slim", "regular", "oversized", "reta", "larga_baggy"];
const FAMS = ["neutra_clara", "neutra_escura", "terrosa", "ponto_de_cor"];
const ACAB = ["liso", "estampado", "estonado", "texturizado"];
const EST = ["streetwear", "casual", "esportivo_treino", "alinhado"];
const LAB = {
  parte_de_cima: "Parte de cima", parte_de_baixo: "Parte de baixo", calcado: "Calçado",
  terceira_peca: "3ª Peça", acessorio: "Acessório",
  camiseta: "Camiseta", camisa: "Camisa", moletom: "Moletom",
  jaqueta: "Jaqueta", moletom_aberto: "Moletom aberto", overshirt: "Overshirt",
  calca_jeans: "Calça jeans", calca_cargo: "Calça cargo", calca_jogger: "Calça jogger",
  calca_chino: "Calça chino", calca_esportiva: "Calça esportiva", bermuda: "Bermuda",
  tenis_skate: "Tênis skate", tenis_casual: "Tênis casual", tenis_esportivo: "Tênis esportivo",
  bone: "Boné", corrente: "Corrente", relogio: "Relógio", oculos: "Óculos", bag: "Shoulder Bag",
  neutra_clara: "Neutra clara", neutra_escura: "Neutra escura", terrosa: "Terrosa", ponto_de_cor: "Ponto de cor",
  larga_baggy: "Larga/Baggy", esportivo_treino: "Esportivo/Treino"
};
const CLARAS = ["branco", "off_white", "areia", "bege", "caramelo", "cinza_claro"];
const ESCURAS = ["preto", "cinza_estonado", "cinza_chumbo", "azul_marinho", "marrom"];

const $ = id => document.getElementById(id);
const lab = k => LAB[k] || (k || "").replace(/_/g, " ");

let P = [], FAV = [], BASE_IMG = null, USER = null, dbh = null;
let catFilter = "todas", visibleGroups = 5, currentGroups = [];

/* ---------- INDEXED DB ---------- */
function openDB() {
  return new Promise(res => {
    const req = indexedDB.open("guarda-roupa-v12", 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("pecas")) d.createObjectStore("pecas", { keyPath: "id" });
      if (!d.objectStoreNames.contains("favs")) d.createObjectStore("favs", { keyPath: "id" });
      if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "id" });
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

/* ---------- NUVEM FIREBASE ---------- */
async function cloudPut(colName, obj) {
  dbPut(colName, obj);
  if (!USER) return;
  try {
    await setDoc(doc(db, "users", USER.uid, colName, obj.id), obj);
  } catch (e) { console.warn("Sync error:", e); }
}
async function cloudDel(colName, id) {
  dbDel(colName, id);
  if (!USER) return;
  try {
    await deleteDoc(doc(db, "users", USER.uid, colName, id));
  } catch (e) { console.warn("Del error:", e); }
}
async function syncFromCloud() {
  if (!USER) return;
  $("syncBadge").textContent = "⏳ Sincronizando...";
  try {
    const pSnap = await getDocs(collection(db, "users", USER.uid, "pecas"));
    const cloudP = pSnap.docs.map(d => d.data());
    if (cloudP.length) {
      P = cloudP;
      P.forEach(x => dbPut("pecas", x));
    } else if (P.length) {
      for (const x of P) await setDoc(doc(db, "users", USER.uid, "pecas", x.id), x);
    }

    const fSnap = await getDocs(collection(db, "users", USER.uid, "favs"));
    const cloudF = fSnap.docs.map(d => d.data());
    if (cloudF.length) {
      FAV = cloudF;
      FAV.forEach(x => dbPut("favs", x));
    }

    const mSnap = await getDocs(collection(db, "users", USER.uid, "meta"));
    const bDoc = mSnap.docs.map(d => d.data()).find(x => x.id === "base_img");
    if (bDoc && bDoc.data) {
      BASE_IMG = bDoc.data;
      dbPut("meta", bDoc);
    } else if (BASE_IMG) {
      await setDoc(doc(db, "users", USER.uid, "meta", "base_img"), { id: "base_img", data: BASE_IMG });
    }

    renderPecas();
    renderFavs();
    renderBaseImg();
    updateLockSelect();
    $("syncBadge").textContent = "☁️ Nuvem";
  } catch (e) {
    $("syncBadge").textContent = "⚠️ Erro Nuvem";
  }
}

/* ---------- REDIMENSIONAR IMAGEM ---------- */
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
        resolve(c.toDataURL("image/jpeg", 0.78));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- NAVEGAÇÃO ---------- */
function showTab(n) {
  [1, 2, 3, 4, 5].forEach(i => {
    $("s" + i).classList.toggle("hidden", i !== n);
    $("t" + i).classList.toggle("on", i === n);
  });
  if (n === 2) { updateLockSelect(); renderFavs(); }
}
[1, 2, 3, 4, 5].forEach(i => $("t" + i).onclick = () => showTab(i));

/* ---------- PERFIL & API KEY ---------- */
function loadSettings() {
  const k = localStorage.getItem("gemini_api_key") || "";
  $("apiKey").value = k;
  $("keyStatus").textContent = k ? "✅ API Key salva neste aparelho." : "⚠️ Sem API Key: cole sua chave AIza... acima.";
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
  loadSettings();
};
$("testKey").onclick = async () => {
  const key = $("apiKey").value.trim();
  if (!key) { $("keyStatus").textContent = "⚠️ Cole a chave primeiro."; return; }
  $("keyStatus").textContent = "⏳ Testando modelos disponíveis...";
  const candidates = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-hydrogen", "gemini-3.8-flash"];
  for (const m of candidates) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "ok" }] }] })
      });
      if (r.ok) {
        localStorage.setItem("gemini_api_key", key);
        localStorage.setItem("gemini_vision_model", m);
        $("keyStatus").textContent = `✅ Chave ativa! Modelo conectado: ${m}`;
        return;
      }
    } catch (e) {}
  }
  $("keyStatus").textContent = "❌ Nenhum modelo respondeu. Verifique a chave ou aguarde 1 min (erro 503).";
};

onAuthStateChanged(auth, user => {
  USER = user;
  if (user) {
    $("authInfo").textContent = `Conectado como ${user.displayName || user.email}`;
    $("btnLogin").classList.add("hidden");
    $("btnLogout").classList.remove("hidden");
    $("btnForceSync").classList.remove("hidden");
    syncFromCloud();
  } else {
    $("authInfo").textContent = "Não conectado (salvando apenas localmente neste aparelho).";
    $("btnLogin").classList.remove("hidden");
    $("btnLogout").classList.add("hidden");
    $("btnForceSync").classList.add("hidden");
    $("syncBadge").textContent = "💾 Local";
  }
});
$("btnLogin").onclick = () => signInWithPopup(auth, provider).catch(e => alert("Erro login: " + e.message));
$("btnLogout").onclick = () => signOut(auth);
$("btnForceSync").onclick = syncFromCloud;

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
  BASE_IMG = await resizeImage(f, 640);
  await cloudPut("meta", { id: "base_img", data: BASE_IMG });
  renderBaseImg();
  e.target.value = "";
};
$("inBaseCam").onchange = handleBase;
$("inBaseGal").onchange = handleBase;
$("baseDel").onclick = async () => {
  BASE_IMG = null;
  await cloudDel("meta", "base_img");
  renderBaseImg();
};

/* ---------- CLASSIFICAÇÃO IA (GEMINI VISION + RETRY 503) ---------- */
async function analisarImagemComIA(dataUrl) {
  const key = localStorage.getItem("gemini_api_key");
  const fallbackObj = {
    _source: "Manual / Fallback",
    categoria: "parte_de_cima", subtipo: "camiseta", modelagem: "regular",
    cor_principal: "preto", familia_cor: "neutra_escura", acabamento: "liso", estilo: ["casual"]
  };
  if (!key) return fallbackObj;

  const base64 = dataUrl.split(",")[1];
  const prompt = `Analise a peça de roupa, calçado, 3ª peça ou acessório principal desta foto e retorne APENAS um JSON válido:
{
  "categoria": "parte_de_cima" | "parte_de_baixo" | "calcado" | "terceira_peca" | "acessorio",
  "subtipo": "camiseta" | "camisa" | "moletom" | "jaqueta" | "moletom_aberto" | "overshirt" | "calca_jeans" | "calca_cargo" | "calca_jogger" | "calca_chino" | "calca_esportiva" | "bermuda" | "tenis_skate" | "tenis_casual" | "tenis_esportivo" | "bone" | "corrente" | "relogio" | "oculos" | "bag",
  "modelagem": "slim" | "regular" | "oversized" | "reta" | "larga_baggy",
  "cor_principal": "string_minuscula_com_underline",
  "familia_cor": "neutra_clara" | "neutra_escura" | "terrosa" | "ponto_de_cor",
  "acabamento": "liso" | "estampado" | "estonado" | "texturizado",
  "estilo": ["streetwear" | "casual" | "esportivo_treino" | "alinhado"]
}`;

  const saved = localStorage.getItem("gemini_vision_model");
  const models = [...new Set([saved, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-hydrogen", "gemini-3.8-flash"].filter(Boolean))];

  for (const m of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: base64 } }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
          })
        });
        if (res.status === 503) { await new Promise(r => setTimeout(r, 1200)); continue; }
        if (!res.ok) break;
        const json = await res.json();
        const parsed = JSON.parse(json.candidates[0].content.parts[0].text);
        parsed._source = `✨ IA (${m})`;
        localStorage.setItem("gemini_vision_model", m);
        return parsed;
      } catch (e) {}
    }
  }
  return fallbackObj;
}

/* ---------- MODAL CONFIRMAÇÃO / EDIÇÃO ---------- */
function openModal(item, isNew = true, onSaveCallback = null) {
  const state = JSON.parse(JSON.stringify(item));
  if (!Array.isArray(state.estilo) || !state.estilo.length) state.estilo = ["casual"];
  const render = () => {
    const subs = CAT[state.categoria] || [];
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
      $(id).querySelectorAll(".chip").forEach(b => b.onclick = () => {
        const v = b.dataset.v;
        if (multi) {
          state.estilo = state.estilo.includes(v) ? state.estilo.filter(x => x !== v) : [...state.estilo, v];
          if (!state.estilo.length) state.estilo = [v];
        } else state[key] = v;
        render();
      });
    };
    bind("c_cat", "categoria"); bind("c_sub", "subtipo"); bind("c_mod", "modelagem");
    bind("c_fam", "familia_cor"); bind("c_acab", "acabamento"); bind("c_est", "estilo", true);
    $("inpCor").oninput = e => state.cor_principal = e.target.value.trim().toLowerCase().replace(/\s+/g, "_");
    $("btnCancelItem").onclick = () => $("md").classList.remove("on");
    $("btnSaveItem").onclick = async () => {
      delete state._source;
      state.nome = `${lab(state.subtipo)} ${state.modelagem === "oversized" ? "Oversized " : ""}${(state.cor_principal || "").replace(/_/g, " ")}`.trim();
      $("md").classList.remove("on");
      if (onSaveCallback) { onSaveCallback(state); return; }
      const idx = P.findIndex(x => x.id === state.id);
      if (idx >= 0) P[idx] = state; else P.unshift(state);
      await cloudPut("pecas", state);
      renderPecas();
    };
  };
  render();
  $("md").classList.add("on");
}

/* ---------- CADASTRO & LISTAGEM DE PEÇAS ---------- */
$("btnCam").onclick = () => $("inCam").click();
$("btnGal").onclick = () => $("inGal").click();
const handleFiles = async e => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  for (const f of files) {
    $("st").textContent = "⏳ Analisando peça...";
    const dataUrl = await resizeImage(f, 540);
    const tags = await analisarImagemComIA(dataUrl);
    $("st").textContent = "";
    openModal({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 6), imagem_url: dataUrl, ...tags }, true);
  }
  e.target.value = "";
};
$("inCam").onchange = handleFiles;
$("inGal").onchange = handleFiles;

$("catFilters").querySelectorAll(".chip").forEach(btn => {
  btn.onclick = () => {
    $("catFilters").querySelectorAll(".chip").forEach(b => b.classList.remove("on"));
    btn.classList.add("on");
    catFilter = btn.dataset.f;
    renderPecas();
  };
});

function countVersatility(piece) {
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  let count = 0;
  if (piece.categoria === "parte_de_cima") {
    for (const b of bots) if (isPairValid(piece, b) && shoes.some(s => isShoeValid(piece, b, s))) count++;
  } else if (piece.categoria === "parte_de_baixo") {
    for (const t of tops) if (isPairValid(t, piece) && shoes.some(s => isShoeValid(t, piece, s))) count++;
  } else if (piece.categoria === "calcado") {
    for (const t of tops) for (const b of bots) if (isPairValid(t, b) && isShoeValid(t, b, piece)) count++;
  } else {
    for (const t of tops) for (const b of bots) if (isPairValid(t, b) && isExtraValid(t, b, piece)) count++;
  }
  return count;
}

function renderPecas() {
  const list = catFilter === "todas" ? P : P.filter(x => x.categoria === catFilter);
  $("pecas").innerHTML = list.length ? list.map(p => `
    <div class="card item">
      <button class="x" onclick="window.delPeca('${p.id}')">×</button>
      <img src="${p.imagem_url}" onclick="window.editPeca('${p.id}')">
      <div class="f">
        <b>${p.nome}</b>
        <span class="mut">${lab(p.modelagem)} · ${lab(p.familia_cor)}</span>
        <span class="v-tag">🔗 ${countVersatility(p)} combinações</span>
      </div>
    </div>
  `).join("") : `<p class="mut">Nenhuma peça nesta categoria.</p>`;
}
window.delPeca = async id => { P = P.filter(x => x.id !== id); await cloudDel("pecas", id); renderPecas(); };
window.editPeca = id => { const it = P.find(x => x.id === id); if (it) openModal(it, false); };

/* ---------- REGRAS DE COMPATIBILIDADE & PONTUAÇÃO ---------- */
function isPairValid(top, bot) {
  if (top.modelagem === "oversized" && (bot.modelagem === "slim" || bot.subtipo === "calca_esportiva")) return false;
  const topSport = top.estilo.length === 1 && top.estilo[0] === "esportivo_treino";
  const botSport = bot.estilo.length === 1 && bot.estilo[0] === "esportivo_treino";
  if (topSport !== botSport) return false;
  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa" && top.cor_principal === bot.cor_principal) return false;
  return true;
}

function isShoeValid(top, bot, shoe) {
  const shoeSport = shoe.subtipo === "tenis_esportivo";
  const lookSport = top.estilo.includes("esportivo_treino") && bot.estilo.includes("esportivo_treino");
  if (shoeSport && !lookSport && bot.subtipo !== "calca_jogger") return false;
  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa" && shoe.familia_cor !== "neutra_clara") return false;
  return true;
}

function isExtraValid(top, bot, extra) {
  if (extra.categoria === "terceira_peca") {
    if (top.subtipo === "moletom") return false;
    if (extra.familia_cor === "terrosa" && top.familia_cor === "terrosa") return false;
    return true;
  }
  if (extra.categoria === "acessorio") {
    const accSport = extra.estilo.length === 1 && extra.estilo[0] === "esportivo_treino";
    const lookSport = top.estilo.includes("esportivo_treino") && bot.estilo.includes("esportivo_treino");
    if (accSport && !lookSport) return false;
    return true;
  }
  return true;
}

function scoreGroup(g, oc, per, cl) {
  let score = 50;
  const { top, bot, shoes, extras } = g;

  // Estilo escolhido
  if (oc !== "qualquer") {
    if (top.estilo.includes(oc) && bot.estilo.includes(oc)) score += 30;
    else score -= 15;
  }

  // Período: Dia vs Noite (sem bloquear nada, apenas ranqueando)
  if (per === "dia") {
    if (CLARAS.includes(top.cor_principal) || top.familia_cor === "neutra_clara" || top.familia_cor === "ponto_de_cor") score += 18;
    if (shoes.some(s => CLARAS.includes(s.cor_principal) || s.familia_cor === "neutra_clara")) score += 10;
    if (ESCURAS.includes(top.cor_principal) && ESCURAS.includes(bot.cor_principal)) score -= 12;
  } else if (per === "noite") {
    if (ESCURAS.includes(bot.cor_principal) || bot.familia_cor === "neutra_escura") score += 18;
    if (shoes.some(s => s.subtipo === "tenis_skate")) score += 10;
    if (top.subtipo === "camiseta" && bot.subtipo === "bermuda") score -= 8;
  }

  // Clima: Calor vs Frio (calça permitida no calor e bermuda permitida no frio, só ajusta prioridade)
  if (cl === "calor") {
    if (bot.subtipo === "bermuda") score += 25;
    if (top.subtipo === "camiseta") score += 12;
    if (top.subtipo === "moletom") score -= 22;
    if (bot.subtipo === "calca_jogger") score -= 10;
  } else if (cl === "frio") {
    if (top.subtipo === "moletom") score += 25;
    if (bot.subtipo !== "bermuda") score += 18;
    if (extras.some(e => e.categoria === "terceira_peca")) score += 15;
    if (bot.subtipo === "bermuda") score -= 25;
  }

  // Penaliza levemente looks usados recentemente
  const key = `${top.id}_${bot.id}`;
  const fav = FAV.find(f => f.combo_key && f.combo_key.startsWith(key));
  if (fav && fav.last_used) score -= 20;

  return score;
}

function updateLockSelect() {
  const sel = $("lockPiece");
  const cur = sel.value;
  sel.innerHTML = `<option value="">🔓 Todas as peças (sem trava)</option>` +
    P.map(p => `<option value="${p.id}">🔒 Usar: ${p.nome}</option>`).join("");
  if (P.some(p => p.id === cur)) sel.value = cur;
}

/* ---------- GERADOR AGRUPADO POR BASE ---------- */
$("gen").onclick = () => {
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const allShoes = P.filter(x => x.categoria === "calcado");
  const allExtras = P.filter(x => x.categoria === "terceira_peca" || x.categoria === "acessorio");

  if (!tops.length || !bots.length || !allShoes.length) {
    $("msg").textContent = "Cadastre pelo menos 1 parte de cima, 1 parte de baixo e 1 calçado na aba Peças.";
    return;
  }

  const oc = $("oc").value, per = $("per").value, cl = $("cl").value, lockId = $("lockPiece").value;
  const groups = [];

  for (const t of tops) {
    for (const b of bots) {
      if (!isPairValid(t, b)) continue;
      let compatShoes = allShoes.filter(s => isShoeValid(t, b, s));
      if (!compatShoes.length) continue;

      let compatExtras = allExtras.filter(ex => isExtraValid(t, b, ex));

      if (lockId) {
        const match = t.id === lockId || b.id === lockId || compatShoes.some(s => s.id === lockId) || compatExtras.some(e => e.id === lockId);
        if (!match) continue;
        if (compatShoes.some(s => s.id === lockId)) {
          compatShoes = [compatShoes.find(s => s.id === lockId), ...compatShoes.filter(s => s.id !== lockId)];
        }
      }

      // Ordena tênis pela ocasião/período
      compatShoes.sort((a, bShoe) => {
        const sA = (per === "dia" && CLARAS.includes(a.cor_principal)) ? 1 : (per === "noite" && a.subtipo === "tenis_skate") ? 1 : 0;
        const sB = (per === "dia" && CLARAS.includes(bShoe.cor_principal)) ? 1 : (per === "noite" && bShoe.subtipo === "tenis_skate") ? 1 : 0;
        return sB - sA;
      });

      const defaultExtra = (cl === "frio" && compatExtras.find(e => e.categoria === "terceira_peca")) ||
                           (lockId && compatExtras.find(e => e.id === lockId)) || null;

      const g = {
        top: t, bot: b,
        shoes: compatShoes,
        selShoeIdx: 0,
        extras: compatExtras,
        selExtraId: defaultExtra ? defaultExtra.id : null
      };
      g.score = scoreGroup(g, oc, per, cl);
      groups.push(g);
    }
  }

  if (!groups.length) {
    $("msg").textContent = "Nenhuma base compatível encontrada com essa trava. Tente outra peça.";
    $("out").innerHTML = "";
    return;
  }

  // Adiciona leve fator aleatório apenas entre pontuações próximas fora do Top 5
  groups.sort((a, b) => (b.score - a.score) || (Math.random() - 0.5));
  currentGroups = groups;
  visibleGroups = 5;
  renderGroups();
};

function renderGroups() {
  const cl = $("cl").value, per = $("per").value;
  $("msg").textContent = `${currentGroups.length} base(s) de look encontradas — Top 5 melhores para ${per === "qualquer" ? "qualquer horário" : per} / ${cl === "qualquer" ? "qualquer clima" : cl} no topo:`;

  const slice = currentGroups.slice(0, visibleGroups);
  $("out").innerHTML = slice.map((g, i) => {
    const selShoe = g.shoes[g.selShoeIdx];
    const selExtra = g.extras.find(e => e.id === g.selExtraId) || null;
    const comboKey = `${g.top.id}_${g.bot.id}_${selShoe.id}`;
    const savedFav = FAV.find(f => f.combo_key === comboKey);
    const isTop5 = i < 5;

    return `
      <div class="box">
        <div class="row" style="justify-content:space-between;margin-bottom:4px">
          <div>
            ${isTop5 ? `<span class="badge top">⭐ Top #${i + 1}</span>` : `<span class="badge">Opção #${i + 1}</span>`}
            <span class="badge">${lab(g.top.estilo[0])}</span>
            ${savedFav?.tryon_url ? `<span class="badge ok">✅ Já provado</span>` : ""}
          </div>
          <span class="mut" style="font-size:.78rem">${g.shoes.length} tênis · ${g.extras.length} extras</span>
        </div>

        <div class="look">
          <div><img src="${g.top.imagem_url}"><span>${g.top.nome}</span></div>
          <div><img src="${g.bot.imagem_url}"><span>${g.bot.nome}</span></div>
          <div><img src="${selShoe.imagem_url}"><span><b>${selShoe.nome}</b></span></div>
        </div>

        ${selExtra ? `<p class="mut" style="margin:4px 0 8px">+ <b>${lab(selExtra.categoria)}:</b> ${selExtra.nome}</p>` : ""}

        <div class="opt-group">
          <span class="mut" style="font-size:.78rem;display:block;margin-bottom:4px">👟 Alternar tênis compatível (${g.shoes.length}):</span>
          <div class="mini-row">
            ${g.shoes.map((s, sIdx) => `
              <button type="button" class="mini-btn ${sIdx === g.selShoeIdx ? 'on' : ''}" onclick="window.pickShoe(${i}, ${sIdx})">
                <img src="${s.imagem_url}"><span>${s.nome}</span>
              </button>
            `).join("")}
          </div>
        </div>

        ${g.extras.length ? `
          <div class="opt-group">
            <span class="mut" style="font-size:.78rem;display:block;margin-bottom:4px">🧥⌚ Adicionar/trocar 3ª peça ou acessório:</span>
            <div class="mini-row">
              <button type="button" class="mini-btn ${!g.selExtraId ? 'on' : ''}" onclick="window.pickExtra(${i}, '')">
                <span>Sem extra</span>
              </button>
              ${g.extras.map(ex => `
                <button type="button" class="mini-btn ${g.selExtraId === ex.id ? 'on' : ''}" onclick="window.pickExtra(${i}, '${ex.id}')">
                  <img src="${ex.imagem_url}"><span>${ex.nome}</span>
                </button>
              `).join("")}
            </div>
          </div>
        ` : ""}

        <div class="row" style="margin-top:10px;margin-bottom:0">
          <button class="p" onclick="window.sendToGemini(${i})">✨ Vestir no Gemini</button>
          <button onclick="window.attachPhoto(${i})">📸 Anexar foto</button>
          <button onclick="window.markUsed(${i})">📅 Usei hoje</button>
        </div>
        ${savedFav?.tryon_url ? `<img src="${savedFav.tryon_url}" class="tryon-img">` : ""}
        <div id="shareBox_${i}"></div>
      </div>
    `;
  }).join("") + (currentGroups.length > visibleGroups ? `<button style="width:100%;margin-bottom:14px" onclick="window.moreGroups()">➕ Mostrar mais (${currentGroups.length - visibleGroups} bases restantes)</button>` : "");
}

window.moreGroups = () => { visibleGroups += 5; renderGroups(); };
window.pickShoe = (gIdx, sIdx) => { currentGroups[gIdx].selShoeIdx = sIdx; renderGroups(); };
window.pickExtra = (gIdx, exId) => { currentGroups[gIdx].selExtraId = exId || null; renderGroups(); };

/* ---------- ENVIAR PARA GEMINI & ANEXAR FOTO ---------- */
function dataUrlToFile(dataUrl, filename) {
  const arr = dataUrl.split(","), mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]); let n = bstr.length; const u8 = new Uint8Array(n);
  while (n--) u8[n] = bstr.charCodeAt(n);
  return new File([u8], filename, { type: mime });
}

window.sendToGemini = async idx => {
  const g = currentGroups[idx];
  const shoe = g.shoes[g.selShoeIdx];
  const extra = g.extras.find(e => e.id === g.selExtraId) || null;
  const box = $("shareBox_" + idx);

  if (!BASE_IMG) {
    box.innerHTML = `<p class="mut">⚠️ Cadastre sua <b>Foto base</b> na aba <b>Perfil</b> primeiro.</p>`;
    return;
  }

  let prompt = `Vista a pessoa da primeira foto usando exatamente estas peças das imagens anexadas, mantendo perfeitamente o rosto, corpo, pose e fundo originais:
1. Parte de cima: ${g.top.nome} (modelagem ${g.top.modelagem}, acabamento ${g.top.acabamento}).
2. Parte de baixo: ${g.bot.nome} (modelagem ${g.bot.modelagem}).
3. Calçado: ${shoe.nome}.`;
  if (extra) prompt += `
4. ${lab(extra.categoria)}: ${extra.nome}.`;
  prompt += `
Respeite o caimento realista do tecido, estampas e iluminação natural.`;

  try { await navigator.clipboard.writeText(prompt); } catch (e) {}

  const files = [
    dataUrlToFile(BASE_IMG, "1-pessoa-base.jpg"),
    dataUrlToFile(g.top.imagem_url, "2-cima.jpg"),
    dataUrlToFile(g.bot.imagem_url, "3-baixo.jpg"),
    dataUrlToFile(shoe.imagem_url, "4-calcado.jpg")
  ];
  if (extra) files.push(dataUrlToFile(extra.imagem_url, "5-extra.jpg"));

  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, text: prompt });
      box.innerHTML = `<p class="mut">✅ Prompt copiado! Cole no Gemini, gere a imagem e salve aqui com <b>📸 Anexar foto</b>.</p>`;
      return;
    } catch (e) {}
  }

  box.innerHTML = `
    <p class="mut">✅ Prompt copiado! Baixe as imagens abaixo e cole no chat do Gemini:</p>
    <div class="row">
      ${files.map((f, k) => `<a href="${URL.createObjectURL(f)}" download="${f.name}"><button type="button">⬇ ${k + 1}</button></a>`).join("")}
    </div>
  `;
};

let pendingAttach = null;
window.attachPhoto = idx => {
  const g = currentGroups[idx];
  const shoe = g.shoes[g.selShoeIdx];
  const extra = g.extras.find(e => e.id === g.selExtraId) || null;
  pendingAttach = { top: g.top, bot: g.bot, shoe, extra };
  $("inAttach").click();
};
$("inAttach").onchange = async e => {
  const f = e.target.files[0];
  if (!f || !pendingAttach) return;
  const imgUrl = await resizeImage(f, 720);
  const { top, bot, shoe, extra } = pendingAttach;
  const comboKey = `${top.id}_${bot.id}_${shoe.id}`;
  const existing = FAV.find(x => x.combo_key === comboKey);
  const favObj = existing
    ? { ...existing, tryon_url: imgUrl, extra }
    : { id: Date.now() + "", combo_key: comboKey, top, bot, shoe, extra, tryon_url: imgUrl };

  const idx = FAV.findIndex(x => x.id === favObj.id);
  if (idx >= 0) FAV[idx] = favObj; else FAV.unshift(favObj);
  await cloudPut("favs", favObj);
  renderGroups();
  renderFavs();
  e.target.value = "";
};

window.markUsed = async idx => {
  const g = currentGroups[idx];
  const shoe = g.shoes[g.selShoeIdx];
  const extra = g.extras.find(e => e.id === g.selExtraId) || null;
  const comboKey = `${g.top.id}_${g.bot.id}_${shoe.id}`;
  const today = new Date().toLocaleDateString("pt-BR");
  const existing = FAV.find(x => x.combo_key === comboKey);
  const favObj = existing
    ? { ...existing, last_used: today }
    : { id: Date.now() + "", combo_key: comboKey, top: g.top, bot: g.bot, shoe, extra, last_used: today };

  const fIdx = FAV.findIndex(x => x.id === favObj.id);
  if (fIdx >= 0) FAV[fIdx] = favObj; else FAV.unshift(favObj);
  await cloudPut("favs", favObj);
  alert(`Look marcado como usado hoje (${today})!`);
  renderFavs();
};

function renderFavs() {
  $("favs").innerHTML = FAV.length ? FAV.map(f => `
    <div class="box">
      <div class="row" style="justify-content:space-between;margin-bottom:6px">
        <span>${f.last_used ? `📅 Usado em ${f.last_used}` : "⭐ Look salvo"}</span>
        <button class="d" style="padding:4px 8px" onclick="window.delFav('${f.id}')">Remover</button>
      </div>
      <div class="look">
        <div><img src="${f.top.imagem_url}"><span>${f.top.nome}</span></div>
        <div><img src="${f.bot.imagem_url}"><span>${f.bot.nome}</span></div>
        <div><img src="${f.shoe.imagem_url}"><span>${f.shoe.nome}</span></div>
      </div>
      ${f.tryon_url ? `<img src="${f.tryon_url}" class="tryon-img">` : ""}
    </div>
  `).join("") : `<p class="mut">Nenhum look provado ou marcado ainda.</p>`;
}
window.delFav = async id => { FAV = FAV.filter(x => x.id !== id); await cloudDel("favs", id); renderFavs(); };

/* ---------- SIMULADOR DE COMPRA ---------- */
$("btnBuyCam").onclick = () => $("inBuyCam").click();
$("btnBuyGal").onclick = () => $("inBuyGal").click();
const handleBuy = async e => {
  const f = e.target.files[0];
  if (!f) return;
  $("buySt").textContent = "⏳ Analisando peça da loja...";
  const dataUrl = await resizeImage(f, 540);
  const tags = await analisarImagemComIA(dataUrl);
  $("buySt").textContent = "";
  openModal({ id: "buy-" + Date.now(), imagem_url: dataUrl, ...tags }, true, piece => {
    const tops = piece.categoria === "parte_de_cima" ? [piece] : P.filter(x => x.categoria === "parte_de_cima");
    const bots = piece.categoria === "parte_de_baixo" ? [piece] : P.filter(x => x.categoria === "parte_de_baixo");
    const shoes = piece.categoria === "calcado" ? [piece] : P.filter(x => x.categoria === "calcado");

    const matches = [];
    for (const t of tops) for (const b of bots) {
      if (!isPairValid(t, b)) continue;
      const validShoes = shoes.filter(s => isShoeValid(t, b, s));
      if (validShoes.length) matches.push({ top: t, bot: b, shoe: validShoes[0] });
    }

    const verdict = matches.length >= 3
      ? `✅ Compra excelente! Desbloqueia ${matches.length} novas bases de look com o que você já tem.`
      : matches.length > 0
      ? `⚠️ Compra moderada: combina com ${matches.length} base(s) do seu armário.`
      : `❌ Atenção: 0 combinações válidas com suas peças atuais (conflito de modelagem ou estilo).`;

    $("buyResult").innerHTML = `
      <div class="box">
        <h3 style="margin-top:0">${verdict}</h3>
        <div class="row">
          <img src="${piece.imagem_url}" style="width:90px;height:90px;object-fit:cover;border-radius:8px">
          <div style="flex:1">
            <b>${piece.nome}</b>
            <p class="mut">${lab(piece.modelagem)} · ${lab(piece.familia_cor)} · ${lab(piece.acabamento)}</p>
            <button class="p" id="btnAddBought">➕ Comprei! Mover para Peças</button>
          </div>
        </div>
        ${matches.slice(0, 3).map((m, k) => `
          <div style="border-top:1px solid var(--bd);padding-top:8px;margin-top:8px">
            <span class="mut">Exemplo de combinação #${k + 1}:</span>
            <div class="look">
              <div><img src="${m.top.imagem_url}"><span>${m.top.nome}</span></div>
              <div><img src="${m.bot.imagem_url}"><span>${m.bot.nome}</span></div>
              <div><img src="${m.shoe.imagem_url}"><span>${m.shoe.nome}</span></div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
    $("btnAddBought").onclick = async () => {
      piece.id = Date.now() + "-" + Math.random().toString(36).slice(2, 6);
      P.unshift(piece);
      await cloudPut("pecas", piece);
      renderPecas();
      $("buyResult").innerHTML = `<p class="mut">✅ Peça adicionada ao seu guarda-roupa!</p>`;
    };
  });
  e.target.value = "";
};
$("inBuyCam").onchange = handleBuy;
$("inBuyGal").onchange = handleBuy;

/* ---------- PLANEJADOR DE MALA DE VIAGEM ---------- */
$("genTrip").onclick = () => {
  const days = Math.max(1, Math.min(15, parseInt($("tripDays").value) || 3));
  const cl = $("tripClima").value;
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  const extras = P.filter(x => x.categoria === "terceira_peca" || x.categoria === "acessorio");

  if (!tops.length || !bots.length || !shoes.length) {
    $("tripOut").innerHTML = `<p class="mut">Cadastre camisetas, calças e tênis primeiro.</p>`;
    return;
  }

  // Ordena peças mais versáteis e adequadas ao clima
  const scoreItem = it => {
    let s = countVersatility(it) * 10;
    if (cl === "calor" && (it.subtipo === "bermuda" || it.subtipo === "camiseta")) s += 20;
    if (cl === "frio" && (it.subtipo === "moletom" || it.categoria === "terceira_peca" || it.subtipo !== "bermuda")) s += 20;
    return s;
  };

  const needTops = Math.min(tops.length, days);
  const needBots = Math.min(bots.length, Math.max(1, Math.ceil(days / 2)));
  const needShoes = Math.min(shoes.length, days >= 4 ? 2 : 1);

  const pickTops = [...tops].sort((a, b) => scoreItem(b) - scoreItem(a)).slice(0, needTops);
  const pickBots = [...bots].sort((a, b) => scoreItem(b) - scoreItem(a)).slice(0, needBots);
  const pickShoes = [...shoes].sort((a, b) => scoreItem(b) - scoreItem(a)).slice(0, needShoes);
  const pickExtras = [...extras].sort((a, b) => scoreItem(b) - scoreItem(a)).slice(0, cl === "frio" ? 2 : 1);

  const allBag = [...pickTops, ...pickBots, ...pickShoes, ...pickExtras];

  $("tripOut").innerHTML = `
    <div class="box">
      <h3 style="margin-top:0">🎒 Mala enxuta para ${days} dia(s) (${allBag.length} peças)</h3>
      <p class="mut">Essas peças se multiplicam entre si para cobrir toda a viagem sem repetir visual:</p>
      <div class="grid" style="margin-top:10px">
        ${allBag.map(it => `
          <div class="card item">
            <img src="${it.imagem_url}">
            <div class="f"><b>${it.nome}</b><span class="mut">${lab(it.categoria)}</span></div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
};

/* ---------- INIT ---------- */
(async () => {
  dbh = await openDB();
  P = await dbAll("pecas");
  FAV = await dbAll("favs");
  const meta = await dbAll("meta");
  const b = meta.find(x => x.id === "base_img");
  if (b) BASE_IMG = b.data;
  loadSettings();
  renderPecas();
  renderFavs();
  renderBaseImg();
  updateLockSelect();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
