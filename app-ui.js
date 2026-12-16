function stopCamera() {
  if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  if (activeStream) {
    activeStream.getTracks().forEach(function(t) { t.stop(); });
    activeStream = null;
  }
}

function switchView(id) {
  stopCamera();
  var views = ["viewInventory", "viewScanBarcode", "viewExistingMatch", "viewConfirm", "viewSettings"];
  for (var i = 0; i < views.length; i++) {
    var el = document.getElementById(views[i]);
    if (el) el.classList.add("hidden");
  }
  var target = document.getElementById(id);
  if (target) target.classList.remove("hidden");
  document.getElementById("fabGroup").style.display = (id === "viewInventory") ? "flex" : "none";
}

function openSettingsView() {
  switchView("viewSettings");
  document.getElementById("settingDbUrl").value = FIREBASE_URL;
}

function saveSettingsUrl() {
  var raw = document.getElementById("settingDbUrl").value.trim().replace(/\/+$/, "");
  if (!raw || raw.indexOf("https://") !== 0) {
    return alert("Veuillez saisir une URL valide commençant par https://");
  }
  FIREBASE_URL = raw;
  localStorage.setItem(DB_URL_STORAGE_KEY, FIREBASE_URL);
  inventory = [];
  localStorage.removeItem(CACHE_KEY);
  switchView("viewInventory");
  renderInventory();
  syncFirebase(true);
}

function resetSettingsUrl() {
  document.getElementById("settingDbUrl").value = DEFAULT_FIREBASE_URL;
  saveSettingsUrl();
}

function getFormTotalUnits() {
  var packs = Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1);
  var perPack = Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
  return packs * perPack;
}

function updateOpenedKeepPreview() {
  var exp = document.getElementById("confirmOpenedExpiry").value;
  var prev = document.getElementById("openedKeepPreview");
  if (!exp) {
    prev.textContent = "Aucune limite fixée";
    return;
  }
  var d = getDays(exp);
  var suffix = d < 0 ? ("périmé " + Math.abs(d) + "j") : (d === 0 ? "aujourd'hui" : ("dans " + d + " j"));
  prev.textContent = "À finir avant le " + formatFrDate(exp) + " (" + suffix + ")";
}

function setOpenedUI(isOpened, openedDate, openedQty, openedExpiryDate) {
  var cb = document.getElementById("confirmOpened");
  var box = document.getElementById("openedDetailsBox");
  var dateInp = document.getElementById("confirmOpenedDate");
  var qtyInp = document.getElementById("confirmOpenedQty");
  var expInp = document.getElementById("confirmOpenedExpiry");

  cb.checked = !!isOpened;
  if (isOpened) {
    box.classList.remove("hidden");
    dateInp.value = openedDate || getTodayIso();
    var maxUnits = getFormTotalUnits();
    var q = Math.min(maxUnits, Math.max(1, parseInt(openedQty, 10) || 1));
    qtyInp.value = q;
    expInp.value = openedExpiryDate || "";
    updateOpenedKeepPreview();
  } else {
    box.classList.add("hidden");
    dateInp.value = "";
    qtyInp.value = 1;
    expInp.value = "";
  }
}

function adjustMatchOpened(id, deltaQty, keepDays) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === id) {
      var it = inventory[i];
      var maxQ = Math.max(1, parseInt(it.quantity, 10) || 1);
      if (deltaQty === 0) {
        it.openedDate = "";
        it.openedQty = 0;
        it.openedExpiryDate = "";
      } else {
        if (!it.openedDate) it.openedDate = getTodayIso();
        var cur = parseInt(it.openedQty, 10) || 0;
        var next = cur + deltaQty;
        if (next <= 0) {
          it.openedDate = "";
          it.openedQty = 0;
          it.openedExpiryDate = "";
        } else {
          it.openedQty = Math.min(maxQ, next);
          if (keepDays) {
            it.openedExpiryDate = addDaysToIso(it.openedDate, keepDays);
          }
        }
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
      renderInventory();
      writeItem(it);
      break;
    }
  }
}

function updatePackPreview() {
  var packs = Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1);
  var perPack = Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
  var lblOuter = document.getElementById("lblOuterQty");
  var lblPack = document.getElementById("lblPackSize");
  var preview = document.getElementById("totalUnitsPreview");

  lblOuter.textContent = (perPack > 1) ? "Nombre de packs" : "Quantité d'articles";
  if (lblPack) lblPack.textContent = "Unités / pack";

  var total = packs * perPack;
  if (perPack > 1) {
    preview.textContent = "Total : " + total + " unités (" + packs + " pack" + (packs > 1 ? "s" : "") + " de " + perPack + ")";
  } else {
    preview.textContent = "Total : " + total + (total > 1 ? " unités" : " unité");
  }

  var openQtyInp = document.getElementById("confirmOpenedQty");
  if (openQtyInp && parseInt(openQtyInp.value, 10) > total) {
    openQtyInp.value = total;
  }
}

function startManualAdd() {
  editingItemId = null;
  matchedTemplate = null;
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
  setOpenedUI(false, "", 1, "");
  updatePackPreview();
  setDateType("DLC");
  setRelDate(4, 0, true);
  setTimeout(function() { document.getElementById("confirmName").focus(); }, 100);
}

function startScan() {
  editingItemId = null;
  matchedTemplate = null;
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
  scannedCode = String(code).trim();

  var matches = findMatchesByBarcode(scannedCode);
  if (matches.length > 0) {
    matchedTemplate = matches[0];
    productImg = matchedTemplate.image || "";
    showExistingMatchView(matches);
    return;
  }

  matchedTemplate = null;
  openNewProductFormFromApi(scannedCode);
}

function showExistingMatchView(matches) {
  switchView("viewExistingMatch");
  var ref = matches[0];
  var img = document.getElementById("matchProductImg");
  if (ref.image) {
    img.src = ref.image;
    img.classList.remove("hidden");
  } else {
    img.classList.add("hidden");
  }
  document.getElementById("matchProductName").textContent = ref.name;
  document.getElementById("matchProductBrand").textContent = ref.brand || "Sans marque";
  document.getElementById("matchProductCode").textContent = "Code EAN : " + scannedCode;
  refreshExistingMatchView();
}

function refreshExistingMatchView() {
  var matches = findMatchesByBarcode(scannedCode);
  var listEl = document.getElementById("existingLotsList");
  if (matches.length === 0) {
    listEl.innerHTML = '<div class="p-3 rounded-xl bg-amber-50 text-amber-800 text-xs font-medium text-center">Plus aucun lot en stock pour cet article.</div>';
    return;
  }

  var html = "";
  for (var i = 0; i < matches.length; i++) {
    var it = matches[i];
    var d = getDays(it.expiryDate);
    var dt = formatFrDate(it.expiryDate);
    var badge = "bg-emerald-100 text-emerald-800";
    var label = "Dans " + d + " j";
    if (d < 0) { badge = "bg-red-900 text-white"; label = "Périmé (" + Math.abs(d) + " j)"; }
    else if (d === 0) { badge = "bg-red-600 text-white"; label = "Aujourd'hui !"; }
    else if (d <= 3) { badge = "bg-red-100 text-red-800"; }
    else if (d <= 7) { badge = "bg-amber-100 text-amber-800"; }

    var isPack = (it.packSize && it.packSize > 1);
    var unitLabel = it.quantity + (it.quantity > 1 ? " unités" : " unité");
    var packDetail = isPack ? (" • pack de " + it.packSize) : "";
    var oQty = it.openedDate ? Math.max(1, parseInt(it.openedQty, 10) || 1) : 0;

    var openedSection = '';
    if (it.openedDate) {
      var keepTxt = it.openedExpiryDate ? (' • À finir av. <strong>' + formatFrDate(it.openedExpiryDate) + '</strong>') : '';
      openedSection =
        '<div class="p-2.5 rounded-lg bg-amber-100/90 border border-amber-300 space-y-2">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-[11px] font-bold text-amber-950">Entamé : ' + oQty + '/' + it.quantity + ' (le ' + formatFrDate(it.openedDate) + ')' + keepTxt + '</span>' +
            '<button type="button" data-action="matchOpenStep" data-id="' + it.id + '" data-val="0" class="text-[11px] underline text-amber-900 font-semibold">Tout fermer</button>' +
          '</div>' +
          '<div class="flex items-center justify-between gap-1.5 flex-wrap">' +
            '<div class="flex items-center gap-1">' +
              '<span class="text-[10px] font-bold text-amber-900 mr-1">Qté entamée :</span>' +
              '<button type="button" data-action="matchOpenStep" data-id="' + it.id + '" data-val="-1" class="w-6 h-6 rounded bg-white border border-amber-300 font-bold text-xs text-amber-950">-</button>' +
              '<span class="text-xs font-extrabold w-5 text-center text-amber-950">' + oQty + '</span>' +
              '<button type="button" data-action="matchOpenStep" data-id="' + it.id + '" data-val="1" class="w-6 h-6 rounded bg-white border border-amber-300 font-bold text-xs text-amber-950">+</button>' +
            '</div>' +
            '<div class="flex items-center gap-1">' +
              '<span class="text-[10px] font-semibold text-amber-900">Garde :</span>' +
              '<button type="button" data-action="matchOpenKeep" data-id="' + it.id + '" data-days="3" class="px-2 py-1 rounded bg-white border border-amber-300 text-[10px] font-bold text-amber-950">+3j</button>' +
              '<button type="button" data-action="matchOpenKeep" data-id="' + it.id + '" data-days="7" class="px-2 py-1 rounded bg-white border border-amber-300 text-[10px] font-bold text-amber-950">+1sem</button>' +
              '<button type="button" data-action="matchOpenKeep" data-id="' + it.id + '" data-days="14" class="px-2 py-1 rounded bg-white border border-amber-300 text-[10px] font-bold text-amber-950">+2sem</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else {
      openedSection =
        '<div class="p-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">' +
          '<span class="text-[11px] font-semibold text-amber-900">Ouvrir un article :</span>' +
          '<div class="flex items-center gap-1">' +
            '<button type="button" data-action="matchOpenKeep" data-id="' + it.id + '" data-days="0" class="px-2.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold shadow-sm">Entamer (1)</button>' +
            '<button type="button" data-action="matchOpenKeep" data-id="' + it.id + '" data-days="3" class="px-2 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-[11px] font-bold">+3j</button>' +
            '<button type="button" data-action="matchOpenKeep" data-id="' + it.id + '" data-days="7" class="px-2 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-[11px] font-bold">+1sem</button>' +
          '</div>' +
        '</div>';
    }

    var addPackBtn = isPack
      ? '<button type="button" data-action="matchQty" data-id="' + it.id + '" data-val="' + it.packSize + '" class="py-2 px-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold active:scale-95">+1 pack</button>'
      : '';

    html +=
      '<div class="p-3 rounded-xl border ' + (it.openedDate ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200 bg-slate-50/70') + ' space-y-2.5">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<div class="flex items-center gap-1.5 flex-wrap">' +
            '<span class="text-[11px] font-bold px-2 py-0.5 rounded-md ' + badge + '">' + label + '</span>' +
            '<span class="text-xs text-slate-700">' + it.dateType + ' : <strong>' + dt + '</strong></span>' +
          '</div>' +
          '<span class="text-xs font-extrabold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200">' + unitLabel + packDetail + '</span>' +
        '</div>' +
        openedSection +
        '<div class="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-200/70">' +
          '<button type="button" data-action="matchQty" data-id="' + it.id + '" data-val="-1" class="flex-1 py-2 px-2 rounded-lg bg-red-600 text-white text-xs font-bold shadow-sm active:scale-95">-1 du stock</button>' +
          '<button type="button" data-action="matchQty" data-id="' + it.id + '" data-val="1" class="flex-1 py-2 px-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold active:scale-95">+1 au stock</button>' +
          addPackBtn +
        '</div>' +
      '</div>';
  }
  listEl.innerHTML = html;
}

function openNewLotFromMatch() {
  if (!matchedTemplate) return openNewProductFormFromApi(scannedCode);
  editingItemId = null;
  productImg = matchedTemplate.image || "";
  switchView("viewConfirm");

  var img = document.getElementById("confirmProductImg");
  if (productImg) { img.src = productImg; img.classList.remove("hidden"); }
  else { img.classList.add("hidden"); }

  document.getElementById("formHeading").textContent = "Nouveau lot (nouvelle date)";
  document.getElementById("productFetchStatus").textContent = "Article reconnu (" + scannedCode + ") — Saisissez la date";
  document.getElementById("confirmName").value = matchedTemplate.name || "";
  document.getElementById("confirmBrand").value = matchedTemplate.brand || "";
  document.getElementById("confirmQty").value = 1;
  document.getElementById("confirmPackSize").value = matchedTemplate.packSize || 1;
  setOpenedUI(false, "", 1, "");
  updatePackPreview();

  setDateType(matchedTemplate.dateType || "DLC");
  setRelDate(7, 0, true);
  setTimeout(function() { document.getElementById("quickDay").focus(); }, 100);
}

function openNewProductFormFromApi(code) {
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
  setOpenedUI(false, "", 1, "");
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

  var pSize = Math.max(1, parseInt(target.packSize, 10) || 1);
  var totalUnits = Math.max(1, parseInt(target.quantity, 10) || 1);
  var packCount = (pSize > 1) ? Math.max(1, Math.ceil(totalUnits / pSize)) : totalUnits;

  document.getElementById("formHeading").textContent = "Modifier l'article";
  document.getElementById("productFetchStatus").textContent = scannedCode ? ("Code EAN : " + scannedCode) : "Article sans code-barres";
  document.getElementById("confirmName").value = target.name || "";
  document.getElementById("confirmBrand").value = target.brand || "";
  document.getElementById("confirmQty").value = packCount;
  document.getElementById("confirmPackSize").value = pSize;
  updatePackPreview();
  setOpenedUI(!!target.openedDate, target.openedDate || "", target.openedQty || 1, target.openedExpiryDate || "");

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
  var totalUnits = qtyVal * packVal;

  var isOpened = document.getElementById("confirmOpened").checked;
  var openedVal = isOpened ? (document.getElementById("confirmOpenedDate").value || getTodayIso()) : "";
  var openedQtyVal = isOpened ? Math.min(totalUnits, Math.max(1, parseInt(document.getElementById("confirmOpenedQty").value, 10) || 1)) : 0;
  var openedExpVal = isOpened ? (document.getElementById("confirmOpenedExpiry").value || "") : "";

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
    expiryDate: exp,
    openedDate: openedVal,
    openedQty: openedQtyVal,
    openedExpiryDate: openedExpVal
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
  matchedTemplate = null;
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
        if (inventory[i].openedDate && inventory[i].openedQty > next) {
          inventory[i].openedQty = next;
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
        renderInventory();
        writeItem(inventory[i]);
      }
      break;
    }
  }
}

function renderInventory() {
  var container = document.getElementById("productList");
  var q = document.getElementById("searchInput").value.toLowerCase().trim();

  var sorted = inventory.slice().sort(function(a, b) {
    var aUrgent = getEffectiveDays(a) <= 3;
    var bUrgent = getEffectiveDays(b) <= 3;
    var aOpen = !!a.openedDate;
    var bOpen = !!b.openedDate;
    var aPriority = (aUrgent || aOpen) ? 0 : 1;
    var bPriority = (bUrgent || bOpen) ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return getEffectiveDays(a) - getEffectiveDays(b);
  });

  var urgents = 0;
  var openedCount = 0;
  for (var i = 0; i < sorted.length; i++) {
    if (getEffectiveDays(sorted[i]) <= 3) urgents++;
    if (sorted[i].openedDate) openedCount++;
  }
  var banner = document.getElementById("alertBanner");
  if (urgents > 0 || openedCount > 0) {
    banner.classList.remove("hidden");
    var parts = [];
    if (urgents > 0) parts.push(urgents + " urgent(s) ≤ 3j");
    if (openedCount > 0) parts.push(openedCount + " entamé(s)");
    document.getElementById("alertBannerText").textContent = "À consommer : " + parts.join(" • ");
  } else {
    banner.classList.add("hidden");
  }

  var filtered = sorted.filter(function(item) {
    var d = getEffectiveDays(item);
    if (currentFilter === "opened" && !item.openedDate) return false;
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
    var d = getEffectiveDays(it);
    var dt = formatFrDate(it.expiryDate);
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
    var packBadge = isPack ? '<span class="text-[11px] text-emerald-700 font-semibold">(Pack de ' + it.packSize + ')</span>' : '';

    var openedBadge = '';
    if (it.openedDate) {
      var oQty = Math.max(1, parseInt(it.openedQty, 10) || 1);
      var qtyPrefix = (oQty > 1 || it.quantity > 1) ? (oQty + ' entamé' + (oQty > 1 ? 's' : '') + ' le ') : 'Entamé le ';
      var keepSuffix = it.openedExpiryDate ? (' (av. ' + formatFrDate(it.openedExpiryDate).slice(0, 5) + ')') : '';
      openedBadge = '<span class="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-500 text-white">' + qtyPrefix + formatFrDate(it.openedDate) + keepSuffix + '</span>';
    }

    var cardStyle = it.openedDate
      ? 'bg-amber-50/50 p-3 rounded-2xl border-2 border-amber-400 shadow-sm flex items-center justify-between gap-2'
      : 'bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2';

    var controlsHtml = isPack
      ? '<div class="flex flex-col items-end gap-1 shrink-0">' +
          '<div class="flex items-center gap-1">' +
            '<span class="text-[10px] text-slate-500 font-medium mr-0.5">Unités</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-1" class="w-6 h-6 rounded bg-slate-100 font-bold text-xs">-</button>' +
            '<span class="text-xs font-bold w-6 text-center">' + it.quantity + '</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="1" class="w-6 h-6 rounded bg-slate-100 font-bold text-xs">+</button>' +
          '</div>' +
          '<div class="flex items-center gap-1">' +
            '<span class="text-[10px] text-emerald-700 font-medium mr-0.5">Packs</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-' + it.packSize + '" class="w-6 h-6 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">-</button>' +
            '<span class="text-xs font-bold w-6 text-center text-emerald-800">' + packsLeft + '</span>' +
            '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="' + it.packSize + '" class="w-6 h-6 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">+</button>' +
          '</div>' +
        '</div>'
      : '<div class="flex items-center gap-1 shrink-0">' +
          '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-1" class="w-7 h-7 rounded-lg bg-slate-100 font-bold">-</button>' +
          '<span class="text-xs font-bold w-6 text-center">' + it.quantity + '</span>' +
          '<button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="1" class="w-7 h-7 rounded-lg bg-slate-100 font-bold">+</button>' +
        '</div>';

    html += '<div class="' + cardStyle + '">' +
      '<div data-action="edit" data-id="' + it.id + '" class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer active:opacity-75">' +
        imgTag +
        '<div class="min-w-0 flex-1">' +
          '<div class="font-bold text-sm truncate text-slate-900 underline decoration-slate-300 underline-offset-2">' + it.name + '</div>' +
          '<div class="flex items-center gap-1.5 flex-wrap">' +
            (it.brand ? '<span class="text-xs text-slate-500 truncate">' + it.brand + '</span>' : '') +
            packBadge +
          '</div>' +
          '<div class="flex items-center gap-1.5 mt-1.5 flex-wrap">' +
            openedBadge +
            '<span class="text-[11px] font-bold px-2 py-0.5 rounded-md ' + badge + '">' + label + '</span>' +
            '<span class="text-xs text-slate-600">' + it.dateType + ' : <strong>' + dt + '</strong></span>' +
          '</div>' +
        '</div>' +
      '</div>' +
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
  else if (act === "openSettings") openSettingsView();
  else if (act === "saveSettings") saveSettingsUrl();
  else if (act === "resetDbUrl") resetSettingsUrl();
  else if (act === "manualAdd") startManualAdd();
  else if (act === "scan") startScan();
  else if (act === "home") switchView("viewInventory");
  else if (act === "manualCode") onBarcode(document.getElementById("manualBarcodeInput").value.trim());
  else if (act === "newLotFromMatch") openNewLotFromMatch();
  else if (act === "matchOpenStep") {
    adjustMatchOpened(btn.getAttribute("data-id"), parseInt(btn.getAttribute("data-val"), 10), 0);
    refreshExistingMatchView();
  }
  else if (act === "matchOpenKeep") {
    var days = parseInt(btn.getAttribute("data-days"), 10);
    var id = btn.getAttribute("data-id");
    var existing = inventory.filter(function(x) { return x.id === id; })[0];
    var delta = (existing && existing.openedDate) ? 0 : 1;
    if (existing && existing.openedDate) {
      existing.openedExpiryDate = days > 0 ? addDaysToIso(existing.openedDate, days) : "";
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory));
      renderInventory();
      writeItem(existing);
    } else {
      adjustMatchOpened(id, delta || 1, days);
    }
    refreshExistingMatchView();
  }
  else if (act === "matchQty") {
    updateCardQty(btn.getAttribute("data-id"), parseInt(btn.getAttribute("data-val"), 10));
    refreshExistingMatchView();
  }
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
    updatePackPreview();
  }
  else if (act === "stepOpenedQty") {
    var oInp = document.getElementById("confirmOpenedQty");
    var maxU = getFormTotalUnits();
    var nextO = (parseInt(oInp.value, 10) || 1) + parseInt(btn.getAttribute("data-val"), 10);
    oInp.value = Math.min(maxU, Math.max(1, nextO));
  }
  else if (act === "openedKeep") {
    var kDays = parseInt(btn.getAttribute("data-days"), 10);
    var baseOpen = document.getElementById("confirmOpenedDate").value || getTodayIso();
    document.getElementById("confirmOpenedDate").value = baseOpen;
    document.getElementById("confirmOpenedExpiry").value = addDaysToIso(baseOpen, kDays);
    updateOpenedKeepPreview();
  }
  else if (act === "clearOpenedExpiry") {
    document.getElementById("confirmOpenedExpiry").value = "";
    updateOpenedKeepPreview();
  }
  else if (act === "cardQty") updateCardQty(btn.getAttribute("data-id"), parseInt(btn.getAttribute("data-val"), 10));
  else if (act === "filter") {
    currentFilter = btn.getAttribute("data-val");
    var chips = document.querySelectorAll(".filter-chip");
    for (var i = 0; i < chips.length; i++) {
      var active = chips[i].getAttribute("data-val") === currentFilter;
      chips[i].className = active
        ? "filter-chip px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-700 text-white shrink-0"
        : "filter-chip px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-slate-300 text-slate-700 shrink-0";
    }
    renderInventory();
  }
});

document.getElementById("confirmOpened").addEventListener("change", function() {
  setOpenedUI(this.checked, this.checked ? getTodayIso() : "", 1, "");
});
document.getElementById("confirmOpenedDate").addEventListener("change", updateOpenedKeepPreview);
document.getElementById("confirmOpenedExpiry").addEventListener("change", updateOpenedKeepPreview);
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
