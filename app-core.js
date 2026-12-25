var DEFAULT_FIREBASE_URL = "https://inventaire-4a481-default-rtdb.europe-west1.firebasedatabase.app";
var DB_URL_STORAGE_KEY = "grocery_firebase_url_v21";
var CACHE_KEY = "grocery_inventory_v21";
var SHOPPING_CACHE_KEY = "grocery_shopping_v21";
var RECIPES_CACHE_KEY = "grocery_recipes_v21";
var DRIVES_KEY = "grocery_enabled_drives_v21";

// Stockage Multi-IA
var OPENROUTER_KEY_STORAGE = "grocery_openrouter_api_key";
var GROQ_KEY_STORAGE = "grocery_groq_api_key";
var GEMINI_KEY_STORAGE = "grocery_gemini_api_key";
var AI_MODE_STORAGE = "grocery_ai_mode"; // "race" | "cascade"
var AI_ENABLED_STORAGE = "grocery_ai_enabled"; // JSON: ["groq","gemini","openrouter"]

var DRIVES = [
  { id: "carrefour",   label: "Carrefour",   url: function(q) { return "https://www.carrefour.fr/s?q=" + encodeURIComponent(q); } },
  { id: "leclerc",     label: "E.Leclerc",   url: function(q) { return "https://www.leclercdrive.fr/recherche.aspx?TexteRecherche=" + encodeURIComponent(q); } },
  { id: "auchan",      label: "Auchan",      url: function(q) { return "https://www.auchan.fr/recherche?text=" + encodeURIComponent(q); } },
  { id: "intermarche", label: "Intermarché", url: function(q) { return "https://www.intermarche.com/recherche/" + encodeURIComponent(q); } },
  { id: "coursesu",    label: "Courses U",   url: function(q) { return "https://www.coursesu.com/recherche?q=" + encodeURIComponent(q); } },
  { id: "chronodrive", label: "Chronodrive", url: function(q) { return "https://www.chronodrive.com/search?text=" + encodeURIComponent(q); } },
  { id: "monoprix",    label: "Monoprix",    url: function(q) { return "https://courses.monoprix.fr/search?q=" + encodeURIComponent(q); } },
  { id: "picard",      label: "Picard",      url: function(q) { return "https://www.picard.fr/recherche?q=" + encodeURIComponent(q); } }
];

var CATEGORIES = [
  { id: "frais",       label: "Frais",       icon: "🥬" },
  { id: "laitages",    label: "Laitages",    icon: "🥛" },
  { id: "desserts",    label: "Desserts",    icon: "🍮" },
  { id: "fromages",    label: "Fromages",    icon: "🧀" },
  { id: "charcuterie", label: "Charcuterie", icon: "🥓" },
  { id: "viande",      label: "Viande",      icon: "🥩" },
  { id: "poisson",     label: "Poisson",     icon: "🐟" },
  { id: "legumes",     label: "Légumes",     icon: "🥦" },
  { id: "fruits",      label: "Fruits",      icon: "🍎" },
  { id: "traiteur",    label: "Traiteur",    icon: "🥗" },
  { id: "surgeles",    label: "Surgelés",    icon: "❄️" },
  { id: "boulangerie", label: "Boulangerie", icon: "🥖" },
  { id: "sale",        label: "Ép. salée",   icon: "🍝" },
  { id: "sucre",       label: "Ép. sucrée",  icon: "🍪" },
  { id: "snacks",      label: "Apéro",       icon: "🍿" },
  { id: "boissons",    label: "Boissons",    icon: "🥤" },
  { id: "bebe",        label: "Bébé",        icon: "🍼" },
  { id: "maison",      label: "Maison",      icon: "🧼" },
  { id: "autre",       label: "À classer",   icon: "📦" }
];

var FIREBASE_URL = (localStorage.getItem(DB_URL_STORAGE_KEY) || localStorage.getItem("grocery_firebase_url_v20") || DEFAULT_FIREBASE_URL).replace(/\/+$/, "");
var inventory = [];
var shoppingList = [];
var savedRecipes = [];
var generatedIdeas = [];
var selectedIdeaIngredients = [];
var enabledDrives = ["carrefour"];
var currentFilter = "all";
var currentCategory = "all";
var formCategory = "autre";
var activeStream = null;
var scanTimer = null;
var scannedCode = "";
var productImg = "";
var dateType = "DLC";
var editingItemId = null;
var matchedTemplate = null;
var formOpenedEntries = [];
var isWriting = false;

try { inventory = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]"); } catch (e) { inventory = []; }
try { shoppingList = JSON.parse(localStorage.getItem(SHOPPING_CACHE_KEY) || "[]"); } catch (e) { shoppingList = []; }
try { savedRecipes = JSON.parse(localStorage.getItem(RECIPES_CACHE_KEY) || "[]"); } catch (e) { savedRecipes = []; }
try {
  var savedDrives = JSON.parse(localStorage.getItem(DRIVES_KEY) || localStorage.getItem("grocery_enabled_drives_v20") || "null");
  if (Array.isArray(savedDrives) && savedDrives.length > 0) enabledDrives = savedDrives;
} catch (e) {}

function getCategoryObj(catId) {
  for (var i = 0; i < CATEGORIES.length; i++) {
    if (CATEGORIES[i].id === catId) return CATEGORIES[i];
  }
  return CATEGORIES[CATEGORIES.length - 1];
}

function detectCategoryFromOff(tags) {
  if (!tags || !Array.isArray(tags)) return "autre";
  var joined = tags.join(" ").toLowerCase();
  if (/baby|infant|lait-infantile|bebe|bledina|gallia/.test(joined)) return "bebe";
  if (/frozen|surgele|ice-cream|glace|sorbet/.test(joined)) return "surgeles";
  if (/cleaning|detergent|hygiene|soap|savon|shampoo|toothpaste|lessive|maison/.test(joined)) return "maison";
  if (/fish|seafood|poisson|saumon|salmon|thon|tuna|shrimp|crevette|sardine|moule|surimi/.test(joined)) return "poisson";
  if (/charcuterie|bacon|ham|jambon|lardon|saucisson|sausage|saucisse|rillette|pate|terrine|chorizo|salami|mortadelle|rosette|coppa|pancetta|allumette/.test(joined)) return "charcuterie";
  if (/meat|poultry|chicken|poulet|beef|boeuf|pork|porc|dinde|turkey|duck|canard|veal|veau|lamb|agneau|steak|escalope|viande/.test(joined)) return "viande";
  if (/cheese|fromage|camembert|comte|gruyere|emmental|mozzarella|chevre|rocquefort|brie|feta|parmesan|raclette/.test(joined)) return "fromages";
  if (/dessert|liegeois|mousse|flan|tiramisu|creme-dessert|dairy-dessert|riz-au-lait|ile-flottante|profiterole|eclair|tartelette|panna-cotta|pudding/.test(joined)) return "desserts";
  if (/yogurt|yaourt|cream|creme|butter|beurre|dairy|laitier|fromage-blanc|petit-suisse|egg|oeuf|margarine|kefir|skyr/.test(joined)) return "laitages";
  if (/prepared-meal|plat-prepare|quiche|pizza|tarte|feuillet|pasta-dough|pate-a-tarte|sandwich|wrap|taboule|houmous|traiteur|salad-meal/.test(joined)) return "traiteur";
  if (/bread|pain|brioche|croissant|baguette|boulangerie|viennoiserie|biscotte|rusk|pain-de-mie/.test(joined)) return "boulangerie";
  if (/chip|crisp|chips|aperitif|apero|peanut|cacahuete|pistache|nut|cracker|bretzel|popcorn|salty-snack/.test(joined)) return "snacks";
  if (/fruit|apple|pomme|banana|banane|orange|strawberry|fraise|compote|pear|poire|grape|raisin|berry/.test(joined)) return "fruits";
  if (/vegetable|legume|spinach|epinard|tomato|tomate|carrot|carotte|potato|pomme-de-terre|salad|salade|courgette|broccoli|onion|oignon|garlic|ail|mushroom|champignon/.test(joined)) return "legumes";
  if (/fresh|frais|refrigerated|produits-frais|fresh-food|pate-fraiche/.test(joined)) return "frais";
  if (/beverage|drink|boisson|water|eau|juice|jus|soda|cola|coffee|cafe|tea|the|infusion|wine|vin|beer|biere|milk|lait/.test(joined)) return "boissons";
  if (/biscuit|cookie|chocolate|chocolat|cereal|cereale|jam|confiture|honey|miel|sugar|sucre|spread|pate-a-tartiner|cake|gateau|candy|bonbon|sweet/.test(joined)) return "sucre";
  if (/pasta|pate|rice|riz|sauce|conserve|canned|oil|huile|vinegar|vinaigre|flour|farine|salt|sel|spice|epice|soup|soupe|broth|bouillon|mustard|moutarde|mayonnaise|ketchup|legumineuse|lentil|bean|haricot/.test(joined)) return "sale";
  return "autre";
}

function getTodayIso() {
  var d = new Date();
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}

function addDaysToIso(iso, days) {
  var d = new Date((iso || getTodayIso()) + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}

function formatFrDate(iso) {
  if (!iso) return "";
  var p = iso.split("-");
  return p.length === 3 ? (p[2] + "/" + p[1] + "/" + p[0]) : iso;
}

function getDays(iso) {
  var t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00") - t) / 86400000);
}

function normalizeItem(item) {
  if (!item) return item;
  if (item.packSize && item.packSize > 1 && item.quantity === 1 && !item.unitMode) {
    item.quantity = item.packSize;
    item.unitMode = true;
  }
  if (!item.category) item.category = "autre";
  if (!Array.isArray(item.openedEntries)) {
    item.openedEntries = item.openedDate
      ? [{ id: item.id + "_op1", openedDate: item.openedDate, keepDays: 0 }]
      : [];
  }
  if (item.openedEntries.length > (item.quantity || 1)) {
    item.openedEntries = item.openedEntries.slice(0, Math.max(0, item.quantity || 1));
  }
  return item;
}

function getEntryEffectiveLimit(item, entry) {
  var base = item.expiryDate;
  if (entry && entry.keepDays && entry.keepDays > 0) {
    var keepLimit = addDaysToIso(entry.openedDate, entry.keepDays);
    if (!base || keepLimit < base) return keepLimit;
  }
  return base;
}

function getItemEffectiveDays(item) {
  var minD = getDays(item.expiryDate);
  var list = item.openedEntries || [];
  for (var i = 0; i < list.length; i++) {
    var lim = getEntryEffectiveLimit(item, list[i]);
    if (lim) {
      var d = getDays(lim);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

function setStatus(state, text) {
  var icon = document.getElementById("syncLinkIcon");
  var wrap = document.getElementById("syncIconWrap");
  if (wrap && text) wrap.title = text;
  if (!icon) return;
  if (state === "ok") icon.setAttribute("class", "w-3.5 h-3.5 text-green-300");
  else if (state === "wait") icon.setAttribute("class", "w-3.5 h-3.5 text-sky-300 animate-pulse");
  else icon.setAttribute("class", "w-3.5 h-3.5 text-red-400");
}

function syncFirebase(manual) {
  if (manual) setStatus("wait", "Synchronisation...");
  var t = Date.now();
  Promise.all([
    fetch(FIREBASE_URL + "/inventaire.json?t=" + t).then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
    fetch(FIREBASE_URL + "/courses.json?t=" + t).then(function(r) { if (!r.ok) return null; return r.json(); }),
    fetch(FIREBASE_URL + "/recettes.json?t=" + t).then(function(r) { if (!r.ok) return null; return r.json(); })
  ])
    .then(function(results) {
      var invData = results[0];
      var shopData = results[1];
      var recData = results[2];

      var list = [];
      if (invData) { for (var k in invData) { if (invData[k]) list.push(normalizeItem(invData[k])); } }
      inventory = list;
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));

      var sList = [];
      if (shopData) { for (var sk in shopData) { if (shopData[sk]) sList.push(shopData[sk]); } }
      shoppingList = sList;
      localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList));

      var rList = [];
      if (recData) { for (var rk in recData) { if (recData[rk]) rList.push(recData[rk]); } }
      savedRecipes = rList;
      localStorage.setItem(RECIPES_CACHE_KEY, JSON.stringify(savedRecipes));

      if (typeof renderInventory === "function") renderInventory();
      if (typeof renderShoppingList === "function") renderShoppingList();
      if (typeof renderIdeasView === "function" && !document.getElementById("viewIdeas").classList.contains("hidden")) {
        renderIdeasView();
      }
      if (typeof refreshExistingMatchView === "function" && !document.getElementById("viewExistingMatch").classList.contains("hidden")) {
        refreshExistingMatchView();
      }
      var now = new Date();
      var h = ("0" + now.getHours()).slice(-2) + ":" + ("0" + now.getMinutes()).slice(-2) + ":" + ("0" + now.getSeconds()).slice(-2);
      setStatus("ok", "Synchronisé (" + h + ")");
    })
    .catch(function(err) {
      setStatus("err", "Hors-ligne : " + err.message);
    });
}

function writeItem(item) {
  normalizeItem(item);
  isWriting = true;
  setStatus("wait", "Envoi...");
  fetch(FIREBASE_URL + "/inventaire/" + item.id + ".json", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item)
  })
    .then(function(res) { if (!res.ok) throw new Error("HTTP " + res.status); setStatus("ok", "Sauvegardé"); })
    .catch(function(err) { setStatus("err", "Échec : " + err.message); })
    .finally(function() { isWriting = false; });
}

function deleteItem(id) {
  isWriting = true;
  fetch(FIREBASE_URL + "/inventaire/" + id + ".json", { method: "DELETE" })
    .then(function() { setStatus("ok", "Supprimé"); })
    .catch(function(err) { setStatus("err", "Erreur : " + err.message); })
    .finally(function() { isWriting = false; });
}

function writeShoppingItem(item) {
  isWriting = true;
  fetch(FIREBASE_URL + "/courses/" + item.id + ".json", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item)
  }).finally(function() { isWriting = false; });
}

function deleteShoppingItem(id) {
  isWriting = true;
  fetch(FIREBASE_URL + "/courses/" + id + ".json", { method: "DELETE" })
    .finally(function() { isWriting = false; });
}

function writeSavedRecipe(rec) {
  isWriting = true;
  fetch(FIREBASE_URL + "/recettes/" + rec.id + ".json", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rec)
  }).finally(function() { isWriting = false; });
}

function deleteSavedRecipe(id) {
  isWriting = true;
  fetch(FIREBASE_URL + "/recettes/" + id + ".json", { method: "DELETE" })
    .finally(function() { isWriting = false; });
}

function findMatchesByBarcode(code) {
  var clean = String(code || "").trim();
  if (!clean) return [];
  return inventory.filter(function(it) { return String(it.barcode || "").trim() === clean; })
    .sort(function(a, b) { return a.expiryDate.localeCompare(b.expiryDate); });
}

function fetchWithSignal(url, options, externalSignal, timeoutMs) {
  if (typeof AbortController === "undefined") return fetch(url, options);
  var controller = new AbortController();
  var onAbort = function() { controller.abort(); };
  if (externalSignal) {
    if (externalSignal.aborted) { controller.abort(); }
    else { externalSignal.addEventListener("abort", onAbort, { once: true }); }
  }
  var timer = setTimeout(function() { controller.abort(); }, timeoutMs || 25000);
  var opts = Object.assign({}, options, { signal: controller.signal });
  return fetch(url, opts).finally(function() {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onAbort);
  });
}

/* ====== ROUTEUR MULTI-IA : GROQ / GEMINI / OPENROUTER (COURSE OU CASCADE) ====== */
function getAiEnabledProviders() {
  try {
    var saved = JSON.parse(localStorage.getItem(AI_ENABLED_STORAGE) || "null");
    if (Array.isArray(saved)) return saved;
  } catch (e) {}
  var defaults = [];
  if (localStorage.getItem(GROQ_KEY_STORAGE)) defaults.push("groq");
  if (localStorage.getItem(GEMINI_KEY_STORAGE)) defaults.push("gemini");
  if (localStorage.getItem(OPENROUTER_KEY_STORAGE)) defaults.push("openrouter");
  return defaults.length > 0 ? defaults : ["gemini"];
}

function callSingleProvider(providerId, promptText, signal) {
  var sysMsg = "Tu es un assistant cuisine français concis et pratique. Quand on te demande du JSON, réponds uniquement avec du JSON valide sans texte autour ni balises markdown.";

  if (providerId === "groq") {
    var groqKey = localStorage.getItem(GROQ_KEY_STORAGE) || "";
    if (!groqKey) return Promise.reject(new Error("Groq : clé manquante."));
    return fetchWithSignal("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + groqKey
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        temperature: 0.7,
        messages: [
          { role: "system", content: sysMsg },
          { role: "user", content: promptText }
        ]
      })
    }, signal, 20000).then(function(r) {
      return r.json().then(function(data) {
        if (!r.ok || data.error) throw new Error("Groq : " + ((data.error && data.error.message) || ("HTTP " + r.status)));
        var text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : "";
        if (!text) throw new Error("Groq : réponse vide.");
        return text;
      });
    });
  }

  if (providerId === "gemini") {
    var gemKey = localStorage.getItem(GEMINI_KEY_STORAGE) || "";
    if (!gemKey) return Promise.reject(new Error("Gemini : clé manquante."));
    var gemUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(gemKey);
    return fetchWithSignal(gemUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: sysMsg + "\n\n" + promptText }] }],
        generationConfig: { temperature: 0.7 }
      })
    }, signal, 25000).then(function(r) {
      return r.json().then(function(data) {
        if (!r.ok || data.error) throw new Error("Gemini : " + ((data.error && data.error.message) || ("HTTP " + r.status)));
        var text = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0]
          ? data.candidates[0].content.parts[0].text : "";
        if (!text) throw new Error("Gemini : réponse vide.");
        return text;
      });
    });
  }

  if (providerId === "openrouter") {
    var orKey = localStorage.getItem(OPENROUTER_KEY_STORAGE) || "";
    if (!orKey) return Promise.reject(new Error("OpenRouter : clé manquante."));
    return fetchWithSignal("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + orKey,
        "HTTP-Referer": window.location.origin || "https://localhost",
        "X-Title": "Inventaire Courses"
      },
      body: JSON.stringify({
        model: "openrouter/free",
        temperature: 0.7,
        messages: [
          { role: "system", content: sysMsg },
          { role: "user", content: promptText }
        ]
      })
    }, signal, 25000).then(function(r) {
      return r.json().then(function(data) {
        if (!r.ok || data.error) throw new Error("OpenRouter : " + ((data.error && data.error.message) || ("HTTP " + r.status)));
        var text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : "";
        if (!text) throw new Error("OpenRouter : réponse vide.");
        return text;
      });
    }).catch(function(err) {
      throw new Error("OpenRouter : " + (err && err.message ? err.message : "erreur réseau"));
    });
  }

  return Promise.reject(new Error("Fournisseur inconnu : " + providerId));
}

function callGeminiApi(promptText) {
  var order = ["groq", "gemini", "openrouter"];
  var enabled = getAiEnabledProviders();
  var active = order.filter(function(p) {
    if (enabled.indexOf(p) === -1) return false;
    if (p === "groq") return !!(localStorage.getItem(GROQ_KEY_STORAGE) || "");
    if (p === "gemini") return !!(localStorage.getItem(GEMINI_KEY_STORAGE) || "");
    if (p === "openrouter") return !!(localStorage.getItem(OPENROUTER_KEY_STORAGE) || "");
    return false;
  });

  if (active.length === 0) {
    return Promise.reject(new Error("Aucune IA active avec une clé configurée. Allez dans Paramètres."));
  }

  var mode = localStorage.getItem(AI_MODE_STORAGE) || "cascade";

  // Mode Cascade (séquentiel) ou 1 seul fournisseur actif
  if (mode === "cascade" || active.length === 1) {
    var errors = [];
    var chain = Promise.reject();
    active.forEach(function(p) {
      chain = chain.catch(function() {
        return callSingleProvider(p, promptText, null).catch(function(err) {
          errors.push(err && err.name === "AbortError" ? (p + " : délai dépassé") : (err.message || String(err)));
          throw err;
        });
      });
    });
    return chain.catch(function() {
      throw new Error(errors.join(" | "));
    });
  }

  // Mode Course (parallèle, le plus rapide gagne)
  var controllers = [];
  var promises = active.map(function(p) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    controllers.push(ctrl);
    return callSingleProvider(p, promptText, ctrl ? ctrl.signal : null);
  });

  return Promise.any(promises)
    .then(function(winnerText) {
      controllers.forEach(function(c) { if (c) { try { c.abort(); } catch (e) {} } });
      return winnerText;
    })
    .catch(function(aggErr) {
      var msgs = (aggErr && aggErr.errors) ? aggErr.errors.map(function(e) { return e.message || String(e); }) : ["Toutes les IA ont échoué."];
      throw new Error(msgs.join(" | "));
    });
}
