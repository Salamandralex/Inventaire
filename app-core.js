var DEFAULT_FIREBASE_URL = "https://inventaire-4a481-default-rtdb.europe-west1.firebasedatabase.app";
var DB_URL_STORAGE_KEY = "grocery_firebase_url_v16";
var CACHE_KEY = "grocery_inventory_v16";

var FIREBASE_URL = (localStorage.getItem(DB_URL_STORAGE_KEY) || DEFAULT_FIREBASE_URL).replace(/\/+$/, "");
var inventory = [];
var currentFilter = "all";
var activeStream = null;
var scanTimer = null;
var scannedCode = "";
var productImg = "";
var dateType = "DLC";
var editingItemId = null;
var matchedTemplate = null;
var isWriting = false;

try {
  inventory = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
} catch (e) {
  inventory = [];
}

function getTodayIso() {
  var d = new Date();
  var yyyy = d.getFullYear();
  var mm = ("0" + (d.getMonth() + 1)).slice(-2);
  var dd = ("0" + d.getDate()).slice(-2);
  return yyyy + "-" + mm + "-" + dd;
}

function addDaysToIso(baseIso, days) {
  var base = baseIso ? new Date(baseIso + "T00:00:00") : new Date();
  base.setDate(base.getDate() + days);
  var yyyy = base.getFullYear();
  var mm = ("0" + (base.getMonth() + 1)).slice(-2);
  var dd = ("0" + base.getDate()).slice(-2);
  return yyyy + "-" + mm + "-" + dd;
}

function formatFrDate(iso) {
  if (!iso) return "";
  var p = iso.split("-");
  return p.length === 3 ? (p[2] + "/" + p[1] + "/" + p[0]) : iso;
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
            var item = data[k];
            if (item.packSize && item.packSize > 1 && item.quantity === 1 && !item.unitMode) {
              item.quantity = item.packSize;
              item.unitMode = true;
              writeItem(item);
            }
            list.push(item);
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

function getDays(iso) {
  var t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00") - t) / 86400000);
}

function getEffectiveDays(it) {
  var d = getDays(it.expiryDate);
  if (it.openedDate && it.openedExpiryDate) {
    var dOpen = getDays(it.openedExpiryDate);
    if (dOpen < d) return dOpen;
  }
  return d;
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
