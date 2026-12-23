var DEFAULT_FIREBASE_URL = "https://inventaire-4a481-default-rtdb.europe-west1.firebasedatabase.app";
var DB_URL_STORAGE_KEY = "grocery_firebase_url_v17";
var CACHE_KEY = "grocery_inventory_v17";

var CATEGORIES = [
  { id: "frais",    label: "Frais",       icon: "🥛" },
  { id: "viande",   label: "Viande",      icon: "🥩" },
  { id: "fruits",   label: "Fruits/Lég.", icon: "🥦" },
  { id: "surgeles", label: "Surgelés",    icon: "❄️" },
  { id: "epicerie", label: "Épicerie",    icon: "🥫" },
  { id: "boissons", label: "Boissons",    icon: "🥤" },
  { id: "bebe",     label: "Bébé",        icon: "🍼" },
  { id: "autre",    label: "À classer",   icon: "📦" }
];

var FIREBASE_URL = (localStorage.getItem(DB_URL_STORAGE_KEY) || localStorage.getItem("grocery_firebase_url_v16") || DEFAULT_FIREBASE_URL).replace(/\/+$/, "");
var inventory = [];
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

try {
  inventory = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
} catch (e) {
  inventory = [];
}

function getCategoryObj(catId) {
  for (var i = 0; i < CATEGORIES.length; i++) {
    if (CATEGORIES[i].id === catId) return CATEGORIES[i];
  }
  return CATEGORIES[CATEGORIES.length - 1];
}

function detectCategoryFromOff(tags) {
  if (!tags || !Array.isArray(tags)) return "autre";
  var joined = tags.join(" ").toLowerCase();
  if (/baby|infant|lait-infantile|bebe/.test(joined)) return "bebe";
  if (/frozen|surgele|ice-cream|glace/.test(joined)) return "surgeles";
  if (/meat|poultry|bacon|ham|jambon|chicken|beef|pork|fish|seafood|poisson|saumon|viande|charcuterie/.test(joined)) return "viande";
  if (/yogurt|yaourt|cheese|fromage|cream|creme|butter|beurre|dairy|laitier|dessert|egg|oeuf|fresh|frais|pate/.test(joined)) return "frais";
  if (/fruit|vegetable|legume|salad|salade|tomato|apple|epinard|spinach/.test(joined)) return "fruits";
  if (/beverage|drink|boisson|water|juice|jus|soda|coffee|tea|wine|beer|milk|lait/.test(joined)) return "boissons";
  if (/pasta|rice|cereal|biscuit|chocolate|sauce|conserve|canned|oil|flour|sugar|bread|pain|snack/.test(joined)) return "epicerie";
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
  var el = document.getElementById("syncStatusText");
  var dot = document.getElementById("syncDot");
  if (el) el.textContent = text;
  if (!dot) return;
  if (state === "ok") dot.className = "w-2 h-2 rounded-full bg-green-400 inline-block";
  else if (state === "wait") dot.className = "w-2 h-2 rounded-full bg-sky-300 animate-ping inline-block";
  else dot.className = "w-2 h-2 rounded-full bg-red-400 inline-block";
}

function syncFirebase(manual) {
  if (manual) setStatus("wait", "Synchronisation...");
  fetch(FIREBASE_URL + "/inventaire.json?t=" + Date.now())
    .then(function(res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(function(data) {
      var list = [];
      if (data) {
        for (var k in data) {
          if (data[k]) {
            list.push(normalizeItem(data[k]));
          }
        }
      }
      inventory = list;
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
      if (typeof renderInventory === "function") renderInventory();
      if (typeof refreshExistingMatchView === "function" && !document.getElementById("viewExistingMatch").classList.contains("hidden")) {
        refreshExistingMatchView();
      }
      var now = new Date();
      var h = ("0" + now.getHours()).slice(-2) + ":" + ("0" + now.getMinutes()).slice(-2) + ":" + ("0" + now.getSeconds()).slice(-2);
      var lbl = document.getElementById("btnDbLabel");
      if (lbl) lbl.textContent = "Connecté";
      setStatus("ok", "Synchronisé (" + h + ")");
    })
    .catch(function(err) {
      var lbl = document.getElementById("btnDbLabel");
      if (lbl) lbl.textContent = "Hors-ligne";
      setStatus("err", "Erreur : " + err.message);
    });
}

function writeItem(item) {
  normalizeItem(item);
  isWriting = true;
  setStatus("wait", "Envoi...");
  fetch(FIREBASE_URL + "/inventaire/" + item.id + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item)
  })
    .then(function(res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      setStatus("ok", "Sauvegardé");
    })
    .catch(function(err) {
      setStatus("err", "Échec : " + err.message);
    })
    .finally(function() {
      isWriting = false;
    });
}

function deleteItem(id) {
  isWriting = true;
  fetch(FIREBASE_URL + "/inventaire/" + id + ".json", { method: "DELETE" })
    .then(function() { setStatus("ok", "Supprimé"); })
    .catch(function(err) { setStatus("err", "Erreur : " + err.message); })
    .finally(function() { isWriting = false; });
}

function findMatchesByBarcode(code) {
  var clean = String(code || "").trim();
  if (!clean) return [];
  return inventory.filter(function(it) {
    return String(it.barcode || "").trim() === clean;
  }).sort(function(a, b) {
    return a.expiryDate.localeCompare(b.expiryDate);
  });
}
