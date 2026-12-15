import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, deleteDoc, getDocs } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDAg-djDQH00STZxPI2oXJ9I-AmFyA8tuQ",
  authDomain: "guarda-roupa-e6716.firebaseapp.com",
  projectId: "guarda-roupa-e6716",
  storageBucket: "guarda-roupa-e6716.firebasestorage.app",
  messagingSenderId: "319746855853",
  appId: "1:319746855853:web:6de1cd4f278fdcd9a28724"
};

let app = null, auth = null, db = null, currentUser = null;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.error("Erro ao iniciar Firebase:", e);
}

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
  bone: "Boné", corrente: "Corrente", relogio: "Relógio", oculos: "Óculos", bag: "Bag",
  calca_jeans: "Calça jeans", calca_cargo: "Calça cargo", calca_jogger: "Calça jogger",
  calca_chino: "Calça chino", calca_esportiva: "Calça esportiva", bermuda: "Bermuda",
  tenis_skate: "Tênis skate", tenis_casual: "Tênis casual", tenis_esportivo: "Tênis esportivo",
  neutra_clara: "Neutra clara", neutra_escura: "Neutra escura", terrosa: "Terrosa", ponto_de_cor: "Ponto de cor",
  larga_baggy: "Larga/Baggy", esportivo_treino: "Esportivo/Treino"
};

const $ = id => document.getElementById(id);
const lab = k => LAB[k] || (k || "").replace(/_/g, " ");
let P = [], FAV = [], BASE_IMG = null, dbh = null, catFilter = "todas";
let groupedLooks = [], visibleCount = 6, selectedOpts = {};

function openDB() {
  return new Promise(res => {
    try {
      const req = indexedDB.open("guarda-roupa-v12", 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains("pecas")) d.createObjectStore("pecas", { keyPath: "id" });
        if (!d.objectStoreNames.contains("favs")) d.createObjectStore("favs", { keyPath: "id" });
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "id" });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}

const localAll = s => new Promise(r => {
  if (!dbh) return r([]);
  try {
    const q = dbh.transaction(s).objectStore(s).getAll();
    q.onsuccess = () => r(q.result || []);
    q.onerror = () => r([]);
  } catch (e) { r([]); }
});

function localPut(s, o) {
  try { if (dbh) dbh.transaction(s, "readwrite").objectStore(s).put(o); } catch (e) {}
}

function localDel(s, id) {
  try { if (dbh) dbh.transaction(s, "readwrite").objectStore(s).delete(id); } catch (e) {}
}

async function saveRecord(colName, obj) {
  localPut(colName, obj);
  if (currentUser && db) {
    try { await setDoc(doc(db, "users", currentUser.uid, colName, obj.id), obj); } catch (e) { console.error(e); }
  }
}

async function deleteRecord(colName, id) {
  localDel(colName, id);
  if (currentUser && db) {
    try { await deleteDoc(doc(db, "users", currentUser.uid, colName, id)); } catch (e) { console.error(e); }
  }
}

async function syncFromCloud() {
  if (!currentUser || !db) return;
  try {
    const pSnap = await getDocs(collection(db, "users", currentUser.uid, "pecas"));
    const cloudP = [];
    pSnap.forEach(d => cloudP.push(d.data()));
    if (cloudP.length) {
      P = cloudP;
      cloudP.forEach(x => localPut("pecas", x));
    } else if (P.length) {
      for (const x of P) await setDoc(doc(db, "users", currentUser.uid, "pecas", x.id), x);
    }

    const fSnap = await getDocs(collection(db, "users", currentUser.uid, "favs"));
    const cloudF = [];
    fSnap.forEach(d => cloudF.push(d.data()));
    if (cloudF.length) {
      FAV = cloudF;
      cloudF.forEach(x => localPut("favs", x));
    }

    const mSnap = await getDocs(collection(db, "users", currentUser.uid, "meta"));
    mSnap.forEach(d => {
      if (d.id === "base_img" && d.data().data) {
        BASE_IMG = d.data().data;
        localPut("meta", { id: "base_img", data: BASE_IMG });
      }
    });
    if (!mSnap.size && BASE_IMG) {
      await setDoc(doc(db, "users", currentUser.uid, "meta", "base_img"), { id: "base_img", data: BASE_IMG });
    }
    renderPecas();
    renderBaseImg();
    renderFavs();
  } catch (e) {
    console.error("Erro sync:", e);
  }
}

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

function dataUrlToFile(dataUrl, filename) {
  const arr = dataUrl.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], filename, { type: mime });
}

function showTab(n) {
  [1, 2, 3, 4, 5].forEach(i => {
    const sec = $("s" + i), tab = $("t" + i);
    if (sec) sec.classList.toggle("hidden", i !== n);
    if (tab) tab.classList.toggle("on", i === n);
  });
  if (n === 2) { populatePieceFilter(); renderFavs(); }
}

[1, 2, 3, 4, 5].forEach(i => {
  if ($("t" + i)) $("t" + i).onclick = () => showTab(i);
});

/* ---------- AUTH GOOGLE ---------- */
if (auth) {
  getRedirectResult(auth).catch(e => {
    if ($("authInfo")) $("authInfo").textContent = "Erro login: " + e.message;
  });

  onAuthStateChanged(auth, async user => {
    currentUser = user;
    if (user) {
      if ($("syncBadge")) $("syncBadge").textContent = "☁️ Nuvem";
      if ($("authInfo")) $("authInfo").textContent = "✅ Conectado: " + (user.email || user.displayName);
      if ($("btnLogin")) $("btnLogin").classList.add("hidden");
      if ($("btnLogout")) $("btnLogout").classList.remove("hidden");
      if ($("btnForceSync")) $("btnForceSync").classList.remove("hidden");
      await syncFromCloud();
    } else {
      if ($("syncBadge")) $("syncBadge").textContent = "💾 Local";
      if ($("authInfo")) $("authInfo").textContent = "Entre com Google para sincronizar entre dispositivos.";
      if ($("btnLogin")) $("btnLogin").classList.remove("hidden");
      if ($("btnLogout")) $("btnLogout").classList.add("hidden");
      if ($("btnForceSync")) $("btnForceSync").classList.add("hidden");
    }
  });
}

if ($("btnLogin")) {
  $("btnLogin").onclick = async () => {
    if (!auth) return alert("Firebase não inicializado.");
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/cancelled-popup-request" || /Mobile|Android|iPhone/i.test(navigator.userAgent)) {
        try { await signInWithRedirect(auth, provider); } catch (err) { $("authInfo").textContent = "❌ " + err.message; }
      } else {
        $("authInfo").textContent = "❌ Erro login: " + e.message + " (Verifique domínios autorizados no Firebase)";
      }
    }
  };
}
if ($("btnLogout")) $("btnLogout").onclick = () => auth && signOut(auth);
if ($("btnForceSync")) $("btnForceSync").onclick = async () => {
  $("authInfo").textContent = "⏳ Sincronizando...";
  await syncFromCloud();
  $("authInfo").textContent = "✅ Sincronizado com a nuvem!";
};

/* ---------- GEMINI API KEY ---------- */
function loadSettings() {
  const k = localStorage.getItem("gemini_api_key") || "";
  if ($("apiKey")) $("apiKey").value = k;
  if ($("keyStatus")) $("keyStatus").textContent = k ? "✅ API Key salva neste aparelho." : "⚠️ Sem API Key salva. Cole sua chave acima e clique em Salvar.";
}

if ($("saveKey")) $("saveKey").onclick = () => {
  const v = $("apiKey").value.trim();
  if (!v) return;
  localStorage.setItem("gemini_api_key", v);
  localStorage.removeItem("gemini_active_model");
  loadSettings();
};
if ($("toggleKey")) $("toggleKey").onclick = () => {
  const inp = $("apiKey");
  inp.type = inp.type === "password" ? "text" : "password";
  $("toggleKey").textContent = inp.type === "password" ? "Mostrar" : "Ocultar";
};
if ($("delKey")) $("delKey").onclick = () => {
  localStorage.removeItem("gemini_api_key");
  localStorage.removeItem("gemini_active_model");
  loadSettings();
};

async function getWorkingModels(key) {
  const fallbacks = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen", "gemini-2.0-flash", "gemini-1.5-flash"];
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    if (!r.ok) return fallbacks;
    const d = await r.json();
    const valid = (d.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name.replace("models/", ""))
      .filter(n => n.includes("gemini") && !n.includes("2.5-flash") && !n.includes("image") && !n.includes("tts") && !n.includes("embedding"));
    const merged = [...new Set([...fallbacks, ...valid])];
    return merged;
  } catch (e) {
    return fallbacks;
  }
}

if ($("testKey")) $("testKey").onclick = async () => {
  const key = ($("apiKey")?.value || localStorage.getItem("gemini_api_key") || "").trim();
  if (!key) { $("keyStatus").textContent = "⚠️ Cole a chave antes de testar."; return; }
  localStorage.setItem("gemini_api_key", key);
  $("keyStatus").textContent = "⏳ Testando modelos disponíveis...";
  const models = await getWorkingModels(key);
  for (const m of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Responda apenas OK" }] }] })
      });
      if (res.ok) {
        localStorage.setItem("gemini_active_model", m);
        $("keyStatus").textContent = `✅ Chave ativa! Modelo conectado: ${m}`;
        return;
      }
    } catch (e) {}
  }
  $("keyStatus").textContent = "❌ Nenhum modelo respondeu. Verifique se a chave do Google AI Studio está válida.";
};

/* ---------- FOTO BASE ---------- */
function renderBaseImg() {
  if (!$("basePrev")) return;
  if (BASE_IMG) {
    $("basePrev").src = BASE_IMG;
    $("basePrev").classList.remove("hidden");
    if ($("baseDel")) $("baseDel").classList.remove("hidden");
  } else {
    $("basePrev").classList.add("hidden");
    if ($("baseDel")) $("baseDel").classList.add("hidden");
  }
}
if ($("baseCam")) $("baseCam").onclick = () => $("inBaseCam").click();
if ($("baseGal")) $("baseGal").onclick = () => $("inBaseGal").click();
const handleBase = async e => {
  const f = e.target.files[0];
  if (!f) return;
  BASE_IMG = await resizeImage(f, 720);
  await saveRecord("meta", { id: "base_img", data: BASE_IMG });
  renderBaseImg();
  e.target.value = "";
};
if ($("inBaseCam")) $("inBaseCam").onchange = handleBase;
if ($("inBaseGal")) $("inBaseGal").onchange = handleBase;
if ($("baseDel")) $("baseDel").onclick = async () => {
  BASE_IMG = null;
  await deleteRecord("meta", "base_img");
  renderBaseImg();
};

/* ---------- CLASSIFICAÇÃO IA ---------- */
async function analisarImagemComIA(dataUrl) {
  const key = (localStorage.getItem("gemini_api_key") || "").trim();
  const fallbackObj = {
    _source: "Manual (sem IA)",
    categoria: "parte_de_cima", subtipo: "camiseta", modelagem: "oversized",
    cor_principal: "preto", familia_cor: "neutra_escura", acabamento: "liso", estilo: ["streetwear", "casual"]
  };
  if (!key) return fallbackObj;

  const base64 = dataUrl.split(",")[1];
  const prompt = `Classifique a peça de moda nesta foto em JSON estrito:
{
  "categoria": "parte_de_cima" | "parte_de_baixo" | "calcado" | "terceira_peca" | "acessorio",
  "subtipo": "camiseta" | "camisa" | "moletom" | "calca_jeans" | "calca_cargo" | "calca_jogger" | "calca_chino" | "calca_esportiva" | "bermuda" | "tenis_skate" | "tenis_casual" | "tenis_esportivo" | "jaqueta" | "moletom_aberto" | "overshirt" | "bone" | "corrente" | "relogio" | "oculos" | "bag",
  "modelagem": "slim" | "regular" | "oversized" | "reta" | "larga_baggy",
  "cor_principal": "cor_em_minusculo_com_underline",
  "familia_cor": "neutra_clara" | "neutra_escura" | "terrosa" | "ponto_de_cor",
  "acabamento": "liso" | "estampado" | "estonado" | "texturizado",
  "estilo": ["streetwear" | "casual" | "esportivo_treino" | "alinhado"]
}`;

  const savedModel = localStorage.getItem("gemini_active_model");
  const allModels = await getWorkingModels(key);
  const models = savedModel ? [savedModel, ...allModels.filter(m => m !== savedModel)] : allModels;

  for (const m of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(key)}`, {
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
        let txt = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        txt = txt.replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(txt);
        localStorage.setItem("gemini_active_model", m);
        parsed._source = `✨ IA (${m})`;
        return parsed;
      } catch (e) { break; }
    }
  }
  fallbackObj._source = "⚠️ IA ocupada — ajuste manual";
  return fallbackObj;
}

/* ---------- MODAL E CADASTRO ---------- */
function openModal(item, isNew = true, onCustomSave = null) {
  const state = JSON.parse(JSON.stringify(item));
  if (!Array.isArray(state.estilo) || !state.estilo.length) state.estilo = ["casual"];
  const render = () => {
    const subs = CAT[state.categoria] || [];
    if (!subs.includes(state.subtipo)) state.subtipo = subs[0];
    $("sh").innerHTML = `
      <span class="badge">${state._source || "Peça"}</span>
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
        <button type="button" class="p" id="btnSaveItem" style="flex:1">${onCustomSave ? "Analisar compra" : "Salvar peça"}</button>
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
      if (onCustomSave) { onCustomSave(state); return; }
      const idx = P.findIndex(x => x.id === state.id);
      if (idx >= 0) P[idx] = state; else P.unshift(state);
      await saveRecord("pecas", state);
      renderPecas();
    };
  };
  render();
  $("md").classList.add("on");
}

if ($("btnCam")) $("btnCam").onclick = () => $("inCam").click();
if ($("btnGal")) $("btnGal").onclick = () => $("inGal").click();
const handleFiles = async e => {
  const files = Array.from(e.target.files || []);
  for (const f of files) {
    if ($("st")) $("st").textContent = "⏳ Analisando peça...";
    const dataUrl = await resizeImage(f, 540);
    const tags = await analisarImagemComIA(dataUrl);
    if ($("st")) $("st").textContent = "";
    openModal({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 6), imagem_url: dataUrl, ...tags }, true);
  }
  e.target.value = "";
};
if ($("inCam")) $("inCam").onchange = handleFiles;
if ($("inGal")) $("inGal").onchange = handleFiles;

/* ---------- REGRAS DE COMPATIBILIDADE E VERSATILIDADE ---------- */
function pairCompatible(top, bot) {
  if (top.modelagem === "oversized" && (bot.modelagem === "slim" || bot.subtipo === "calca_esportiva")) return false;
  const topSport = top.estilo.length === 1 && top.estilo[0] === "esportivo_treino";
  const botSport = bot.estilo.length === 1 && bot.estilo[0] === "esportivo_treino";
  if (topSport !== botSport) return false;
  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa" && top.cor_principal === bot.cor_principal) return false;
  return true;
}

function shoeCompatible(top, bot, shoe) {
  const baseSport = (top.estilo.includes("esportivo_treino") && bot.estilo.includes("esportivo_treino"));
  const shoeSport = shoe.subtipo === "tenis_esportivo";
  if (shoeSport && !baseSport && bot.subtipo !== "calca_jogger" && bot.subtipo !== "bermuda") return false;
  if (top.familia_cor === "terrosa" && bot.familia_cor === "terrosa" && shoe.familia_cor !== "neutra_clara") return false;
  return true;
}

function extraCompatible(top, bot, extra) {
  const baseSport = top.estilo.length === 1 && top.estilo[0] === "esportivo_treino";
  const exSport = extra.estilo.length === 1 && extra.estilo[0] === "esportivo_treino";
  if (baseSport !== exSport) return false;
  if (extra.categoria === "terceira_peca" && top.subtipo === "moletom") return false;
  return true;
}

function countVersatility(piece) {
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");
  let c = 0;
  if (piece.categoria === "parte_de_cima") {
    for (const b of bots) if (pairCompatible(piece, b)) for (const s of shoes) if (shoeCompatible(piece, b, s)) c++;
  } else if (piece.categoria === "parte_de_baixo") {
    for (const t of tops) if (pairCompatible(t, piece)) for (const s of shoes) if (shoeCompatible(t, piece, s)) c++;
  } else if (piece.categoria === "calcado") {
    for (const t of tops) for (const b of bots) if (pairCompatible(t, b) && shoeCompatible(t, b, piece)) c++;
  } else {
    for (const t of tops) for (const b of bots) if (pairCompatible(t, b) && extraCompatible(t, b, piece)) c++;
  }
  return c;
}

function renderPecas() {
  if (!$("pecas")) return;
  const list = catFilter === "todas" ? P : P.filter(x => x.categoria === catFilter);
  $("pecas").innerHTML = list.length ? list.map(p => {
    const v = countVersatility(p);
    return `<div class="card item">
      <button class="x" onclick="delPeca('${p.id}')">×</button>
      <img src="${p.imagem_url}" onclick="editPeca('${p.id}')">
      <div class="f"><b>${p.nome}</b><span class="mut">${lab(p.modelagem)} · 🔗 ${v} looks</span></div>
    </div>`;
  }).join("") : `<p class="mut">Nenhuma peça nesta categoria.</p>`;
}

if ($("catChips")) {
  $("catChips").querySelectorAll(".chip").forEach(b => b.onclick = () => {
    $("catChips").querySelectorAll(".chip").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    catFilter = b.dataset.cat;
    renderPecas();
  });
}

window.delPeca = async id => { P = P.filter(x => x.id !== id); await deleteRecord("pecas", id); renderPecas(); };
window.editPeca = id => { const it = P.find(x => x.id === id); if (it) openModal(it, false); };

/* ---------- GERADOR DE LOOKS AGRUPADOS + TOP 5 ---------- */
function populatePieceFilter() {
  const sel = $("pieceFilter");
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = `<option value="todas">🔒 Qualquer peça</option>` + P.map(p => `<option value="${p.id}">🔒 ${p.nome}</option>`).join("");
  if (P.some(p => p.id === cur)) sel.value = cur;
}

function scoreGroup(g, oc, per, cl) {
  let score = 50;
  const { top, bot, shoes, thirds } = g;

  if (oc !== "qualquer") {
    if (top.estilo.includes(oc)) score += 20;
    if (bot.estilo.includes(oc)) score += 20;
  }
  if (per === "dia") {
    if (["neutra_clara", "ponto_de_cor"].includes(top.familia_cor)) score += 18;
    if (shoes.some(s => s.familia_cor === "neutra_clara")) score += 12;
  } else if (per === "noite") {
    if (bot.familia_cor === "neutra_escura") score += 18;
    if (top.familia_cor === "neutra_escura" || top.cor_principal === "off_white") score += 12;
    if (shoes.some(s => s.subtipo === "tenis_skate")) score += 10;
  }
  if (cl === "calor") {
    if (bot.subtipo === "bermuda") score += 28;
    if (top.subtipo === "camiseta") score += 12;
    if (top.subtipo === "moletom" || bot.subtipo === "calca_jogger") score -= 22;
  } else if (cl === "frio") {
    if (top.subtipo === "moletom" || thirds.length > 0) score += 26;
    if (bot.subtipo !== "bermuda") score += 15;
    else score -= 25;
  }
  score += Math.min(shoes.length * 3, 12);
  if (g.lastUsed) score -= 35;
  return score;
}

function buildReason(g, per, cl) {
  const parts = [];
  if (g.top.familia_cor === "terrosa" && g.bot.familia_cor === "neutra_clara")
    parts.push(`Contraste terroso equilibrado (${g.top.cor_principal.replace(/_/g, " ")} + ${g.bot.cor_principal.replace(/_/g, " ")})`);
  else if (g.top.modelagem === "oversized")
    parts.push(`Proporção oversized alinhada com ${lab(g.bot.subtipo).toLowerCase()}`);
  else
    parts.push(`Base harmônica (${lab(g.top.familia_cor).toLowerCase()} + ${lab(g.bot.familia_cor).toLowerCase()})`);

  if (cl === "frio" && g.thirds.length) parts.push(`com opção de ${lab(g.thirds[0].subtipo).toLowerCase()}`);
  if (per === "noite") parts.push("ideal para rolê noturno");
  if (per === "dia") parts.push("leve para uso diurno");
  return parts.join(" · ") + ".";
}

function getComboKey(topId, botId, shoeId) {
  return `${topId}_${botId}_${shoeId}`;
}

function renderGroupedCards() {
  const out = $("out");
  if (!out) return;
  const slice = groupedLooks.slice(0, visibleCount);
  out.innerHTML = slice.map((g, idx) => {
    const sel = selectedOpts[g.baseKey] || { shoeIdx: 0, thirdIdx: -1, accIdx: -1 };
    const activeShoe = g.shoes[sel.shoeIdx] || g.shoes[0];
    const activeThird = sel.thirdIdx >= 0 ? g.thirds[sel.thirdIdx] : null;
    const activeAcc = sel.accIdx >= 0 ? g.accs[sel.accIdx] : null;

    const cKey = getComboKey(g.top.id, g.bot.id, activeShoe.id);
    const savedFav = FAV.find(f => f.combo_key === cKey);

    return `<div class="box">
      <div class="row" style="justify-content:space-between;margin-bottom:4px">
        <b>${idx < 5 ? `⭐ Top #${idx + 1}` : `Look #${idx + 1}`}</b>
        <div>
          ${savedFav?.tryon_url ? `<span class="badge ok">✅ Já provado</span>` : ""}
          ${g.lastUsed ? `<span class="badge">📅 Usado: ${g.lastUsed}</span>` : ""}
        </div>
      </div>
      <p class="mut">${g.reason}</p>
      <div class="look">
        <div><img src="${g.top.imagem_url}"><span>${g.top.nome}</span></div>
        <div><img src="${g.bot.imagem_url}"><span>${g.bot.nome}</span></div>
        <div><img src="${activeShoe.imagem_url}"><span>${activeShoe.nome}</span></div>
      </div>

      <div style="margin:8px 0">
        <span class="mut" style="font-size:.78rem">👟 Tênis compatíveis (${g.shoes.length}):</span>
        <div class="mini-row">${g.shoes.map((s, sIdx) => `<img src="${s.imagem_url}" title="${s.nome}" class="mini ${sel.shoeIdx === sIdx ? 'on' : ''}" onclick="pickOpt('${g.baseKey}','shoeIdx',${sIdx})">`).join("")}</div>
      </div>

      ${g.thirds.length ? `<div style="margin:6px 0">
        <span class="mut" style="font-size:.78rem">🧥 3ª Peça opcional:</span>
        <div class="mini-row">
          <button type="button" class="chip ${sel.thirdIdx === -1 ? 'on' : ''}" onclick="pickOpt('${g.baseKey}','thirdIdx',-1)">Sem</button>
          ${g.thirds.map((th, tIdx) => `<img src="${th.imagem_url}" title="${th.nome}" class="mini ${sel.thirdIdx === tIdx ? 'on' : ''}" onclick="pickOpt('${g.baseKey}','thirdIdx',${tIdx})">`).join("")}
        </div>
      </div>` : ""}

      ${g.accs.length ? `<div style="margin:6px 0">
        <span class="mut" style="font-size:.78rem">⌚ Acessórios que combinam:</span>
        <div class="mini-row">
          <button type="button" class="chip ${sel.accIdx === -1 ? 'on' : ''}" onclick="pickOpt('${g.baseKey}','accIdx',-1)">Sem</button>
          ${g.accs.map((ac, aIdx) => `<img src="${ac.imagem_url}" title="${ac.nome}" class="mini ${sel.accIdx === aIdx ? 'on' : ''}" onclick="pickOpt('${g.baseKey}','accIdx',${aIdx})">`).join("")}
        </div>
      </div>` : ""}

      <div class="row" style="margin-top:10px;margin-bottom:0">
        <button class="p" onclick="shareToGemini('${g.baseKey}')">✨ Vestir no Gemini</button>
        <button onclick="attachTryOn('${g.baseKey}')">📸 Anexar foto</button>
        <button onclick="markUsedToday('${g.baseKey}')">📅 Usei hoje</button>
      </div>
      ${savedFav?.tryon_url ? `<img src="${savedFav.tryon_url}" class="tryon-img">` : ""}
      <div id="deskBox_${g.baseKey}"></div>
    </div>`;
  }).join("");

  if (visibleCount < groupedLooks.length) {
    const rem = groupedLooks.length - visibleCount;
    out.innerHTML += `<button style="width:100%;margin-bottom:14px" onclick="showMoreLooks()">➕ Mostrar mais (${rem} bases restantes)</button>`;
  }
}

window.pickOpt = (baseKey, field, val) => {
  if (!selectedOpts[baseKey]) selectedOpts[baseKey] = { shoeIdx: 0, thirdIdx: -1, accIdx: -1 };
  selectedOpts[baseKey][field] = val;
  renderGroupedCards();
};

window.showMoreLooks = () => {
  visibleCount += 6;
  renderGroupedCards();
};

if ($("gen")) {
  $("gen").onclick = () => {
    const tops = P.filter(x => x.categoria === "parte_de_cima");
    const bots = P.filter(x => x.categoria === "parte_de_baixo");
    const shoes = P.filter(x => x.categoria === "calcado");
    const thirds = P.filter(x => x.categoria === "terceira_peca");
    const accs = P.filter(x => x.categoria === "acessorio");

    if (!tops.length || !bots.length || !shoes.length) {
      $("msg").textContent = "Cadastre pelo menos 1 parte de cima, 1 parte de baixo e 1 calçado na aba Peças.";
      return;
    }
    const oc = $("oc").value, per = $("per").value, cl = $("cl").value, pf = $("pieceFilter").value;
    const groups = [];

    for (const t of tops) {
      for (const b of bots) {
        if (!pairCompatible(t, b)) continue;
        const okShoes = shoes.filter(s => shoeCompatible(t, b, s));
        if (!okShoes.length) continue;
        const okThirds = thirds.filter(th => extraCompatible(t, b, th));
        const okAccs = accs.filter(ac => extraCompatible(t, b, ac));

        if (pf !== "todas") {
          const hasPiece = t.id === pf || b.id === pf || okShoes.some(s => s.id === pf) || okThirds.some(th => th.id === pf) || okAccs.some(ac => ac.id === pf);
          if (!hasPiece) continue;
        }

        const baseKey = `${t.id}_${b.id}`;
        const usedFav = FAV.find(f => f.combo_key && f.combo_key.startsWith(baseKey) && f.last_used);
        const g = {
          baseKey, top: t, bot: b, shoes: okShoes, thirds: okThirds, accs: okAccs,
          lastUsed: usedFav ? usedFav.last_used : null
        };
        g.reason = buildReason(g, per, cl);
        g.score = scoreGroup(g, oc, per, cl);
        groups.push(g);

        if (!selectedOpts[baseKey]) {
          const sIdx = pf !== "todas" ? Math.max(0, okShoes.findIndex(s => s.id === pf)) : 0;
          const tIdx = pf !== "todas" ? okThirds.findIndex(th => th.id === pf) : (cl === "frio" && okThirds.length ? 0 : -1);
          const aIdx = pf !== "todas" ? okAccs.findIndex(ac => ac.id === pf) : -1;
          selectedOpts[baseKey] = { shoeIdx: sIdx, thirdIdx: tIdx, accIdx: aIdx };
        }
      }
    }

    groups.sort((a, b) => b.score - a.score);
    groupedLooks = groups;
    visibleCount = 6;

    if (!groups.length) {
      $("msg").textContent = "Nenhuma base compatível encontrada para esse filtro.";
      $("out").innerHTML = "";
      return;
    }
    $("msg").textContent = `${groups.length} base(s) agrupada(s) — mostrando as melhores opções para a ocasião:`;
    renderGroupedCards();
  };
}

/* ---------- COMPARTILHAR PARA GEMINI & ANEXAR FOTO ---------- */
window.shareToGemini = async baseKey => {
  const g = groupedLooks.find(x => x.baseKey === baseKey);
  if (!g) return;
  if (!BASE_IMG) { alert("Cadastre primeiro sua Foto base de corpo inteiro na aba Perfil."); showTab(5); return; }

  const sel = selectedOpts[baseKey] || { shoeIdx: 0, thirdIdx: -1, accIdx: -1 };
  const shoe = g.shoes[sel.shoeIdx] || g.shoes[0];
  const third = sel.thirdIdx >= 0 ? g.thirds[sel.thirdIdx] : null;
  const acc = sel.accIdx >= 0 ? g.accs[sel.accIdx] : null;

  let lines = [
    "Vista a pessoa da primeira foto usando exatamente estas peças das imagens anexadas, mantendo perfeitamente o rosto, o corpo, a pose e o fundo originais da pessoa:",
    `1. Parte de cima: ${g.top.nome} (modelagem ${g.top.modelagem}, acabamento ${g.top.acabamento})`,
    `2. Parte de baixo: ${g.bot.nome} (modelagem ${g.bot.modelagem})`,
    `3. Calçado: ${shoe.nome}`
  ];
  const files = [
    dataUrlToFile(BASE_IMG, "1-pessoa-base.jpg"),
    dataUrlToFile(g.top.imagem_url, "2-cima.jpg"),
    dataUrlToFile(g.bot.imagem_url, "3-baixo.jpg"),
    dataUrlToFile(shoe.imagem_url, "4-tenis.jpg")
  ];
  let n = 4;
  if (third) {
    n++;
    lines.push(`${n}. Terceira peça (sobreposição aberta): ${third.nome}`);
    files.push(dataUrlToFile(third.imagem_url, `${n}-terceira-peca.jpg`));
  }
  if (acc) {
    n++;
    lines.push(`${n}. Acessório: ${acc.nome}`);
    files.push(dataUrlToFile(acc.imagem_url, `${n}-acessorio.jpg`));
  }
  lines.push("Mantenha o caimento realista do tecido, estampas fiéis e iluminação natural.");
  const prompt = lines.join("\n");

  try { await navigator.clipboard.writeText(prompt); } catch (e) {}

  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, text: prompt, title: "Montar Look no Gemini" });
      return;
    } catch (e) {}
  }

  const box = $("deskBox_" + baseKey);
  if (box) {
    box.innerHTML = `<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--bd)">
      <p class="mut">✅ Prompt copiado! Baixe as imagens abaixo e cole no Gemini:</p>
      <div class="row">${files.map(f => `<a href="${URL.createObjectURL(f)}" download="${f.name}"><button type="button">⬇ ${f.name}</button></a>`).join("")}</div>
    </div>`;
  }
};

let pendingAttachKey = null;
window.attachTryOn = baseKey => {
  pendingAttachKey = baseKey;
  $("inAttach").click();
};

if ($("inAttach")) {
  $("inAttach").onchange = async e => {
    const f = e.target.files[0];
    if (!f || !pendingAttachKey) return;
    const g = groupedLooks.find(x => x.baseKey === pendingAttachKey);
    if (!g) return;
    const sel = selectedOpts[pendingAttachKey] || { shoeIdx: 0 };
    const shoe = g.shoes[sel.shoeIdx] || g.shoes[0];
    const cKey = getComboKey(g.top.id, g.bot.id, shoe.id);
    const dataUrl = await resizeImage(f, 720);

    let fav = FAV.find(x => x.combo_key === cKey);
    if (fav) {
      fav.tryon_url = dataUrl;
    } else {
      fav = { id: Date.now() + "", combo_key: cKey, top: g.top, bot: g.bot, shoe, tryon_url: dataUrl };
      FAV.unshift(fav);
    }
    await saveRecord("favs", fav);
    renderGroupedCards();
    renderFavs();
    e.target.value = "";
  };
}

window.markUsedToday = async baseKey => {
  const g = groupedLooks.find(x => x.baseKey === baseKey);
  if (!g) return;
  const sel = selectedOpts[baseKey] || { shoeIdx: 0 };
  const shoe = g.shoes[sel.shoeIdx] || g.shoes[0];
  const cKey = getComboKey(g.top.id, g.bot.id, shoe.id);
  const today = new Date().toLocaleDateString("pt-BR");

  g.lastUsed = today;
  let fav = FAV.find(x => x.combo_key === cKey);
  if (fav) {
    fav.last_used = today;
  } else {
    fav = { id: Date.now() + "", combo_key: cKey, top: g.top, bot: g.bot, shoe, last_used: today };
    FAV.unshift(fav);
  }
  await saveRecord("favs", fav);
  renderGroupedCards();
  renderFavs();
};

function renderFavs() {
  if (!$("favs")) return;
  $("favs").innerHTML = FAV.length ? FAV.map(f => `<div class="box">
    <div class="row" style="justify-content:space-between;margin-bottom:4px">
      <b>${f.top.nome} + ${f.bot.nome}</b>
      <button class="d" style="padding:3px 8px" onclick="delFav('${f.id}')">×</button>
    </div>
    <div class="look">
      <div><img src="${f.top.imagem_url}"><span>${f.top.nome}</span></div>
      <div><img src="${f.bot.imagem_url}"><span>${f.bot.nome}</span></div>
      <div><img src="${f.shoe.imagem_url}"><span>${f.shoe.nome}</span></div>
    </div>
    ${f.tryon_url ? `<img src="${f.tryon_url}" class="tryon-img">` : ""}
  </div>`).join("") : `<p class="mut">Nenhum look provado ou marcado ainda.</p>`;
}
window.delFav = async id => { FAV = FAV.filter(x => x.id !== id); await deleteRecord("favs", id); renderFavs(); };

/* ---------- SIMULADOR DE COMPRA ---------- */
if ($("btnShopGal")) $("btnShopGal").onclick = () => $("inShopGal").click();
if ($("inShopGal")) {
  $("inShopGal").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    $("shopSt").textContent = "⏳ Analisando peça da loja...";
    const dataUrl = await resizeImage(f, 540);
    const tags = await analisarImagemComIA(dataUrl);
    $("shopSt").textContent = "";
    openModal({ id: "shop-" + Date.now(), imagem_url: dataUrl, ...tags }, true, shopPiece => {
      evaluatePurchase(shopPiece);
    });
    e.target.value = "";
  };
}

function evaluatePurchase(shopPiece) {
  const res = $("shopRes");
  if (!res) return;
  const tops = P.filter(x => x.categoria === "parte_de_cima");
  const bots = P.filter(x => x.categoria === "parte_de_baixo");
  const shoes = P.filter(x => x.categoria === "calcado");

  let matches = [];
  if (shopPiece.categoria === "parte_de_cima") {
    for (const b of bots) if (pairCompatible(shopPiece, b)) {
      const okS = shoes.filter(s => shoeCompatible(shopPiece, b, s));
      if (okS.length) matches.push({ top: shopPiece, bot: b, shoe: okS[0] });
    }
  } else if (shopPiece.categoria === "parte_de_baixo") {
    for (const t of tops) if (pairCompatible(t, shopPiece)) {
      const okS = shoes.filter(s => shoeCompatible(t, shopPiece, s));
      if (okS.length) matches.push({ top: t, bot: shopPiece, shoe: okS[0] });
    }
  } else if (shopPiece.categoria === "calcado") {
    for (const t of tops) for (const b of bots) if (pairCompatible(t, b) && shoeCompatible(t, b, shopPiece)) {
      matches.push({ top: t, bot: b, shoe: shopPiece });
    }
  } else {
    for (const t of tops) for (const b of bots) if (pairCompatible(t, b) && extraCompatible(t, b, shopPiece)) {
      const okS = shoes.filter(s => shoeCompatible(t, b, s));
      if (okS.length) matches.push({ top: t, bot: b, shoe: okS[0], extra: shopPiece });
    }
  }

  window._lastShopPiece = shopPiece;
  res.innerHTML = `<div class="box">
    <h3 style="margin-top:0">${shopPiece.nome}</h3>
    <p><b>${matches.length}</b> combinação(ões) nova(s) desbloqueada(s) com o seu guarda-roupa!</p>
    ${matches.length === 0 ? `<p class="mut">⚠️ Essa peça não combina bem com as modelagens ou cores atuais do seu armário.</p>` : ""}
    <div class="row" style="margin-top:10px">
      <button class="p" onclick="addShopToCloset()">✅ Comprei! Mover para Peças</button>
    </div>
  </div>`;
}

window.addShopToCloset = async () => {
  const sp = window._lastShopPiece;
  if (!sp) return;
  sp.id = Date.now() + "-" + Math.random().toString(36).slice(2, 6);
  P.unshift(sp);
  await saveRecord("pecas", sp);
  renderPecas();
  $("shopRes").innerHTML = `<p class="mut">✅ Peça adicionada ao seu guarda-roupa!</p>`;
};

/* ---------- PLANEJADOR DE MALA DE VIAGEM ---------- */
if ($("btnPack")) {
  $("btnPack").onclick = () => {
    const days = Math.max(1, parseInt($("tripDays").value || "3", 10));
    const cl = $("tripClima").value;
    const tops = P.filter(x => x.categoria === "parte_de_cima");
    const bots = P.filter(x => x.categoria === "parte_de_baixo");
    const shoes = P.filter(x => x.categoria === "calcado");
    const thirds = P.filter(x => x.categoria === "terceira_peca");
    const accs = P.filter(x => x.categoria === "acessorio");

    const sortByVersatility = arr => [...arr].sort((a, b) => countVersatility(b) - countVersatility(a));

    const numTops = Math.min(tops.length, days);
    const numBots = Math.min(bots.length, Math.max(1, Math.ceil(days / 2)));
    const numShoes = Math.min(shoes.length, days >= 4 ? 2 : 1);

    let sortedBots = sortByVersatility(bots);
    if (cl === "calor") sortedBots.sort((a, b) => (b.subtipo === "bermuda" ? 1 : 0) - (a.subtipo === "bermuda" ? 1 : 0));
    if (cl === "frio") sortedBots.sort((a, b) => (b.subtipo !== "bermuda" ? 1 : 0) - (a.subtipo !== "bermuda" ? 1 : 0));

    const chosenTops = sortByVersatility(tops).slice(0, numTops);
    const chosenBots = sortedBots.slice(0, numBots);
    const chosenShoes = sortByVersatility(shoes).slice(0, numShoes);
    const chosenThirds = (cl === "frio" || cl === "misto") && thirds.length ? [sortByVersatility(thirds)[0]] : [];
    const chosenAccs = accs.slice(0, 2);

    const allPack = [...chosenTops, ...chosenBots, ...chosenShoes, ...chosenThirds, ...chosenAccs];
    $("packOut").innerHTML = allPack.length ? `
      <div class="box">
        <h3 style="margin-top:0">Lista enxuta para ${days} dia(s) (${allPack.length} itens)</h3>
        <p class="mut">${chosenTops.length} parte(s) de cima · ${chosenBots.length} parte(s) de baixo · ${chosenShoes.length} calçado(s)${chosenThirds.length ? " · 1 terceira peça" : ""}</p>
        <div class="grid" style="margin-top:10px">${allPack.map(p => `<div class="card item"><img src="${p.imagem_url}"><div class="f"><b>${p.nome}</b><span class="mut">${lab(p.categoria)}</span></div></div>`).join("")}</div>
      </div>
    ` : `<p class="mut">Cadastre suas peças primeiro na aba Peças.</p>`;
  };
}

/* ---------- INICIALIZAÇÃO ---------- */
(async () => {
  dbh = await openDB();
  P = await localAll("pecas");
  FAV = await localAll("favs");
  const meta = await localAll("meta");
  const b = meta.find(x => x.id === "base_img");
  if (b) BASE_IMG = b.data;
  loadSettings();
  renderPecas();
  renderBaseImg();
  renderFavs();
})();
