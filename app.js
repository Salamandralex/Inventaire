var FIREBASE_URL = "https://inventaire-4a481-default-rtdb.europe-west1.firebasedatabase.app";
var CACHE_KEY = "grocery_inventory_v10";
var inventory = [];
var currentFilter = "all";
var activeStream = null;
var scanTimer = null;
var scannedCode = "";
var productImg = "";
var dateType = "DLC";
var editingItemId = null;
var isWriting = false;

try {
  inventory = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
} catch (e) {
  inventory = [];
}

function setStatus(state, text) {
  document.getElementById("syncStatusText").textContent = text;
  var dot = document.getElementById("syncDot");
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
      renderInventory();
      var now = new Date();
      var h = ("0" + now.getHours()).slice(-2) + ":" + ("0" + now.getMinutes()).slice(-2) + ":" + ("0" + now.getSeconds()).slice(-2);
      document.getElementById("btnDbLabel").textContent = "Connecté";
      setStatus("ok", "Synchronisé (" + h + ")");
    })
    .catch(function(err) {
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

function stopCamera() {
  if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  if (activeStream) {
    activeStream.getTracks().forEach(function(t) { t.stop(); });
    activeStream = null;
  }
}

function switchView(id) {
  stopCamera();
  document.getElementById("viewInventory").classList.add("hidden");
  document.getElementById("viewScanBarcode").classList.add("hidden");
  document.getElementById("viewConfirm").classList.add("hidden");
  document.getElementById(id).classList.remove("hidden");
  document.getElementById("fabGroup").style.display = (id === "viewInventory") ? "flex" : "none";
}

function updatePackPreview() {
  var q = Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1);
  var p = Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
  var lblOuter = document.getElementById("lblOuterQty");
  var preview = document.getElementById("totalUnitsPreview");

  if (editingItemId) {
    lblOuter.textContent = "Unités en stock";
    var packs = (p > 1) ? (" (" + (q / p).toFixed(1).replace(".0", "") + " pack" + (q > p ? "s" : "") + ")") : "";
    preview.textContent = "Stock : " + q + (q > 1 ? " unités" : " unité") + packs;
  } else {
    lblOuter.textContent = (p > 1) ? "Nombre de packs" : "Quantité d'articles";
    var total = q * p;
    preview.textContent = "Total : " + total + (total > 1 ? " unités" : " unité");
  }
}

function startManualAdd() {
  editingItemId = null;
  scannedCode = "";
  productImg = "";
  switchView("viewConfirm");
  document.getElementById("confirmProductImg").classList.add("hidden");
  document.getElementById("formHeading").textContent = "Nouvel article (sans code-barres)";
  document.getElementById("productFetchStatus").textContent = "Vrac, fruits & légumes, boucherie...";
  document.getElementById("confirmName").value = "";
  document.getElementById("confirmBrand").value = "";
  document.getElementById("confirmQty").value = 1;
  document.getElementById("confirmPackSize").value = 1;
  updatePackPreview();
  setDateType("DLC");
  setRelDate(4, 0, true);
  setTimeout(function() { document.getElementById("confirmName").focus(); }, 100);
}

function startScan() {
  editingItemId = null;
  switchView("viewScanBarcode");
  document.getElementById("manualBarcodeInput").value = "";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.getElementById("barcodeHint").textContent = "Caméra non accessible. Saisissez le code EAN ci-dessous.";
    return;
  }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
    .then(function(stream) {
      activeStream = stream;
      var video = document.getElementById("videoBarcode");
      video.srcObject = stream;
      if ("BarcodeDetector" in window) {
        var detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        scanTimer = setInterval(function() {
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            detector.detect(video).then(function(codes) {
              if (codes.length > 0 && codes[0].rawValue) onBarcode(codes[0].rawValue);
            }).catch(function() {});
          }
        }, 350);
      } else {
        document.getElementById("barcodeHint").textContent = "Saisissez le code EAN manuellement ci-dessous.";
      }
    })
    .catch(function() {
      document.getElementById("barcodeHint").textContent = "Accès caméra refusé. Saisissez le code EAN ci-dessous.";
    });
}

function onBarcode(code) {
  if (!code) return;
  editingItemId = null;
  scannedCode = code;
  productImg = "";
  switchView("viewConfirm");
  var img = document.getElementById("confirmProductImg");
  img.classList.add("hidden");
  document.getElementById("formHeading").textContent = "Nouvel article";
  document.getElementById("productFetchStatus").textContent = "Recherche " + code + "...";
  document.getElementById("confirmName").value = "Produit (" + code + ")";
  document.getElementById("confirmBrand").value = "";
  document.getElementById("confirmQty").value = 1;
  document.getElementById("confirmPackSize").value = 1;
  updatePackPreview();
  setDateType("DLC");
  setRelDate(7, 0, true);

  fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.status === 1 && data.product) {
        document.getElementById("confirmName").value = data.product.product_name_fr || data.product.product_name || "Produit (" + code + ")";
        document.getElementById("confirmBrand").value = data.product.brands || "";
        document.getElementById("productFetchStatus").textContent = "Produit reconnu (" + code + ")";
        var url = data.product.image_front_small_url || data.product.image_front_url || "";
        if (url) { productImg = url; img.src = url; img.classList.remove("hidden"); }
      } else {
        document.getElementById("productFetchStatus").textContent = "Code " + code + " inconnu";
      }
    })
    .catch(function() {});
}

function openEditItem(id) {
  var target = null;
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === id) { target = inventory[i]; break; }
  }
  if (!target) return;

  editingItemId = target.id;
  scannedCode = target.barcode || "";
  productImg = target.image || "";

  switchView("viewConfirm");
  var img = document.getElementById("confirmProductImg");
  if (productImg) { img.src = productImg; img.classList.remove("hidden"); }
  else { img.classList.add("hidden"); }

  document.getElementById("formHeading").textContent = "Modifier l'article";
  document.getElementById("productFetchStatus").textContent = scannedCode ? ("Code EAN : " + scannedCode) : "Article sans code-barres";
  document.getElementById("confirmName").value = target.name || "";
  document.getElementById("confirmBrand").value = target.brand || "";
  document.getElementById("confirmQty").value = target.quantity || 1;
  document.getElementById("confirmPackSize").value = target.packSize || 1;
  updatePackPreview();

  setDateType(target.dateType || "DLC");
  document.getElementById("confirmExpiry").value = target.expiryDate;
  syncQuick(target.expiryDate, false);
}

function setDateType(t) {
  dateType = t;
  document.getElementById("btnTypeDLC").className = (t === "DLC")
    ? "py-2 rounded-lg text-xs font-bold border-2 border-emerald-700 bg-emerald-50 text-emerald-900"
    : "py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-600";
  document.getElementById("btnTypeDLUO").className = (t === "DLUO")
    ? "py-2 rounded-lg text-xs font-bold border-2 border-emerald-700 bg-emerald-50 text-emerald-900"
    : "py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-600";
}

function setRelDate(days, months, clear) {
  var d = new Date();
  if (months) d.setMonth(d.getMonth() + months);
  if (days) d.setDate(d.getDate() + days);
  var iso = d.toISOString().split("T")[0];
  document.getElementById("confirmExpiry").value = iso;
  syncQuick(iso, clear);
}

function syncQuick(iso, clear) {
  if (!iso) return;
  var p = iso.split("-");
  document.getElementById("formattedPreview").textContent = p[2] + "/" + p[1] + "/" + p[0];
  document.getElementById("quickDay").value = clear ? "" : p[2];
  document.getElementById("quickMonth").value = clear ? "" : p[1];
  document.getElementById("quickYear").value = p[0].slice(2);
}

function saveProduct() {
  var nameVal = document.getElementById("confirmName").value.trim();
  if (!nameVal) {
    document.getElementById("confirmName").focus();
    return alert("Veuillez saisir le nom du produit.");
  }
  var exp = document.getElementById("confirmExpiry").value;
  if (!exp) return alert("Veuillez indiquer une date.");

  var qtyVal = Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1);
  var packVal = Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
  var totalUnits = editingItemId ? qtyVal : (qtyVal * packVal);

  var item = {
    id: editingItemId ? editingItemId : Date.now().toString(),
    barcode: scannedCode,
    name: nameVal,
    brand: document.getElementById("confirmBrand").value.trim(),
    image: productImg,
    dateType: dateType,
    packSize: packVal,
    unitMode: true,
    quantity: totalUnits,
    expiryDate: exp
  };

  if (editingItemId) {
    for (var i = 0; i < inventory.length; i++) {
      if (inventory[i].id === editingItemId) {
        inventory[i] = item;
        break;
      }
    }
  } else {
    inventory.push(item);
  }

  editingItemId = null;
  localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
  switchView("viewInventory");
  renderInventory();
  writeItem(item);
}

function updateCardQty(id, delta) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === id) {
      var next = (inventory[i].quantity || 1) + delta;
      if (next <= 0) {
        inventory.splice(i, 1);
        localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
        renderInventory();
        deleteItem(id);
      } else {
        inventory[i].quantity = next;
        inventory[i].unitMode = true;
        localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
        renderInventory();
        writeItem(inventory[i]);
      }
      break;
    }
  }
}

function getDays(iso) {
  var t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00") - t) / 86400000);
}

function renderInventory() {
  var container = document.getElementById("productList");
  var q = document.getElementById("searchInput").value.toLowerCase().trim();
  var sorted = inventory.slice().sort(function(a, b) {
    return a.expiryDate.localeCompare(b.expiryDate);
  });

  var urgents = 0;
  for (var i = 0; i < sorted.length; i++) {
    if (getDays(sorted[i].expiryDate) <= 3) urgents++;
  }
  var banner = document.getElementById("alertBanner");
  if (urgents > 0) {
    banner.classList.remove("hidden");
    document.getElementById("alertBannerText").textContent = urgents + " article(s) périmé(s) ou ≤ 3 jours !";
  } else {
    banner.classList.add("hidden");
  }

  var filtered = sorted.filter(function(item) {
    var d = getDays(item.expiryDate);
    if (currentFilter === "urgent" && d > 3) return false;
    if (currentFilter === "DLC" && item.dateType !== "DLC") return false;
    if (currentFilter === "DLUO" && item.dateType !== "DLUO") return false;
    if (q && item.name.toLowerCase().indexOf(q) === -1 && (item.brand || "").toLowerCase().indexOf(q) === -1) return false;
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div class="text-center py-12 text-slate-500 text-sm">Aucun article à afficher.</div>';
    return;
  }

  var html = "";
  for (var j = 0; j < filtered.length; j++) {
    var it = filtered[j];
    var d = getDays(it.expiryDate);
    var dt = new Date(it.expiryDate + "T00:00:00").toLocaleDateString("fr-FR");
    var badge = "bg-emerald-100 text-emerald-800";
    var label = "Dans " + d + " j";
    if (d < 0) { badge = "bg-red-900 text-white"; label = "Périmé (" + Math.abs(d) + " j)"; }
    else if (d === 0) { badge = "bg-red-600 text-white"; label = "Aujourd'hui !"; }
    else if (d <= 3) { badge = "bg-red-100 text-red-800"; }
    else if (d <= 7) { badge = "bg-amber-100 text-amber-800"; }

    var fallbackLabel = it.barcode ? "EAN" : "VRAC";
    var imgTag = it.image
      ? '<img src="' + it.image + '" class="w-12 h-12 rounded-xl object-contain bg-slate-50 border shrink-0" />'
      : '<div class="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center text-[11px] font-bold shrink-0">' + fallbackLabel + '</div>';

    var isPack = (it.packSize && it.packSize > 1);
    var packsLeft = isPack ? Math.ceil(it.quantity / it.packSize) : it.quantity;
    var packBadge = isPack
      ? '<span class="text-[11px] text-emerald-700 font-semibold">(Pack de ' + it.packSize + ')</span>'
      : '';

    var controlsHtml = '';
    if (isPack) {
      controlsHtml =
        '<div class="flex flex-col items-end gap-1 shrink-0">' +
          '<div class="flex items-center gap-1">' +
            '<span class="text-[10px] text-slate-500 font-medium mr-0.5">Unités</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-1" class="w-6 h-6 rounded bg-slate-100 font-bold text-xs active:bg-slate-200">-</button>' +
            '<span class="text-xs font-bold w-6 text-center">' + it.quantity + '</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="1" class="w-6 h-6 rounded bg-slate-100 font-bold text-xs active:bg-slate-200">+</button>' +
          '</div>' +
          '<div class="flex items-center gap-1">' +
            '<span class="text-[10px] text-emerald-700 font-medium mr-0.5">Packs</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-' + it.packSize + '" class="w-6 h-6 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs active:bg-emerald-100">-</button>' +
            '<span class="text-xs font-bold w-6 text-center text-emerald-800">' + packsLeft + '</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="' + it.packSize + '" class="w-6 h-6 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs active:bg-emerald-100">+</button>' +
          '</div>' +
        '</div>';
    } else {
      controlsHtml =
        '<div class="flex items-center gap-1 shrink-0">' +
          '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-1" class="w-7 h-7 rounded-lg bg-slate-100 font-bold">-</button>' +
          '<span class="text-xs font-bold w-6 text-center">' + it.quantity + '</span>' +
          '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="1" class="w-7 h-7 rounded-lg bg-slate-100 font-bold">+</button>' +
        '</div>';
    }

    html += '<div class="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">' +
      imgTag +
      '<div class="min-w-0 flex-1">' +
        '<div class="font-bold text-sm truncate">' + it.name + '</div>' +
        '<div class="flex items-center gap-1.5 flex-wrap">' +
          (it.brand ? '<span class="text-xs text-slate-500 truncate">' + it.brand + '</span>' : '') +
          packBadge +
        '</div>' +
        '<div class="flex items-center gap-1.5 mt-1.5 flex-wrap">' +
          '<span class="text-[11px] font-bold px-2 py-0.5 rounded-md ' + badge + '">' + label + '</span>' +
          '<span class="text-xs text-slate-600">' + it.dateType + ' : <strong>' + dt + '</strong></span>' +
        '</div>' +
      '</div>' +
      '<button type="button" data-action="edit" data-id="' + it.id + '" title="Modifier" class="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">' +
        '<svg class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>' +
      '</button>' +
      controlsHtml +
    '</div>';
  }
  container.innerHTML = html;
}

document.addEventListener("click", function(e) {
  var btn = e.target.closest("[data-action]");
  if (!btn) return;
  var act = btn.getAttribute("data-action");
  if (act === "sync") syncFirebase(true);
  else if (act === "manualAdd") startManualAdd();
  else if (act === "scan") startScan();
  else if (act === "home") switchView("viewInventory");
  else if (act === "manualCode") onBarcode(document.getElementById("manualBarcodeInput").value.trim());
  else if (act === "save") saveProduct();
  else if (act === "edit") openEditItem(btn.getAttribute("data-id"));
  else if (act === "dateType") setDateType(btn.getAttribute("data-val"));
  else if (act === "relDate") setRelDate(parseInt(btn.getAttribute("data-days"), 10), parseInt(btn.getAttribute("data-months"), 10), false);
  else if (act === "stepNum") {
    var inp = document.getElementById(btn.getAttribute("data-target"));
    inp.value = Math.max(1, (parseInt(inp.value, 10) || 1) + parseInt(btn.getAttribute("data-val"), 10));
    updatePackPreview();
  }
  else if (act === "setPack") {
    var packVal = parseInt(btn.getAttribute("data-val"), 10) || 1;
    document.getElementById("confirmPackSize").value = packVal;
    if (editingItemId) {
      var curQ = parseInt(document.getElementById("confirmQty").value, 10) || 1;
      if (curQ === 1 && packVal > 1) {
        document.getElementById("confirmQty").value = packVal;
      }
    }
    updatePackPreview();
  }
  else if (act === "cardQty") updateCardQty(btn.getAttribute("data-id"), parseInt(btn.getAttribute("data-val"), 10));
  else if (act === "filter") {
    currentFilter = btn.getAttribute("data-val");
    var chips = document.querySelectorAll(".filter-chip");
    for (var i = 0; i < chips.length; i++) {
      var active = chips[i].getAttribute("data-val") === currentFilter;
      chips[i].className = active
        ? "filter-chip px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-700 text-white"
        : "filter-chip px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-slate-300 text-slate-700";
    }
    renderInventory();
  }
});

document.getElementById("searchInput").addEventListener("input", renderInventory);
document.getElementById("confirmQty").addEventListener("input", updatePackPreview);
document.getElementById("confirmPackSize").addEventListener("input", updatePackPreview);
document.getElementById("confirmExpiry").addEventListener("change", function() { syncQuick(this.value, false); });

function onQuickInput(el, nextId) {
  el.value = el.value.replace(/\D/g, "");
  if (el.value.length === 2 && nextId) document.getElementById(nextId).focus();
  var dd = ("0" + document.getElementById("quickDay").value).slice(-2);
  var mm = ("0" + document.getElementById("quickMonth").value).slice(-2);
  var yy = document.getElementById("quickYear").value;
  if (document.getElementById("quickDay").value.length >= 1 && document.getElementById("quickMonth").value.length >= 1 && yy.length === 2) {
    var iso = "20" + yy + "-" + mm + "-" + dd;
    document.getElementById("confirmExpiry").value = iso;
    document.getElementById("formattedPreview").textContent = dd + "/" + mm + "/20" + yy;
  }
}

document.getElementById("quickDay").addEventListener("input", function() { onQuickInput(this, "quickMonth"); });
document.getElementById("quickMonth").addEventListener("input", function() { onQuickInput(this, "quickYear"); });
document.getElementById("quickYear").addEventListener("input", function() { onQuickInput(this, null); });

renderInventory();
syncFirebase(true);
setInterval(function() { if (!isWriting) syncFirebase(false); }, 5000);
