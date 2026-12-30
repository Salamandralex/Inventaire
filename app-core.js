var DEFAULT_FIREBASE_URL = "https://inventaire-4a481-default-rtdb.europe-west1.firebasedatabase.app";
var DB_URL_STORAGE_KEY = "inventaire_firebase_url";
var FIREBASE_API_KEY_STORAGE = "inventaire_firebase_api_key";
var FIREBASE_REFRESH_TOKEN_STORAGE = "inventaire_firebase_refresh_token";
var FIREBASE_ID_TOKEN_STORAGE = "inventaire_firebase_id_token";
var FIREBASE_TOKEN_EXPIRY_STORAGE = "inventaire_firebase_token_expiry";
var FIREBASE_EMAIL_STORAGE = "inventaire_firebase_email";
var FIREBASE_PASSWORD_STORAGE = "inventaire_firebase_password";
var CACHE_KEY = "inventaire_courses_cache";
var SHOPPING_CACHE_KEY = "inventaire_shopping_cache";
var RECIPES_CACHE_KEY = "inventaire_recipes_cache";
var DRIVES_KEY = "inventaire_enabled_drives";

/* Clés Multi-IA & réglages */
var GROQ_KEY_STORAGE = "inventaire_groq_key";
var GEMINI_KEY_STORAGE = "inventaire_gemini_key";
var OPENROUTER_KEY_STORAGE = "inventaire_openrouter_key";
var AI_MODE_STORAGE = "inventaire_ai_mode";
var AI_ENABLED_STORAGE = "inventaire_ai_enabled";

var FIREBASE_URL = (localStorage.getItem(DB_URL_STORAGE_KEY) || DEFAULT_FIREBASE_URL).replace(/\/+$/, "");

var CATEGORIES = [
  { id: "frais", label: "Frais", icon: "🧈" },
  { id: "laitages", label: "Laitages", icon: "🥛" },
  { id: "fromages", label: "Fromages", icon: "🧀" },
  { id: "desserts", label: "Desserts", icon: "🍮" },
  { id: "viande", label: "Viande", icon: "🥩" },
  { id: "charcuterie", label: "Charcuterie", icon: "🥓" },
  { id: "poisson", label: "Poisson", icon: "🐟" },
  { id: "legumes", label: "Légumes", icon: "🥦" },
  { id: "fruits", label: "Fruits", icon: "🍎" },
  { id: "traiteur", label: "Traiteur", icon: "🥗" },
  { id: "surgeles", label: "Surgelés", icon: "❄️" },
  { id: "boulangerie", label: "Boulangerie", icon: "🥖" },
  { id: "sale", label: "Ép. salée", icon: "🍝" },
  { id: "sucre", label: "Ép. sucrée", icon: "🍪" },
  { id: "snacks", label: "Apéro", icon: "🍿" },
  { id: "boissons", label: "Boissons", icon: "🥤" },
  { id: "bebe", label: "Bébé", icon: "🍼" },
  { id: "maison", label: "Maison", icon: "🧴" },
  { id: "autre", label: "Autres", icon: "📦" }
];

var DRIVES = [
  { id: "auchan", label: "Auchan", url: function(q) { return "https://www.auchan.fr/recherche?text=" + encodeURIComponent(q); } },
  { id: "carrefour", label: "Carrefour", url: function(q) { return "https://www.carrefour.fr/s?q=" + encodeURIComponent(q); } },
  { id: "leclerc", label: "Leclerc", url: function(q) { return "https://www.e.leclerc/recherche?q=" + encodeURIComponent(q); } },
  { id: "intermarche", label: "Intermarché", url: function(q) { return "https://www.intermarche.com/recherche/" + encodeURIComponent(q); } },
  { id: "u", label: "Courses U", url: function(q) { return "https://www.coursesu.com/recherche?q=" + encodeURIComponent(q); } },
  { id: "monoprix", label: "Monoprix", url: function(q) { return "https://www.monoprix.fr/courses/search/" + encodeURIComponent(q); } },
  { id: "chronodrive", label: "Chronodrive", url: function(q) { return "https://www.chronodrive.com/recherche/" + encodeURIComponent(q); } },
  { id: "picard", label: "Picard", url: function(q) { return "https://www.picard.fr/recherche?q=" + encodeURIComponent(q); } }
];

var inventory = [];
var shoppingList = [];
var savedRecipes = [];
var enabledDrives = ["auchan", "carrefour", "leclerc"];
var selectedIdeaIngredients = [];
var generatedIdeas = [];

var currentFilter = "all";
var currentCategory = "all";
var currentShoppingCategory = "all";
// Affichage des catégories, choisi séparément par onglet et mémorisé
// sur l'appareil : "rail" = colonne de catégories à gauche (filtre),
// "sections" = articles rangés en sections par catégorie.
var inventoryDisplayMode = (localStorage.getItem("inventaire_display_inventory") === "sections") ? "sections" : "rail";
var shoppingDisplayMode = (localStorage.getItem("inventaire_display_shopping") === "rail") ? "rail" : "sections";
var formCategory = "autre";
var dateType = "DLC";
var scannedCode = "";
var productImg = "";
var editingItemId = null;
var matchedTemplate = null;
var formOpenedEntries = [];
var activeStream = null;
var scanTimer = null;
var isWriting = false;

try {
  var cached = localStorage.getItem(CACHE_KEY);
  if (cached) inventory = JSON.parse(cached) || [];
} catch (e) {}

try {
  var cachedShop = localStorage.getItem(SHOPPING_CACHE_KEY);
  if (cachedShop) shoppingList = JSON.parse(cachedShop) || [];
} catch (e) {}

try {
  var cachedRec = localStorage.getItem(RECIPES_CACHE_KEY);
  if (cachedRec) savedRecipes = JSON.parse(cachedRec) || [];
} catch (e) {}

try {
  var cachedDrives = localStorage.getItem(DRIVES_KEY);
  if (cachedDrives) {
    var parsedDrives = JSON.parse(cachedDrives);
    if (Array.isArray(parsedDrives)) enabledDrives = parsedDrives;
  }
} catch (e) {}

function getAiEnabledProviders() {
  try {
    var raw = localStorage.getItem(AI_ENABLED_STORAGE);
    if (raw) {
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch (e) {}
  return ["groq", "gemini", "openrouter"];
}

function getCategoryObj(id) {
  for (var i = 0; i < CATEGORIES.length; i++) {
    if (CATEGORIES[i].id === id) return CATEGORIES[i];
  }
  return CATEGORIES[CATEGORIES.length - 1];
}

function detectCategoryFromOff(tags) {
  if (!tags || !tags.length) return "autre";
  var joined = tags.join(" ").toLowerCase();
  if (/baby|bebe|infant|lait-infantile|petit-pot|couche/.test(joined)) return "bebe";
  if (/frozen|surgel|glace|ice-cream|icecream/.test(joined)) return "surgeles";
  if (/dessert|pudding|flan|mousse|tiramisu|creme-dessert|compote|liègeois|liegeois/.test(joined)) return "desserts";
  if (/cheese|fromag|camembert|brie|emmental|comte|cheddar|mozzarella|feta|roquefort|chevre/.test(joined)) return "fromages";
  if (/dairy|laitier|yogurt|yaourt|milk|lait|butter|beurre|cream|creme|egg|oeuf|fromage-blanc|skyr/.test(joined)) return "laitages";
  if (/fish|poisson|seafood|crustace|shrimp|crevette|salmon|saumon|tuna|thon|sardine|mackerel|maquereau|mussel|moule/.test(joined)) return "poisson";
  if (/charcut|cold-cut|cured-meat|cooked-ham|dried-sausage|salami|chorizo|mortadella|prosciutto|coppa|bresaola|pancetta|guanciale|jambon|hams?\b|sausage|sauciss|saucisson|bacon|lardon|rillette|liver-pate|pate-en-croute|terrine|andouille|boudin|merguez|chipolata|knack|frankfurter|hot-dog|pepperoni|nduja|sobrasada|fuet|longaniza/.test(joined)) return "charcuterie";
  if (/meat|viande|poultry|volaille|beef|boeuf|pork|porc|chicken|poulet|turkey|dinde|lamb|agneau|duck|canard|steak/.test(joined)) return "viande";
  if (/traiteur|prepared|plat-prepare|salad|salade|taboule|houmous|quiche|pizza-fraiche/.test(joined)) return "traiteur";
  if (/^frais$|fresh|refrigerat|chilled/.test(joined)) return "frais";
  if (/vegetable|legume|tomato|tomate|potato|pomme-de-terre|onion|oignon|carrot|carotte|courgette|haricot|brocoli/.test(joined)) return "legumes";
  if (/fruit|pomme|banane|orange|fraise|poire|raisin|citron|mangue|ananas/.test(joined)) return "fruits";
  if (/beverage|boisson|water|eau|juice|jus|soda|coffee|cafe|tea|the|wine|vin|beer|biere|drink/.test(joined)) return "boissons";
  if (/bread|pain|bakery|boulanger|brioche|viennois|baguette|toast|rusk|biscotte/.test(joined)) return "boulangerie";
  if (/appetizer|aperitif|apero|snack|chips|crisp|nuts|noix|peanut|cacahuete|cracker|salty-snack|popcorn/.test(joined)) return "snacks";
  if (/sweet|sucre|biscuit|cookie|chocolate|chocolat|cake|gateau|candy|bonbon|jam|confiture|cereal|honey|miel|spread|pate-a-tartiner/.test(joined)) return "sucre";
  if (/pasta|pates|rice|riz|sauce|conserve|canned|soup|soupe|flour|farine|leguminous|lentil|lentille|condiment|oil|huile|vinegar|vinaigre|mustard|moutarde|spice|epice/.test(joined)) return "sale";
  if (/hygiene|maison|soap|savon|shamp|clean|nettoy|detergent|lessive|paper|papier|toilet/.test(joined)) return "maison";
  return "autre";
}

function normalizeCategory(raw) {
  if (!raw) return "autre";
  var s = String(raw).toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim();

  for (var i = 0; i < CATEGORIES.length; i++) {
    if (CATEGORIES[i].id === s) return s;
  }

  if (s === "charcuteries" || s === "cold_cuts" || s === "cured_meats") return "charcuterie";
  if (s === "cremerie" || s === "frais_cremerie") return "laitages";
  if (s === "viandes" || s === "viandes_poissons") return "viande";
  if (s === "poissons") return "poisson";
  if (s === "fruits_legumes") return "legumes";
  if (s === "epicerie_salee" || s === "epicerie") return "sale";
  if (s === "epicerie_sucree") return "sucre";
  if (s === "aperitif") return "snacks";
  if (s === "hygiene_maison") return "maison";

  return detectCategoryFromOff([s]);
}

function setSyncStatus(state, titleText) {
  var icon = document.getElementById("syncLinkIcon");
  var wrap = document.getElementById("syncIconWrap");
  if (!icon) return;
  if (state === "ok") icon.setAttribute("class", "w-3.5 h-3.5 text-emerald-300");
  else if (state === "busy") icon.setAttribute("class", "w-3.5 h-3.5 text-amber-300 animate-pulse");
  else icon.setAttribute("class", "w-3.5 h-3.5 text-red-400");
  if (wrap && titleText) wrap.title = titleText;
}

function getTodayIso() {
  return new Date().toISOString().split("T")[0];
}

function addDaysToIso(iso, days) {
  var d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + (days || 0));
  return d.toISOString().split("T")[0];
}

function getDays(iso) {
  var t = new Date(); t.setHours(0, 0, 0, 0);
  var e = new Date(iso + "T00:00:00");
  return Math.round((e - t) / 86400000);
}

function formatFrDate(iso) {
  if (!iso) return "";
  var p = iso.split("-");
  return (p.length === 3) ? (p[2] + "/" + p[1] + "/" + p[0]) : iso;
}

function normalizeItem(it) {
  if (!Array.isArray(it.openedEntries)) {
    it.openedEntries = [];
    if (it.openedDate) {
      it.openedEntries.push({
        id: "leg_" + (it.id || Date.now()),
        openedDate: it.openedDate,
        keepDays: it.keepDays || 0
      });
    }
  }
  it.category = normalizeCategory(it.category);
  return it;
}

function getEntryEffectiveLimit(item, entry) {
  var exp = item.expiryDate;
  if (entry.keepDays && entry.keepDays > 0 && entry.openedDate) {
    var keepIso = addDaysToIso(entry.openedDate, entry.keepDays);
    return (keepIso < exp) ? keepIso : exp;
  }
  return exp;
}

function getItemEffectiveDays(item) {
  var minD = getDays(item.expiryDate);
  var entries = item.openedEntries || [];
  for (var i = 0; i < entries.length; i++) {
    var lim = getEntryEffectiveLimit(item, entries[i]);
    var d = getDays(lim);
    if (d < minD) minD = d;
  }
  return minD;
}

/* ====== AUTHENTIFICATION FIREBASE (REST) ====== */
function getFirebaseApiKey() {
  return (localStorage.getItem(FIREBASE_API_KEY_STORAGE) || "").trim();
}

function saveFirebaseSession(data) {
  if (data.idToken) localStorage.setItem(FIREBASE_ID_TOKEN_STORAGE, data.idToken);
  if (data.refreshToken) localStorage.setItem(FIREBASE_REFRESH_TOKEN_STORAGE, data.refreshToken);
  if (data.email) localStorage.setItem(FIREBASE_EMAIL_STORAGE, data.email);
  var expiresIn = parseInt(data.expiresIn || "3600", 10);
  localStorage.setItem(FIREBASE_TOKEN_EXPIRY_STORAGE, String(Date.now() + expiresIn * 1000));
}

function clearFirebaseSession() {
  localStorage.removeItem(FIREBASE_ID_TOKEN_STORAGE);
  localStorage.removeItem(FIREBASE_REFRESH_TOKEN_STORAGE);
  localStorage.removeItem(FIREBASE_TOKEN_EXPIRY_STORAGE);
}

function showFirebaseLogin(message) {
  var overlay = document.getElementById("firebaseLoginOverlay");
  if (!overlay) return;
  overlay.classList.remove("hidden");
  var apiKeyInput = document.getElementById("loginApiKey");
  if (apiKeyInput && !apiKeyInput.value) apiKeyInput.value = getFirebaseApiKey();
  var emailInput = document.getElementById("loginEmail");
  if (emailInput && !emailInput.value) emailInput.value = localStorage.getItem(FIREBASE_EMAIL_STORAGE) || "";
  var errorEl = document.getElementById("loginError");
  if (errorEl) errorEl.textContent = message || "";
}

function hasSavedFirebaseCredentials() {
  return !!(getFirebaseApiKey()
    && (localStorage.getItem(FIREBASE_EMAIL_STORAGE) || "").trim()
    && localStorage.getItem(FIREBASE_PASSWORD_STORAGE));
}

function hideFirebaseLogin() {
  var overlay = document.getElementById("firebaseLoginOverlay");
  if (overlay) overlay.classList.add("hidden");
}

var firebaseRefreshPromise = null;
function refreshFirebaseToken() {
  var apiKey = getFirebaseApiKey();
  var refreshToken = localStorage.getItem(FIREBASE_REFRESH_TOKEN_STORAGE) || "";
  if (!apiKey || !refreshToken) return Promise.reject(new Error("Connexion Firebase requise"));
  if (firebaseRefreshPromise) return firebaseRefreshPromise;
  firebaseRefreshPromise = fetch("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(refreshToken)
  }).then(function(r) {
    return r.json().then(function(data) {
      if (!r.ok) throw new Error((data.error && data.error.message) || ("HTTP " + r.status));
      saveFirebaseSession({
        idToken: data.id_token,
        refreshToken: data.refresh_token,
        expiresIn: data.expires_in
      });
      return data.id_token;
    });
  }).catch(function(err) {
    clearFirebaseSession();
    throw err;
  }).finally(function() { firebaseRefreshPromise = null; });
  return firebaseRefreshPromise;
}

function ensureFirebaseToken() {
  var idToken = localStorage.getItem(FIREBASE_ID_TOKEN_STORAGE) || "";
  var expiry = parseInt(localStorage.getItem(FIREBASE_TOKEN_EXPIRY_STORAGE) || "0", 10);
  // Marge de 60 secondes avant expiration.
  if (idToken && expiry > Date.now() + 60000) return Promise.resolve(idToken);
  return refreshFirebaseToken();
}

function firebaseFetch(path, options, isRetry) {
  options = options || {};
  function doFetch(token) {
    var sep = path.indexOf("?") === -1 ? "?" : "&";
    return fetch(FIREBASE_URL + path + sep + "auth=" + encodeURIComponent(token), options);
  }
  return ensureFirebaseToken()
    .then(doFetch)
    .then(function(r) {
      if (r.status !== 401 && r.status !== 403) return r;
      if (isRetry) return r;
      // Jeton peut-être expiré/révoqué : renouvellement, sinon reconnexion
      // automatique avec les identifiants des paramètres, puis nouvel essai.
      localStorage.removeItem(FIREBASE_TOKEN_EXPIRY_STORAGE);
      return refreshFirebaseToken()
        .then(doFetch)
        .catch(function() {
          return tryAutoSignInFirebase().then(function(ok) {
            if (!ok) throw new Error("Connexion automatique impossible");
            return firebaseFetch(path, options, true);
          });
        });
    })
    .catch(function(err) {
      if (isRetry) {
        if (!hasSavedFirebaseCredentials()) showFirebaseLogin("Connectez-vous pour synchroniser vos données.");
        throw err;
      }
      // Session absente ou renouvellement refusé : reconnexion automatique
      // avec les identifiants des paramètres avant d'afficher l'écran.
      return tryAutoSignInFirebase().then(function(ok) {
        if (ok) return firebaseFetch(path, options, true);
        if (!hasSavedFirebaseCredentials()) showFirebaseLogin("Connectez-vous pour synchroniser vos données.");
        throw err;
      });
    });
}

function signInFirebase(email, password, apiKey) {
  return fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email, password: password, returnSecureToken: true })
  }).then(function(r) {
    return r.json().then(function(data) {
      if (!r.ok) {
        var code = (data.error && data.error.message) || ("HTTP " + r.status);
        throw new Error(code);
      }
      localStorage.setItem(FIREBASE_API_KEY_STORAGE, apiKey);
      localStorage.setItem(FIREBASE_EMAIL_STORAGE, email);
      localStorage.setItem(FIREBASE_PASSWORD_STORAGE, password);
      saveFirebaseSession(data);
      return data;
    });
  });
}

var firebaseAutoSignInPromise = null;
function tryAutoSignInFirebase() {
  var apiKey = getFirebaseApiKey();
  var email = (localStorage.getItem(FIREBASE_EMAIL_STORAGE) || "").trim();
  var password = localStorage.getItem(FIREBASE_PASSWORD_STORAGE) || "";
  if (!apiKey || !email || !password) return Promise.resolve(false);
  if (!firebaseAutoSignInPromise) {
    firebaseAutoSignInPromise = signInFirebase(email, password, apiKey)
      .then(function() { hideFirebaseLogin(); return true; })
      .catch(function() { return false; })
      .finally(function() { firebaseAutoSignInPromise = null; });
  }
  return firebaseAutoSignInPromise;
}

function initFirebaseAuthUi() {
  var form = document.getElementById("firebaseLoginForm");
  if (!form || form.dataset.bound) return;
  form.dataset.bound = "1";
  form.addEventListener("submit", function(e) {
    e.preventDefault();
    var apiKey = document.getElementById("loginApiKey").value.trim();
    var email = document.getElementById("loginEmail").value.trim();
    var password = document.getElementById("loginPassword").value;
    var errorEl = document.getElementById("loginError");
    var button = document.getElementById("loginSubmit");
    if (!apiKey || !email || !password) {
      errorEl.textContent = "Renseignez la clé API web, l'e-mail et le mot de passe.";
      return;
    }
    button.disabled = true;
    errorEl.textContent = "Connexion...";
    signInFirebase(email, password, apiKey)
      .then(function() {
        document.getElementById("loginPassword").value = "";
        hideFirebaseLogin();
        syncFirebase(true);
      })
      .catch(function(err) {
        errorEl.textContent = "Connexion refusée (" + err.message + "). Vérifiez l'e-mail, le mot de passe et la clé API web.";
      })
      .finally(function() { button.disabled = false; });
  });
}


function syncFirebase(showBusy) {
  if (!getFirebaseApiKey() || !localStorage.getItem(FIREBASE_REFRESH_TOKEN_STORAGE)) {
    setSyncStatus("busy", "Connexion automatique...");
    tryAutoSignInFirebase().then(function(ok) {
      if (ok) syncFirebase(showBusy);
      else if (hasSavedFirebaseCredentials()) {
        // Échec passager probable (réseau) : on réessaiera au prochain
        // cycle de synchronisation, sans afficher l'écran de connexion.
        setSyncStatus("err", "Reconnexion automatique en attente...");
      } else {
        setSyncStatus("err", "Connexion Firebase requise");
        showFirebaseLogin("Connectez-vous pour synchroniser vos données.");
      }
    });
    return;
  }
  if (showBusy) setSyncStatus("busy", "Synchronisation...");
  var p1 = firebaseFetch("/inventaire.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function(data) {
      var list = [];
      if (data && typeof data === "object") {
        for (var k in data) {
          if (data[k] && typeof data[k] === "object") {
            data[k].id = k;
            list.push(normalizeItem(data[k]));
          }
        }
      }
      inventory = list;
      hideFirebaseLogin();
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
      if (typeof renderInventory === "function") renderInventory();
    });

  var p2 = firebaseFetch("/courses.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
      var sList = [];
      if (data && typeof data === "object") {
        for (var k in data) {
          if (data[k] && typeof data[k] === "object") {
            data[k].id = k;
            sList.push(data[k]);
          }
        }
      }
      shoppingList = sList;
      localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList));
      if (typeof renderShoppingList === "function") renderShoppingList();
    });

  var p3 = firebaseFetch("/recipes.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
      var rList = [];
      if (data && typeof data === "object") {
        for (var k in data) {
          if (data[k] && typeof data[k] === "object") {
            data[k].id = k;
            rList.push(data[k]);
          }
        }
      }
      savedRecipes = rList;
      localStorage.setItem(RECIPES_CACHE_KEY, JSON.stringify(savedRecipes));
      if (typeof renderSavedRecipes === "function") renderSavedRecipes();
    });

  var p4 = firebaseFetch("/settings/ai.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(ai) {
      if (ai && typeof ai === "object") {
        if (typeof ai.groqKey === "string") {
          if (ai.groqKey) localStorage.setItem(GROQ_KEY_STORAGE, ai.groqKey);
          else localStorage.removeItem(GROQ_KEY_STORAGE);
        }
        if (typeof ai.geminiKey === "string") {
          if (ai.geminiKey) localStorage.setItem(GEMINI_KEY_STORAGE, ai.geminiKey);
          else localStorage.removeItem(GEMINI_KEY_STORAGE);
        }
        if (typeof ai.openRouterKey === "string") {
          if (ai.openRouterKey) localStorage.setItem(OPENROUTER_KEY_STORAGE, ai.openRouterKey);
          else localStorage.removeItem(OPENROUTER_KEY_STORAGE);
        }
        if (ai.mode === "race" || ai.mode === "cascade") {
          localStorage.setItem(AI_MODE_STORAGE, ai.mode);
        }
        if (Array.isArray(ai.enabled)) {
          localStorage.setItem(AI_ENABLED_STORAGE, JSON.stringify(ai.enabled));
        }
      }
    })
    .catch(function() { /* Ne bloque jamais la lecture de l'inventaire */ });

  Promise.all([p1, p2, p3, p4])
    .then(function() { setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); });
}

function writeAiSettings(aiConfig) {
  isWriting = true;
  setSyncStatus("busy", "Sauvegarde clés IA...");
  return firebaseFetch("/settings/ai.json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(aiConfig)
  })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function writeItem(item) {
  isWriting = true;
  setSyncStatus("busy", "Envoi...");
  firebaseFetch("/inventaire/" + encodeURIComponent(item.id) + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item)
  })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function deleteItem(id) {
  isWriting = true;
  setSyncStatus("busy", "Suppression...");
  firebaseFetch("/inventaire/" + encodeURIComponent(id) + ".json", { method: "DELETE" })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function writeShoppingItem(item) {
  isWriting = true;
  setSyncStatus("busy", "Envoi...");
  firebaseFetch("/courses/" + encodeURIComponent(item.id) + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item)
  })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function deleteShoppingItem(id) {
  isWriting = true;
  setSyncStatus("busy", "Suppression...");
  firebaseFetch("/courses/" + encodeURIComponent(id) + ".json", { method: "DELETE" })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function writeSavedRecipe(rec) {
  isWriting = true;
  setSyncStatus("busy", "Envoi...");
  firebaseFetch("/recipes/" + encodeURIComponent(rec.id) + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rec)
  })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function deleteSavedRecipe(id) {
  isWriting = true;
  setSyncStatus("busy", "Suppression...");
  firebaseFetch("/recipes/" + encodeURIComponent(id) + ".json", { method: "DELETE" })
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); setSyncStatus("ok", "Synchronisé"); })
    .catch(function(err) { setSyncStatus("err", "Erreur: " + err.message); })
    .finally(function() { isWriting = false; });
}

function findMatchesByBarcode(code) {
  var c = String(code || "").trim();
  if (!c) return [];
  return inventory
    .filter(function(it) { return it.barcode && String(it.barcode).trim() === c; })
    .map(normalizeItem)
    .sort(function(a, b) { return new Date(a.expiryDate) - new Date(b.expiryDate); });
}

/* ====== MOTEUR MULTI-IA (GROQ / GEMINI / OPENROUTER) ====== */
function callGroqProvider(prompt, key) {
  var url = "https://api.groq.com/openai/v1/chat/completions";
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + key
    },
    body: JSON.stringify({
      model: "llama-3.1-8b-instant",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7
    })
  })
  .then(function(r) {
    return r.json().then(function(data) {
      if (!r.ok) throw new Error("Groq: " + ((data.error && data.error.message) || ("HTTP " + r.status)));
      var txt = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
      if (!txt) throw new Error("Groq: réponse vide.");
      return txt;
    });
  });
}

function callGeminiProvider(prompt, key) {
  var url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(key);
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7 }
    })
  })
  .then(function(r) {
    return r.json().then(function(data) {
      if (!r.ok) throw new Error("Gemini: " + ((data.error && data.error.message) || ("HTTP " + r.status)));
      var txt = "";
      try { txt = data.candidates[0].content.parts[0].text; } catch (e) {}
      if (!txt) throw new Error("Gemini: réponse vide.");
      return txt;
    });
  });
}

function callOpenRouterProvider(prompt, key) {
  var url = "https://openrouter.ai/api/v1/chat/completions";
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + key
    },
    body: JSON.stringify({
      model: "openrouter/free",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7
    })
  })
  .then(function(r) {
    return r.json().then(function(data) {
      if (!r.ok) throw new Error("OpenRouter: " + ((data.error && data.error.message) || ("HTTP " + r.status)));
      var txt = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
      if (!txt) throw new Error("OpenRouter: réponse vide.");
      return txt;
    });
  });
}

function callGeminiApi(prompt) {
  var mode = localStorage.getItem(AI_MODE_STORAGE) || "cascade";
  var enabled = getAiEnabledProviders();
  var groqKey = (localStorage.getItem(GROQ_KEY_STORAGE) || "").trim();
  var geminiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
  var openRouterKey = (localStorage.getItem(OPENROUTER_KEY_STORAGE) || "").trim();

  var candidates = [];
  if (enabled.indexOf("groq") !== -1 && groqKey) {
    candidates.push({ name: "Groq", fn: function() { return callGroqProvider(prompt, groqKey); } });
  }
  if (enabled.indexOf("gemini") !== -1 && geminiKey) {
    candidates.push({ name: "Gemini", fn: function() { return callGeminiProvider(prompt, geminiKey); } });
  }
  if (enabled.indexOf("openrouter") !== -1 && openRouterKey) {
    candidates.push({ name: "OpenRouter", fn: function() { return callOpenRouterProvider(prompt, openRouterKey); } });
  }

  if (candidates.length === 0) {
    return Promise.reject(new Error("Aucune clé IA active. Configurez Groq, Gemini ou OpenRouter dans les Paramètres (⚙️)."));
  }

  if (mode === "race" && candidates.length > 1) {
    return new Promise(function(resolve, reject) {
      var settled = false;
      var errors = [];
      candidates.forEach(function(c) {
        c.fn()
          .then(function(res) {
            if (!settled) { settled = true; resolve(res); }
          })
          .catch(function(err) {
            errors.push(err.message);
            if (!settled && errors.length === candidates.length) {
              reject(new Error("Toutes les IA ont échoué (" + errors.join(" | ") + ")"));
            }
          });
      });
    });
  }

  var idx = 0;
  var cascadeErrors = [];
  function tryNext() {
    if (idx >= candidates.length) {
      return Promise.reject(new Error("Toutes les IA ont échoué (" + cascadeErrors.join(" | ") + ")"));
    }
    var cur = candidates[idx++];
    return cur.fn().catch(function(err) {
      cascadeErrors.push(err.message);
      return tryNext();
    });
  }
  return tryNext();
}
