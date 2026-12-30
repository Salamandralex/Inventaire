function stopCamera() {
  if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  if (activeStream) {
    activeStream.getTracks().forEach(function(t) { t.stop(); });
    activeStream = null;
  }
}

function updateTabStyles(activeTab) {
  var tabs = {
    inventory: document.getElementById("tabBtnInventory"),
    ideas: document.getElementById("tabBtnIdeas"),
    shopping: document.getElementById("tabBtnShopping")
  };
  for (var k in tabs) {
    if (!tabs[k]) continue;
    tabs[k].className = (k === activeTab)
      ? "py-2 flex items-center justify-center gap-1 border-b-2 border-white text-white"
      : "py-2 flex items-center justify-center gap-1 border-b-2 border-transparent text-emerald-200";
  }
}

function switchView(id) {
  stopCamera();
  var views = ["viewInventory", "viewIdeas", "viewShopping", "viewScanBarcode", "viewExistingMatch", "viewConfirm", "viewSettings"];
  for (var i = 0; i < views.length; i++) {
    var el = document.getElementById(views[i]);
    if (el) el.classList.add("hidden");
  }
  var target = document.getElementById(id);
  if (target) target.classList.remove("hidden");
  document.getElementById("fabGroup").style.display = (id === "viewInventory") ? "flex" : "none";

  var confirmFab = document.getElementById("confirmFabGroup");
  if (confirmFab) {
    if (id === "viewConfirm") confirmFab.classList.remove("hidden");
    else confirmFab.classList.add("hidden");
  }

  var settingsFab = document.getElementById("settingsFabGroup");
  if (settingsFab) {
    if (id === "viewSettings") settingsFab.classList.remove("hidden");
    else settingsFab.classList.add("hidden");
  }

  var banner = document.getElementById("alertBanner");
  if (banner && id !== "viewInventory") banner.classList.add("hidden");

  if (id === "viewInventory") updateTabStyles("inventory");
  else if (id === "viewIdeas") { updateTabStyles("ideas"); renderIdeasView(); }
  else if (id === "viewShopping") { updateTabStyles("shopping"); renderShoppingList(); }
}

function updateShoppingBadge() {
  var badge = document.getElementById("shoppingCountBadge");
  if (!badge) return;
  var pending = shoppingList.filter(function(x) { return !x.checked; }).length;
  if (pending > 0) {
    badge.textContent = pending;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function promptAddToShopping(item) {
  if (!item || !item.name) return;
  if (confirm("Vous avez terminé \"" + item.name + "\".\nL'ajouter à la liste de courses ?")) {
    addToShoppingList(item.name, item.barcode || "", item.category || "autre", item.brand || "", item.image || "");
  }
}

function addToShoppingList(name, barcode, category, brand, image) {
  var cleanName = String(name || "").trim();
  if (!cleanName) return;
  var newItem = {
    id: Date.now().toString() + "_" + Math.floor(Math.random() * 1000),
    name: cleanName,
    brand: brand || "",
    barcode: barcode || "",
    category: category || "autre",
    image: image || "",
    checked: false
  };
  shoppingList.push(newItem);
  localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList));
  renderShoppingList();
  writeShoppingItem(newItem);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function updateConfirmOffButton() {
  var btn = document.getElementById("btnConfirmOffModal");
  if (!btn) return;
  if (scannedCode && String(scannedCode).trim() !== "") btn.classList.remove("hidden");
  else btn.classList.add("hidden");
}

/* ====== POPUP FICHE PRODUIT (OPEN FOOD FACTS) ====== */
function openProductModal(barcode) {
  var modal = document.getElementById("productModal");
  var titleEl = document.getElementById("modalTitle");
  var contentEl = document.getElementById("modalContent");
  var offLink = document.getElementById("modalOffLink");
  if (!modal || !barcode) return;

  titleEl.textContent = "Chargement...";
  contentEl.innerHTML = '<div class="text-center py-6 text-slate-500">Récupération des infos produit...</div>';
  offLink.href = "https://fr.openfoodfacts.org/produit/" + encodeURIComponent(barcode);
  modal.classList.remove("hidden");

  fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(barcode) + ".json")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.status === 1 && data.product) {
        var p = data.product;
        var name = p.product_name_fr || p.product_name || "Produit";
        var brand = p.brands || "";
        var qty = p.quantity || "";
        var img = p.image_front_small_url || p.image_front_url || "";
        var nutri = p.nutriscore_grade ? String(p.nutriscore_grade).toUpperCase() : "";
        var cats = p.categories ? p.categories.split(",").slice(0, 3).join(", ") : "";

        titleEl.textContent = name;
        var html = "";
        if (img) {
          html += '<div class="flex justify-center"><img src="' + img + '" alt="" class="max-h-40 rounded-xl object-contain border bg-slate-50 p-1" /></div>';
        }
        html += '<div class="space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">';
        if (brand) html += '<div><span class="font-bold text-slate-600">Marque :</span> ' + escapeHtml(brand) + '</div>';
        if (qty) html += '<div><span class="font-bold text-slate-600">Format :</span> ' + escapeHtml(qty) + '</div>';
        if (nutri) html += '<div><span class="font-bold text-slate-600">Nutri-Score :</span> <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">' + escapeHtml(nutri) + '</span></div>';
        if (cats) html += '<div><span class="font-bold text-slate-600">Catégories :</span> ' + escapeHtml(cats) + '</div>';
        html += '<div><span class="font-bold text-slate-600">Code EAN :</span> <span class="font-mono">' + escapeHtml(barcode) + '</span></div>';
        html += '</div>';
        contentEl.innerHTML = html;
      } else {
        titleEl.textContent = "Produit introuvable";
        contentEl.innerHTML = '<div class="text-center py-4 text-slate-500">Aucune fiche trouvée pour le code ' + escapeHtml(barcode) + '.</div>';
      }
    })
    .catch(function() {
      titleEl.textContent = "Erreur";
      contentEl.innerHTML = '<div class="text-center py-4 text-red-600">Impossible de charger la fiche produit.</div>';
    });
}

function closeProductModal() {
  var modal = document.getElementById("productModal");
  if (modal) modal.classList.add("hidden");
}

/* ====== POPUP RECETTE (QUASI PLEINE PAGE + FORMATAGE PROPRE) ====== */
var currentModalRecipe = null;

function formatRecipeDetailsHtml(rawDetails) {
  if (!rawDetails) return '<p class="text-slate-500 text-xs">Aucun détail disponible.</p>';
  var text = String(rawDetails).replace(/```json|```/gi, "").trim();

  var parsed = null;
  if (text.charAt(0) === "{") {
    try { parsed = JSON.parse(text); } catch (e) { parsed = null; }
  }

  if (parsed && typeof parsed === "object") {
    var html = "";
    if (parsed.temps_portions || parsed.temps || parsed.portions) {
      var tp = parsed.temps_portions || [parsed.temps, parsed.portions].filter(Boolean).join(" • ");
      html += '<div class="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-emerald-900">⏱️ ' + escapeHtml(tp) + '</div>';
    }
    if (Array.isArray(parsed.ingredients) && parsed.ingredients.length > 0) {
      html += '<div class="space-y-2">';
      html += '<h4 class="text-xs font-extrabold uppercase tracking-wide text-slate-500">🥕 Ingrédients</h4>';
      html += '<ul class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">';
      for (var i = 0; i < parsed.ingredients.length; i++) {
        html += '<li class="flex items-start gap-2 text-sm text-slate-800">' +
          '<span class="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-2 shrink-0"></span>' +
          '<span>' + escapeHtml(parsed.ingredients[i]) + '</span>' +
        '</li>';
      }
      html += '</ul></div>';
    }
    if (Array.isArray(parsed.etapes) && parsed.etapes.length > 0) {
      html += '<div class="space-y-2">';
      html += '<h4 class="text-xs font-extrabold uppercase tracking-wide text-slate-500">👨‍🍳 Préparation</h4>';
      html += '<ol class="space-y-2.5">';
      for (var j = 0; j < parsed.etapes.length; j++) {
        html += '<li class="flex items-start gap-3 bg-white border border-slate-200 rounded-xl p-3 shadow-sm">' +
          '<span class="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">' + (j + 1) + '</span>' +
          '<span class="text-sm leading-relaxed text-slate-800">' + escapeHtml(parsed.etapes[j]) + '</span>' +
        '</li>';
      }
      html += '</ol></div>';
    }
    if (parsed.conseil || parsed.astuce) {
      html += '<div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900"><strong>💡 Astuce :</strong> ' + escapeHtml(parsed.conseil || parsed.astuce) + '</div>';
    }
    if (html) return html;
  }

  return '<div class="whitespace-pre-wrap leading-relaxed text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200">' + escapeHtml(text) + '</div>';
}

function openRecipeModal(rec, isSaved) {
  var modal = document.getElementById("recipeModal");
  var titleEl = document.getElementById("recipeModalTitle");
  var subEl = document.getElementById("recipeModalSubtitle");
  var bodyEl = document.getElementById("recipeModalBody");
  var actionsEl = document.getElementById("recipeModalActions");
  if (!modal || !rec) return;

  currentModalRecipe = rec;
  titleEl.textContent = rec.title || "Recette";
  subEl.textContent = rec.summary || "";

  var missing = Array.isArray(rec.missing) ? rec.missing : [];
  var missingBanner = missing.length > 0
    ? '<div class="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs font-semibold text-amber-800">🛒 Manque : ' + escapeHtml(missing.join(", ")) + '</div>'
    : '<div class="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-800">✅ 100 % avec votre inventaire !</div>';

  var actHtml = "";
  if (!isSaved) {
    actHtml += '<button type="button" data-action="modalSaveRecipe" class="px-3 py-2 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold active:scale-95">⭐ Sauvegarder</button>';
  }
  if (missing.length > 0) {
    actHtml += '<button type="button" data-action="modalMissingToShop" class="px-3 py-2 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold active:scale-95">🛒 Manquants</button>';
  }
  actionsEl.innerHTML = actHtml;

  modal.classList.remove("hidden");

  if (rec.details) {
    bodyEl.innerHTML = missingBanner + formatRecipeDetailsHtml(rec.details);
    return;
  }

  bodyEl.innerHTML = missingBanner + '<div class="text-center py-10 text-slate-500 text-sm">🍳 Rédaction de la recette en cours...</div>';

  var prompt = "Donne la recette complète en français pour \"" + rec.title + "\". " +
    "Ingrédients disponibles : " + (rec.used || []).join(", ") + ". " +
    "Ingrédients manquants estimés : " + missing.join(", ") + ". " +
    "Réponds UNIQUEMENT avec un objet JSON valide (sans texte autour ni balises markdown), au format : " +
    '{"temps_portions":"Préparation : X min | Cuisson : Y min | Portions : Z personnes","ingredients":["Ingrédient : quantité"],"etapes":["Étape 1...","Étape 2..."],"conseil":"Optionnel"}';

  callGeminiApi(prompt)
    .then(function(raw) {
      rec.details = raw.trim();
      if (currentModalRecipe === rec) {
        bodyEl.innerHTML = missingBanner + formatRecipeDetailsHtml(rec.details);
      }
      if (isSaved) {
        localStorage.setItem(RECIPES_CACHE_KEY, JSON.stringify(savedRecipes));
        writeSavedRecipe(rec);
      }
      renderIdeasResults();
      renderSavedRecipes();
    })
    .catch(function(err) {
      if (currentModalRecipe === rec) {
        bodyEl.innerHTML = missingBanner + '<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">Erreur : ' + escapeHtml(err.message) + '</div>';
      }
    });
}

function closeRecipeModal() {
  var modal = document.getElementById("recipeModal");
  if (modal) modal.classList.add("hidden");
  currentModalRecipe = null;
}


function updateDisplayToggleButtons() {
  var invBtn = document.getElementById("inventoryDisplayToggle");
  if (invBtn) invBtn.textContent = (inventoryDisplayMode === "sections") ? "◧ Colonne" : "☰ Sections";
  var shopBtn = document.getElementById("shoppingDisplayToggle");
  if (shopBtn) shopBtn.textContent = (shoppingDisplayMode === "rail") ? "☰ Sections" : "◧ Colonne";
}

function categorySectionHeaderHtml(cat, count) {
  return '<div class="flex items-center gap-2 px-1">' +
    '<span class="text-base">' + cat.icon + '</span>' +
    '<span class="text-xs font-extrabold uppercase tracking-wide text-slate-700">' + cat.label + '</span>' +
    '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">' + count + '</span>' +
    '<span class="flex-1 border-t border-slate-200"></span>' +
  '</div>';
}

function renderShoppingCategoryRail() {
  var rail = document.getElementById("shoppingCategoryRail");
  if (!rail) return;
  if (shoppingDisplayMode !== "rail") {
    rail.classList.add("hidden");
    rail.classList.remove("flex");
    var hdr0 = document.getElementById("activeShoppingCategoryHeader");
    if (hdr0) hdr0.classList.add("hidden");
    return;
  }
  rail.classList.remove("hidden");
  rail.classList.add("flex");
  var counts = { all: shoppingList.length };
  for (var i = 0; i < CATEGORIES.length; i++) counts[CATEGORIES[i].id] = 0;
  for (var j = 0; j < shoppingList.length; j++) {
    var cid = getCategoryObj(shoppingList[j].category || "autre").id;
    counts[cid] = (counts[cid] || 0) + 1;
  }
  var isAll = (currentShoppingCategory === "all");
  var html = '<button type="button" data-action="selectShoppingCategory" data-val="all" title="Tous" ' +
    'class="relative w-full py-2 rounded-xl flex flex-col items-center justify-center transition active:scale-95 ' +
    (isAll ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100') + '">' +
    '<span class="text-lg leading-none">🏠</span>' +
    '<span class="text-[9px] font-bold mt-0.5 leading-none">' + counts.all + '</span>' +
  '</button>';
  for (var k = 0; k < CATEGORIES.length; k++) {
    var c = CATEGORIES[k];
    var n = counts[c.id] || 0;
    var active = (currentShoppingCategory === c.id);
    if (n === 0 && !active) continue;
    html += '<button type="button" data-action="selectShoppingCategory" data-val="' + c.id + '" title="' + c.label + '" ' +
      'class="relative w-full py-2 rounded-xl flex flex-col items-center justify-center transition active:scale-95 ' +
      (active ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100') + '">' +
      '<span class="text-lg leading-none">' + c.icon + '</span>' +
      '<span class="text-[9px] font-bold mt-0.5 leading-none ' + (active ? 'text-emerald-100' : 'text-slate-500') + '">' + n + '</span>' +
    '</button>';
  }
  rail.innerHTML = html;
  var header = document.getElementById("activeShoppingCategoryHeader");
  var title = document.getElementById("activeShoppingCategoryTitle");
  if (header && title) {
    if (currentShoppingCategory === "all") header.classList.add("hidden");
    else {
      var obj = getCategoryObj(currentShoppingCategory);
      title.textContent = obj.icon + " " + obj.label + " (" + (counts[currentShoppingCategory] || 0) + ")";
      header.classList.remove("hidden");
    }
  }
}

var offImageCache = null;
var offImagePending = {};

function getOffImageCache() {
  if (!offImageCache) {
    try { offImageCache = JSON.parse(localStorage.getItem("inventaire_off_image_cache") || "{}") || {}; }
    catch (e) { offImageCache = {}; }
  }
  return offImageCache;
}

// Image d'un article du panier : image enregistrée, sinon celle de
// l'inventaire pour le même EAN, sinon Open Food Facts (mise en cache).
function resolveShoppingImages() {
  var cache = getOffImageCache();
  var changed = false;
  for (var i = 0; i < shoppingList.length; i++) {
    var it = shoppingList[i];
    if (it.image || !it.barcode) continue;
    var ean = String(it.barcode).trim();
    if (!ean) continue;

    var fromInventory = "";
    for (var j = 0; j < inventory.length; j++) {
      if (inventory[j].barcode && String(inventory[j].barcode).trim() === ean && inventory[j].image) {
        fromInventory = inventory[j].image;
        break;
      }
    }
    if (fromInventory) {
      it.image = fromInventory;
      changed = true;
      writeShoppingItem(it);
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(cache, ean)) {
      if (cache[ean]) {
        it.image = cache[ean];
        changed = true;
        writeShoppingItem(it);
      }
      continue;
    }

    if (offImagePending[ean]) continue;
    offImagePending[ean] = true;
    (function(item, code) {
      fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json?fields=image_front_small_url,image_front_url")
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
          var url = "";
          if (data && data.product) url = data.product.image_front_small_url || data.product.image_front_url || "";
          var c = getOffImageCache();
          c[code] = url;
          localStorage.setItem("inventaire_off_image_cache", JSON.stringify(c));
          if (url && !item.image) {
            item.image = url;
            localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList));
            writeShoppingItem(item);
            renderShoppingList();
          }
        })
        .catch(function() { /* hors ligne : on réessaiera plus tard */ })
        .finally(function() { delete offImagePending[code]; });
    })(it, ean);
  }
  if (changed) localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList));
}

function shoppingItemHtml(it, activeDrives) {
  var catObj = getCategoryObj(it.category || "autre");
  var queryTerm = it.barcode ? it.barcode : it.name;

  var linksHtml = "";
  if (it.barcode) {
    linksHtml += '<button type="button" data-action="openProductModal" data-barcode="' + encodeURIComponent(it.barcode) + '" class="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold active:scale-95">ℹ️ Fiche</button>';
  }
  for (var d = 0; d < activeDrives.length; d++) {
    var dr = activeDrives[d];
    linksHtml += '<a href="' + dr.url(queryTerm) + '" target="_blank" rel="noopener" class="px-2 py-1 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold active:scale-95">🛒 ' + dr.label + '</a>';
  }

  var imgHtml = it.image
    ? '<img src="' + escapeHtml(it.image) + '" alt="" loading="lazy" class="w-12 h-12 rounded-xl object-contain bg-slate-50 border border-slate-100 shrink-0" />'
    : '<div class="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-xl shrink-0">' + catObj.icon + '</div>';

  return '<div class="p-3 rounded-2xl border ' + (it.checked ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200 shadow-sm') + ' space-y-2">' +
    '<div class="flex items-center gap-2.5">' +
      '<input type="checkbox" data-action="toggleShopCheck" data-id="' + it.id + '" ' + (it.checked ? 'checked' : '') + ' class="w-4 h-4 accent-emerald-700 shrink-0" />' +
      imgHtml +
      '<label class="min-w-0 flex-1 cursor-pointer">' +
        '<div class="text-sm font-bold truncate ' + (it.checked ? 'line-through text-slate-500' : 'text-slate-900') + '">' + escapeHtml(it.name) + '</div>' +
        (it.brand ? '<div class="text-[11px] text-slate-500 truncate">' + escapeHtml(it.brand) + '</div>' : '') +
        (it.barcode ? '<div class="text-[10px] text-slate-400 font-mono truncate">EAN ' + escapeHtml(it.barcode) + '</div>' : '') +
      '</label>' +
      '<button type="button" data-action="deleteShop" data-id="' + it.id + '" class="text-slate-400 hover:text-red-600 px-1.5 text-sm font-bold shrink-0">×</button>' +
    '</div>' +
    (linksHtml ? '<div class="flex items-center gap-1.5 flex-wrap pl-[74px]">' + linksHtml + '</div>' : '') +
  '</div>';
}

function renderShoppingList() {
  updateShoppingBadge();
  updateDisplayToggleButtons();
  renderShoppingCategoryRail();
  var container = document.getElementById("shoppingListContainer");
  if (!container) return;

  if (shoppingList.length === 0) {
    container.innerHTML = '<div class="text-center py-10 text-slate-500 text-xs bg-white rounded-2xl border border-slate-200">Votre liste de courses est vide.</div>';
    return;
  }

  resolveShoppingImages();

  var activeDrives = DRIVES.filter(function(d) { return enabledDrives.indexOf(d.id) !== -1; });
  var inSelectedCategory = function(it) {
    return shoppingDisplayMode !== "rail"
      || currentShoppingCategory === "all"
      || getCategoryObj(it.category || "autre").id === currentShoppingCategory;
  };
  var pending = shoppingList.filter(function(it) { return !it.checked && inSelectedCategory(it); });
  var checked = shoppingList.filter(function(it) { return it.checked && inSelectedCategory(it); });

  // Articles à prendre, rangés par catégorie (ordre des rayons de
  // l'application), puis par nom dans chaque catégorie.
  var byCat = {};
  for (var i = 0; i < pending.length; i++) {
    var cid = getCategoryObj(pending[i].category || "autre").id;
    if (!byCat[cid]) byCat[cid] = [];
    byCat[cid].push(pending[i]);
  }

  var html = "";
  for (var c = 0; c < CATEGORIES.length; c++) {
    var cat = CATEGORIES[c];
    var list = byCat[cat.id];
    if (!list || list.length === 0) continue;
    list.sort(function(a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "fr"); });

    if (shoppingDisplayMode === "sections") {
      html += '<div class="space-y-2 pt-1">' + categorySectionHeaderHtml(cat, list.length);
      for (var j = 0; j < list.length; j++) html += shoppingItemHtml(list[j], activeDrives);
      html += '</div>';
    } else {
      for (var j2 = 0; j2 < list.length; j2++) html += shoppingItemHtml(list[j2], activeDrives);
    }
  }
  if (pending.length === 0 && checked.length === 0) {
    html = '<div class="text-center py-10 text-slate-500 text-xs bg-white rounded-2xl border border-slate-200">Aucun article dans cette catégorie.</div>';
  }

  if (checked.length > 0) {
    checked.sort(function(a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "fr"); });
    html += '<div class="space-y-2 pt-2">' +
      '<div class="flex items-center gap-2 px-1">' +
        '<span class="text-base">✅</span>' +
        '<span class="text-xs font-extrabold uppercase tracking-wide text-slate-500">Déjà pris</span>' +
        '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600">' + checked.length + '</span>' +
        '<span class="flex-1 border-t border-slate-200"></span>' +
      '</div>';
    for (var k = 0; k < checked.length; k++) html += shoppingItemHtml(checked[k], activeDrives);
    html += '</div>';
  }

  container.innerHTML = html;
}

function copyShoppingListText() {
  var pending = shoppingList.filter(function(it) { return !it.checked; });
  if (pending.length === 0) return alert("Aucun article à copier.");
  var byCat = {};
  for (var i = 0; i < pending.length; i++) {
    var cid = pending[i].category || "autre";
    if (!byCat[cid]) byCat[cid] = [];
    byCat[cid].push(pending[i].name);
  }
  var lines = ["🛒 Liste de courses :"];
  for (var k = 0; k < CATEGORIES.length; k++) {
    var c = CATEGORIES[k];
    if (byCat[c.id]) {
      lines.push("\n" + c.icon + " " + c.label);
      for (var j = 0; j < byCat[c.id].length; j++) lines.push("• " + byCat[c.id][j]);
    }
  }
  var text = lines.join("\n");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function() { alert("Liste copiée ! Prête à coller dans WhatsApp ou Jowzy."); })
      .catch(function() { prompt("Copiez cette liste :", text); });
  } else { prompt("Copiez cette liste :", text); }
}

/* ====== INSPIRATIONS & RECETTES IA ====== */
var excludedIdeaTitles = [];

function renderIdeasView() {
  var ingEl = document.getElementById("ideasIngredientsList");
  if (!ingEl) return;

  var sorted = inventory.slice().map(normalizeItem).sort(function(a, b) {
    var aPrio = (a.openedEntries.length > 0 || getItemEffectiveDays(a) <= 3) ? 0 : 1;
    var bPrio = (b.openedEntries.length > 0 || getItemEffectiveDays(b) <= 3) ? 0 : 1;
    if (aPrio !== bPrio) return aPrio - bPrio;
    return getItemEffectiveDays(a) - getItemEffectiveDays(b);
  });

  if (sorted.length === 0) {
    ingEl.innerHTML = '<p class="text-xs text-slate-500">Aucun article en inventaire.</p>';
  } else {
    var seen = {};
    var prioItems = [];
    var byCat = {};

    for (var i = 0; i < sorted.length; i++) {
      var it = sorted[i];
      var key = it.name.toLowerCase().trim();
      if (seen[key]) continue;
      seen[key] = true;

      var isPrio = (it.openedEntries.length > 0 || getItemEffectiveDays(it) <= 3);
      if (isPrio) {
        prioItems.push(it);
      } else {
        var cid = it.category || "autre";
        if (!byCat[cid]) byCat[cid] = [];
        byCat[cid].push(it);
      }
    }

    var html = "";

    if (prioItems.length > 0) {
      html += '<div class="space-y-1.5">';
      html += '<div class="text-[10px] font-extrabold uppercase tracking-wide text-amber-800 flex items-center gap-1">🔥 Prioritaires (entamés / DLC courte)</div>';
      html += '<div class="flex flex-wrap gap-1.5">';
      for (var p = 0; p < prioItems.length; p++) {
        var pit = prioItems[p];
        var pCat = getCategoryObj(pit.category || "autre");
        var pSel = selectedIdeaIngredients.indexOf(pit.name) !== -1;
        var pCls = pSel
          ? "px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-700 text-white border border-emerald-700 flex items-center gap-1"
          : "px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300 flex items-center gap-1";
        html += '<button type="button" data-action="toggleIdeaIng" data-val="' + pit.name.replace(/"/g, "&quot;") + '" class="' + pCls + '">' +
          '<span>' + (pSel ? '✓' : '🔥') + '</span>' +
          '<span>' + pCat.icon + '</span>' +
          '<span>' + pit.name + '</span>' +
        '</button>';
      }
      html += '</div></div>';
    }

    for (var c = 0; c < CATEGORIES.length; c++) {
      var cat = CATEGORIES[c];
      var list = byCat[cat.id];
      if (!list || list.length === 0) continue;

      html += '<div class="space-y-1 pt-1 border-t border-slate-100">';
      html += '<div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">' + cat.icon + ' ' + cat.label + '</div>';
      html += '<div class="flex flex-wrap gap-1.5">';
      for (var j = 0; j < list.length; j++) {
        var cit = list[j];
        var cSel = selectedIdeaIngredients.indexOf(cit.name) !== -1;
        var cCls = cSel
          ? "px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-700 text-white border border-emerald-700"
          : "px-2.5 py-1 rounded-full text-xs font-semibold bg-white text-slate-700 border border-slate-300";
        html += '<button type="button" data-action="toggleIdeaIng" data-val="' + cit.name.replace(/"/g, "&quot;") + '" class="' + cCls + '">' +
          (cSel ? '✓ ' : '') + cit.name + '</button>';
      }
      html += '</div></div>';
    }

    ingEl.innerHTML = html;
  }

  var sumWrap = document.getElementById("ideasSelectedSummary");
  var tagsEl = document.getElementById("ideasSelectedTags");
  if (sumWrap && tagsEl) {
    if (selectedIdeaIngredients.length === 0) {
      sumWrap.classList.add("hidden");
      tagsEl.innerHTML = "";
    } else {
      sumWrap.classList.remove("hidden");
      var tHtml = "";
      for (var s = 0; s < selectedIdeaIngredients.length; s++) {
        var sName = selectedIdeaIngredients[s];
        tHtml += '<button type="button" data-action="toggleIdeaIng" data-val="' + sName.replace(/"/g, "&quot;") + '" class="px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-900 text-[11px] font-bold flex items-center gap-1">' +
          '<span>' + sName + '</span><span class="text-emerald-500">×</span></button>';
      }
      tagsEl.innerHTML = tHtml;
    }
  }

  renderIdeasResults();
  renderSavedRecipes();
}

function setIdeasStatus(msg, isErr) {
  var el = document.getElementById("ideasStatusMsg");
  if (!el) return;
  if (!msg) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  el.className = isErr
    ? "text-xs font-medium text-red-800 bg-red-50 px-3 py-2 rounded-lg border border-red-200"
    : "text-xs font-medium text-emerald-800 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200";
  el.textContent = msg;
}

function generateRecipeIdeas(loadMore) {
  if (selectedIdeaIngredients.length === 0) {
    return alert("Sélectionnez au moins un ingrédient ci-dessus.");
  }
  if (!loadMore) {
    excludedIdeaTitles = [];
  } else {
    for (var i = 0; i < generatedIdeas.length; i++) {
      if (excludedIdeaTitles.indexOf(generatedIdeas[i].title) === -1) {
        excludedIdeaTitles.push(generatedIdeas[i].title);
      }
    }
  }

  var extra = document.getElementById("ideasExtraNotes").value.trim();
  var btn = document.getElementById("btnGenerateIdeas");
  var btnMore = document.getElementById("btnMoreIdeas");
  if (btn) btn.disabled = true;
  if (btnMore) btnMore.disabled = true;
  setIdeasStatus(loadMore ? "Recherche de 4 nouvelles idées..." : "Recherche de 4 idées courtes...", false);

  var excludeTxt = excludedIdeaTitles.length > 0
    ? (" Ne propose AUCUNE de ces recettes déjà vues : " + excludedIdeaTitles.join(", ") + ".")
    : "";

  var prompt = "Tu es un assistant cuisine français. Avec ces ingrédients disponibles : " + selectedIdeaIngredients.join(", ") +
    (extra ? (". Contrainte/envie : " + extra) : "") +
    ". Propose exactement 4 idées de recettes courtes (sans détailler les étapes)." +
    " IMPORTANT : la TOUTE PREMIÈRE recette (index 0) doit être réalisable UNIQUEMENT avec les ingrédients de ma liste (plus éventuellement sel, poivre, eau, huile de base), donc son tableau \"missing\" doit être strictement vide []." +
    excludeTxt +
    " Réponds UNIQUEMENT avec un tableau JSON valide (sans texte autour ni balises markdown), au format : " +
    '[{"title":"Nom","summary":"1 phrase courte","used":["ingrédient1"],"missing":["ingrédient manquant éventuel"]}]';

  callGeminiApi(prompt)
    .then(function(raw) {
      var clean = raw.replace(/```json|```/gi, "").trim();
      var parsed = JSON.parse(clean);
      if (!Array.isArray(parsed)) throw new Error("Format inattendu.");
      generatedIdeas = parsed.map(function(it, idx) {
        return {
          id: "idea_" + Date.now() + "_" + idx,
          title: it.title || "Recette",
          summary: it.summary || "",
          used: Array.isArray(it.used) ? it.used : [],
          missing: (idx === 0) ? [] : (Array.isArray(it.missing) ? it.missing : []),
          details: ""
        };
      });
      setIdeasStatus("", false);
      renderIdeasResults();
    })
    .catch(function(err) {
      setIdeasStatus("Erreur : " + err.message, true);
    })
    .finally(function() {
      if (btn) btn.disabled = false;
      if (btnMore) btnMore.disabled = false;
    });
}

function renderIdeasResults() {
  var wrap = document.getElementById("ideasResultsWrap");
  var list = document.getElementById("ideasResultsList");
  if (!wrap || !list) return;
  if (generatedIdeas.length === 0) { wrap.classList.add("hidden"); return; }
  wrap.classList.remove("hidden");

  var html = "";
  for (var i = 0; i < generatedIdeas.length; i++) {
    var rec = generatedIdeas[i];
    var missingTxt = rec.missing.length > 0 ? ("Manque : " + rec.missing.join(", ")) : "✅ 100 % avec votre inventaire !";
    html +=
      '<div class="bg-white p-3.5 rounded-2xl border ' + (i === 0 ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-200') + ' shadow-sm space-y-2">' +
        '<div class="flex items-start justify-between gap-2">' +
          '<div class="font-bold text-sm text-slate-900">' + escapeHtml(rec.title) + '</div>' +
          (i === 0 ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">100% stock</span>' : '') +
        '</div>' +
        '<p class="text-xs text-slate-600">' + escapeHtml(rec.summary) + '</p>' +
        '<div class="text-[11px] font-semibold ' + (rec.missing.length > 0 ? 'text-amber-700' : 'text-emerald-700') + '">' + escapeHtml(missingTxt) + '</div>' +
        '<div class="flex items-center gap-1.5 flex-wrap pt-1">' +
          '<button type="button" data-action="detailIdea" data-idx="' + i + '" class="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold active:scale-95">📖 Voir la recette</button>' +
          '<button type="button" data-action="saveIdea" data-idx="' + i + '" class="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold active:scale-95">⭐ Sauvegarder</button>' +
          (rec.missing.length > 0 ? '<button type="button" data-action="ideaMissingToShop" data-idx="' + i + '" class="px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold active:scale-95">🛒 Manquants</button>' : '') +
        '</div>' +
      '</div>';
  }
  list.innerHTML = html;
}

function saveRecipeToCarnet(rec) {
  var saved = {
    id: Date.now().toString() + "_" + Math.floor(Math.random() * 1000),
    title: rec.title,
    summary: rec.summary || "",
    used: rec.used || [],
    missing: rec.missing || [],
    details: rec.details || ""
  };
  savedRecipes.unshift(saved);
  localStorage.setItem(RECIPES_CACHE_KEY, JSON.stringify(savedRecipes));
  renderSavedRecipes();
  writeSavedRecipe(saved);
}

function renderSavedRecipes() {
  var countEl = document.getElementById("savedRecipesCount");
  var listEl = document.getElementById("savedRecipesList");
  if (!listEl) return;
  if (countEl) countEl.textContent = savedRecipes.length;

  if (savedRecipes.length === 0) {
    listEl.innerHTML = '<div class="text-center py-6 text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">Aucune recette sauvegardée pour l\'instant.</div>';
    return;
  }

  var html = "";
  for (var i = 0; i < savedRecipes.length; i++) {
    var r = savedRecipes[i];
    var missing = Array.isArray(r.missing) ? r.missing : [];
    html +=
      '<div class="bg-white p-3.5 rounded-2xl border border-amber-200 shadow-sm space-y-2">' +
        '<div class="flex items-start justify-between gap-2">' +
          '<div class="font-bold text-sm text-slate-900">' + escapeHtml(r.title) + '</div>' +
          '<button type="button" data-action="deleteSavedRec" data-id="' + r.id + '" class="text-slate-400 hover:text-red-600 text-sm font-bold px-1">×</button>' +
        '</div>' +
        (r.summary ? '<p class="text-xs text-slate-600">' + escapeHtml(r.summary) + '</p>' : '') +
        '<div class="flex items-center gap-1.5 flex-wrap pt-1">' +
          '<button type="button" data-action="detailSavedRec" data-id="' + r.id + '" class="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold active:scale-95">📖 Ouvrir la recette</button>' +
          (missing.length > 0 ? '<button type="button" data-action="savedMissingToShop" data-id="' + r.id + '" class="px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold active:scale-95">🛒 Ajouter manquants (' + missing.length + ')</button>' : '') +
        '</div>' +
      '</div>';
  }
  listEl.innerHTML = html;
}

/* ====== PARAMÈTRES ====== */
function renderSettingsDrives() {
  var list = document.getElementById("settingsDrivesList");
  if (!list) return;
  var html = "";
  for (var i = 0; i < DRIVES.length; i++) {
    var dr = DRIVES[i];
    var checked = enabledDrives.indexOf(dr.id) !== -1;
    html += '<label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">' +
      '<input type="checkbox" class="drive-checkbox w-4 h-4 accent-emerald-700" value="' + dr.id + '" ' + (checked ? 'checked' : '') + ' />' +
      '<span>' + dr.label + '</span>' +
    '</label>';
  }
  list.innerHTML = html;
}

function openSettingsView() {
  switchView("viewSettings");
  document.getElementById("settingDbUrl").value = FIREBASE_URL;
  document.getElementById("settingFirebaseApiKey").value = getFirebaseApiKey();
  document.getElementById("settingFirebaseEmail").value = localStorage.getItem(FIREBASE_EMAIL_STORAGE) || "";
  document.getElementById("settingFirebasePassword").value = localStorage.getItem(FIREBASE_PASSWORD_STORAGE) || "";

  document.getElementById("settingGroqKey").value = localStorage.getItem(GROQ_KEY_STORAGE) || "";
  document.getElementById("settingGeminiKey").value = localStorage.getItem(GEMINI_KEY_STORAGE) || "";
  document.getElementById("settingOpenRouterKey").value = localStorage.getItem(OPENROUTER_KEY_STORAGE) || "";

  var enabled = getAiEnabledProviders();
  document.getElementById("aiEnableGroq").checked = enabled.indexOf("groq") !== -1;
  document.getElementById("aiEnableGemini").checked = enabled.indexOf("gemini") !== -1;
  document.getElementById("aiEnableOpenRouter").checked = enabled.indexOf("openrouter") !== -1;

  var mode = localStorage.getItem(AI_MODE_STORAGE) || "cascade";
  document.getElementById("aiModeRace").checked = (mode === "race");
  document.getElementById("aiModeCascade").checked = (mode !== "race");

  renderSettingsDrives();
}

function saveSettingsUrl() {
  var raw = document.getElementById("settingDbUrl").value.trim().replace(/\/+$/, "");
  if (!raw || raw.indexOf("https://") !== 0) return alert("Veuillez saisir une URL valide commençant par https://");
  var cbs = document.querySelectorAll(".drive-checkbox");
  var chosen = [];
  for (var i = 0; i < cbs.length; i++) { if (cbs[i].checked) chosen.push(cbs[i].value); }
  enabledDrives = chosen;
  localStorage.setItem(DRIVES_KEY, JSON.stringify(enabledDrives));

  var groqKey = document.getElementById("settingGroqKey").value.trim();
  if (groqKey) localStorage.setItem(GROQ_KEY_STORAGE, groqKey);
  else localStorage.removeItem(GROQ_KEY_STORAGE);

  var gemKey = document.getElementById("settingGeminiKey").value.trim();
  if (gemKey) localStorage.setItem(GEMINI_KEY_STORAGE, gemKey);
  else localStorage.removeItem(GEMINI_KEY_STORAGE);

  var orKey = document.getElementById("settingOpenRouterKey").value.trim();
  if (orKey) localStorage.setItem(OPENROUTER_KEY_STORAGE, orKey);
  else localStorage.removeItem(OPENROUTER_KEY_STORAGE);

  var aiEnabled = [];
  if (document.getElementById("aiEnableGroq").checked) aiEnabled.push("groq");
  if (document.getElementById("aiEnableGemini").checked) aiEnabled.push("gemini");
  if (document.getElementById("aiEnableOpenRouter").checked) aiEnabled.push("openrouter");
  localStorage.setItem(AI_ENABLED_STORAGE, JSON.stringify(aiEnabled));

  var aiMode = document.getElementById("aiModeRace").checked ? "race" : "cascade";
  localStorage.setItem(AI_MODE_STORAGE, aiMode);

  FIREBASE_URL = raw;
  localStorage.setItem(DB_URL_STORAGE_KEY, FIREBASE_URL);

  var firebaseApiKey = document.getElementById("settingFirebaseApiKey").value.trim();
  if (firebaseApiKey) localStorage.setItem(FIREBASE_API_KEY_STORAGE, firebaseApiKey);
  else localStorage.removeItem(FIREBASE_API_KEY_STORAGE);

  var firebaseEmail = document.getElementById("settingFirebaseEmail").value.trim();
  if (firebaseEmail) localStorage.setItem(FIREBASE_EMAIL_STORAGE, firebaseEmail);
  else localStorage.removeItem(FIREBASE_EMAIL_STORAGE);

  var firebasePassword = document.getElementById("settingFirebasePassword").value;
  if (firebasePassword) localStorage.setItem(FIREBASE_PASSWORD_STORAGE, firebasePassword);
  else localStorage.removeItem(FIREBASE_PASSWORD_STORAGE);

  var aiPayload = {
    groqKey: groqKey,
    geminiKey: gemKey,
    openRouterKey: orKey,
    enabled: aiEnabled,
    mode: aiMode
  };

  switchView("viewInventory");
  renderInventory();
  renderShoppingList();
  var ensureSession = localStorage.getItem(FIREBASE_REFRESH_TOKEN_STORAGE)
    ? Promise.resolve(true)
    : tryAutoSignInFirebase();
  ensureSession.then(function() {
    return writeAiSettings(aiPayload);
  }).then(function() { syncFirebase(true); });
}

function resetSettingsUrl() {
  document.getElementById("settingDbUrl").value = DEFAULT_FIREBASE_URL;
  saveSettingsUrl();
}

/* ====== CATÉGORIES & INVENTAIRE ====== */
function renderFormCategoryGrid() {
  var grid = document.getElementById("formCategoryGrid");
  if (!grid) return;
  var html = "";
  for (var i = 0; i < CATEGORIES.length; i++) {
    var c = CATEGORIES[i];
    var active = (formCategory === c.id);
    var cls = active
      ? "px-2.5 py-1.5 rounded-lg text-xs font-bold border-2 border-emerald-700 bg-emerald-50 text-emerald-900"
      : "px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700";
    html += '<button type="button" data-action="setFormCategory" data-val="' + c.id + '" class="' + cls + '">' + c.icon + ' ' + c.label + '</button>';
  }
  grid.innerHTML = html;
}

function renderCategoryRail() {
  var rail = document.getElementById("categoryRail");
  if (!rail) return;
  var counts = { all: inventory.length };
  for (var i = 0; i < CATEGORIES.length; i++) counts[CATEGORIES[i].id] = 0;
  for (var j = 0; j < inventory.length; j++) {
    var cid = inventory[j].category || "autre";
    counts[cid] = (counts[cid] || 0) + 1;
  }
  var isAll = (currentCategory === "all");
  var html = '<button type="button" data-action="selectCategory" data-val="all" title="Tous" ' +
    'class="relative w-full py-2 rounded-xl flex flex-col items-center justify-center transition active:scale-95 ' +
    (isAll ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100') + '">' +
    '<span class="text-lg leading-none">🏠</span>' +
    '<span class="text-[9px] font-bold mt-0.5 leading-none">' + counts.all + '</span>' +
  '</button>';
  for (var k = 0; k < CATEGORIES.length; k++) {
    var c = CATEGORIES[k];
    var n = counts[c.id] || 0;
    var active = (currentCategory === c.id);
    if (n === 0 && !active) continue;
    html += '<button type="button" data-action="selectCategory" data-val="' + c.id + '" title="' + c.label + '" ' +
      'class="relative w-full py-2 rounded-xl flex flex-col items-center justify-center transition active:scale-95 ' +
      (active ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100') + '">' +
      '<span class="text-lg leading-none">' + c.icon + '</span>' +
      '<span class="text-[9px] font-bold mt-0.5 leading-none ' + (active ? 'text-emerald-100' : 'text-slate-500') + '">' + n + '</span>' +
    '</button>';
  }
  rail.innerHTML = html;
  var header = document.getElementById("activeCategoryHeader");
  var title = document.getElementById("activeCategoryTitle");
  if (header && title) {
    if (currentCategory === "all") header.classList.add("hidden");
    else {
      var obj = getCategoryObj(currentCategory);
      title.textContent = obj.icon + " " + obj.label + " (" + (counts[currentCategory] || 0) + ")";
      header.classList.remove("hidden");
    }
  }
}

function getFormTotalUnits() {
  return Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1) *
    Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
}

function updatePackPreview() {
  var packs = Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1);
  var perPack = Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
  document.getElementById("lblOuterQty").textContent = (perPack > 1) ? "Nombre de packs" : "Quantité d'articles";
  var total = packs * perPack;
  document.getElementById("totalUnitsPreview").textContent = (perPack > 1)
    ? ("Total : " + total + " unités (" + packs + " pack" + (packs > 1 ? "s" : "") + " de " + perPack + ")")
    : ("Total : " + total + (total > 1 ? " unités" : " unité"));
  if (formOpenedEntries.length > total) formOpenedEntries = formOpenedEntries.slice(0, total);
  renderFormOpenedList();
}

function renderKeepButtons(actionName, idAttr, idxAttr, currentKeep) {
  var presets = [{ days: 3, label: "3 j" }, { days: 5, label: "5 j" }, { days: 7, label: "1 sem" }, { days: 14, label: "2 sem" }, { days: 30, label: "1 mois" }, { days: 0, label: "Illimité" }];
  var html = '<div class="flex items-center gap-1 flex-wrap pt-1"><span class="text-[10px] text-amber-900 font-semibold mr-0.5">Garde :</span>';
  for (var i = 0; i < presets.length; i++) {
    var p = presets[i];
    var active = (Number(currentKeep || 0) === p.days);
    html += '<button type="button" data-action="' + actionName + '" ' + idAttr + ' ' + idxAttr + ' data-keep="' + p.days + '" class="' +
      (active ? "px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold" : "px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-900 text-[10px] font-semibold") + '">' + p.label + '</button>';
  }
  return html + '</div>';
}

function renderFormOpenedList() {
  var total = getFormTotalUnits(), count = formOpenedEntries.length;
  var closedCount = Math.max(0, total - count);
  var sumEl = document.getElementById("formOpenedSummary"), listEl = document.getElementById("formOpenedList");
  if (!sumEl || !listEl) return;
  sumEl.textContent = count > 0 ? (count + " entamé(s) • " + closedCount + " fermé(s) sur " + total) : ("Aucune unité entamée (" + total + " fermé(s))");
  if (count === 0) { listEl.innerHTML = ""; return; }
  var html = "";
  for (var i = 0; i < count; i++) {
    var op = formOpenedEntries[i];
    var keepText = op.keepDays > 0 ? ("Jusqu'au " + formatFrDate(addDaysToIso(op.openedDate, op.keepDays))) : "Sans limite après ouverture";
    html += '<div class="p-2.5 rounded-lg bg-white border border-amber-300 space-y-1.5">' +
      '<div class="flex items-center justify-between gap-2">' +
        '<span class="text-xs font-extrabold text-amber-950">Unité entamée #' + (i + 1) + '</span>' +
        '<div class="flex items-center gap-1.5">' +
          '<input type="date" data-form-op-date="' + i + '" value="' + op.openedDate + '" class="px-2 py-1 border border-amber-300 rounded text-[11px] font-bold bg-amber-50/40" />' +
          '<button type="button" data-action="formRemoveOpened" data-idx="' + i + '" class="px-2 py-1 rounded bg-slate-100 text-slate-600 text-[11px] font-bold">Retirer</button>' +
        '</div>' +
      '</div>' +
      '<div class="text-[11px] text-amber-800 font-medium">' + keepText + '</div>' +
      renderKeepButtons("formSetOpenedKeep", "", 'data-idx="' + i + '"', op.keepDays) +
    '</div>';
  }
  listEl.innerHTML = html;
}

function addOpenedUnitToItem(itemId) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === itemId) {
      var it = normalizeItem(inventory[i]);
      if (it.openedEntries.length >= it.quantity) return alert("Toutes les unités en stock sont déjà entamées.");
      it.openedEntries.push({ id: Date.now().toString() + "_" + Math.floor(Math.random() * 1000), openedDate: getTodayIso(), keepDays: 0 });
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); writeItem(it); break;
    }
  }
}

function setOpenedEntryKeep(itemId, entryId, keepDays) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === itemId) {
      var it = normalizeItem(inventory[i]);
      for (var j = 0; j < it.openedEntries.length; j++) { if (it.openedEntries[j].id === entryId) { it.openedEntries[j].keepDays = keepDays; break; } }
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); writeItem(it); break;
    }
  }
}

function closeOpenedEntry(itemId, entryId) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === itemId) {
      var it = normalizeItem(inventory[i]);
      it.openedEntries = it.openedEntries.filter(function(op) { return op.id !== entryId; });
      localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); writeItem(it); break;
    }
  }
}

function consumeOpenedEntry(itemId, entryId) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === itemId) {
      var it = normalizeItem(inventory[i]);
      var snapshot = { name: it.name, barcode: it.barcode, category: it.category, brand: it.brand };
      it.openedEntries = it.openedEntries.filter(function(op) { return op.id !== entryId; });
      var next = (it.quantity || 1) - 1;
      if (next <= 0) {
        inventory.splice(i, 1); localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); deleteItem(itemId); promptAddToShopping(snapshot);
      } else {
        it.quantity = next; it.unitMode = true; localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); writeItem(it);
      }
      break;
    }
  }
}

function startManualAdd() {
  editingItemId = null; matchedTemplate = null; scannedCode = ""; productImg = ""; formOpenedEntries = [];
  formCategory = (currentCategory !== "all") ? currentCategory : "autre";
  switchView("viewConfirm");
  updateConfirmOffButton();
  document.getElementById("confirmProductImg").classList.add("hidden");
  document.getElementById("formHeading").textContent = "Nouvel article (sans code-barres)";
  document.getElementById("productFetchStatus").textContent = "Vrac, fruits & légumes, boucherie...";
  document.getElementById("confirmName").value = ""; document.getElementById("confirmBrand").value = "";
  document.getElementById("confirmQty").value = 1; document.getElementById("confirmPackSize").value = 1;
  renderFormCategoryGrid(); updatePackPreview(); setDateType("DLC"); setRelDate(4, 0, true);
  setTimeout(function() { document.getElementById("confirmName").focus(); }, 100);
}

function startScan() {
  editingItemId = null; matchedTemplate = null;
  switchView("viewScanBarcode");
  document.getElementById("manualBarcodeInput").value = "";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.getElementById("barcodeHint").textContent = "Caméra non accessible. Saisissez le code EAN ci-dessous."; return;
  }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
    .then(function(stream) {
      activeStream = stream;
      var video = document.getElementById("videoBarcode"); video.srcObject = stream;
      if ("BarcodeDetector" in window) {
        var detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        scanTimer = setInterval(function() {
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            detector.detect(video).then(function(codes) { if (codes.length > 0 && codes[0].rawValue) onBarcode(codes[0].rawValue); }).catch(function() {});
          }
        }, 350);
      } else { document.getElementById("barcodeHint").textContent = "Saisissez le code EAN manuellement ci-dessous."; }
    })
    .catch(function() { document.getElementById("barcodeHint").textContent = "Accès caméra refusé. Saisissez le code EAN ci-dessous."; });
}

function onBarcode(code) {
  if (!code) return;
  editingItemId = null; scannedCode = String(code).trim();
  var matches = findMatchesByBarcode(scannedCode);
  if (matches.length > 0) { matchedTemplate = matches[0]; productImg = matchedTemplate.image || ""; showExistingMatchView(matches); return; }
  matchedTemplate = null; openNewProductFormFromApi(scannedCode);
}

function showExistingMatchView(matches) {
  switchView("viewExistingMatch");
  var ref = matches[0], img = document.getElementById("matchProductImg");
  if (ref.image) { img.src = ref.image; img.classList.remove("hidden"); } else { img.classList.add("hidden"); }
  document.getElementById("matchProductName").textContent = ref.name;
  document.getElementById("matchProductBrand").textContent = ref.brand || "Sans marque";
  document.getElementById("matchProductCode").textContent = "Code EAN : " + scannedCode;
  refreshExistingMatchView();
}

function refreshExistingMatchView() {
  var matches = findMatchesByBarcode(scannedCode), listEl = document.getElementById("existingLotsList");
  if (matches.length === 0) { listEl.innerHTML = '<div class="p-3 rounded-xl bg-amber-50 text-amber-800 text-xs font-medium text-center">Plus aucun lot en stock.</div>'; return; }
  var html = "";
  for (var i = 0; i < matches.length; i++) {
    var it = normalizeItem(matches[i]), d = getDays(it.expiryDate), dt = formatFrDate(it.expiryDate);
    var badge = "bg-emerald-100 text-emerald-800", label = "Dans " + d + " j";
    if (d < 0) { badge = "bg-red-900 text-white"; label = "Périmé (" + Math.abs(d) + " j)"; }
    else if (d === 0) { badge = "bg-red-600 text-white"; label = "Aujourd'hui !"; }
    else if (d <= 3) { badge = "bg-red-100 text-red-800"; }
    else if (d <= 7) { badge = "bg-amber-100 text-amber-800"; }
    var isPack = (it.packSize && it.packSize > 1), openedCount = it.openedEntries.length, closedCount = Math.max(0, it.quantity - openedCount);
    var stockSummary = it.quantity + (it.quantity > 1 ? " unités" : " unité") + (openedCount > 0 ? (" (" + closedCount + " fermé(s), " + openedCount + " entamé(s))") : "");
    var openedListHtml = "";
    if (openedCount > 0) {
      openedListHtml += '<div class="pt-2 border-t border-amber-200 space-y-2"><div class="text-[11px] font-extrabold text-amber-950 uppercase tracking-wide">Unités déjà entamées (' + openedCount + ') :</div>';
      for (var k = 0; k < openedCount; k++) {
        var op = it.openedEntries[k], remD = getDays(getEntryEffectiveLimit(it, op));
        var limBadge = remD < 0 ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">Dépassé (' + Math.abs(remD) + ' j)</span>' : '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-950">Reste ' + remD + ' j</span>';
        openedListHtml += '<div class="p-2.5 rounded-lg bg-amber-50 border border-amber-300 space-y-1.5">' +
          '<div class="flex items-center justify-between gap-1.5 flex-wrap"><span class="text-xs font-bold text-amber-950">#' + (k + 1) + ' • Entamé le ' + formatFrDate(op.openedDate) + '</span>' + limBadge + '</div>' +
          renderKeepButtons("matchSetKeep", 'data-id="' + it.id + '"', 'data-entry="' + op.id + '"', op.keepDays) +
          '<div class="flex items-center gap-1.5 pt-1">' +
            '<button type="button" data-action="matchConsumeOpened" data-id="' + it.id + '" data-entry="' + op.id + '" class="flex-1 py-1.5 px-2 rounded bg-red-600 text-white text-[11px] font-bold active:scale-95">-1 consommé</button>' +
            '<button type="button" data-action="matchCloseOpened" data-id="' + it.id + '" data-entry="' + op.id + '" class="py-1.5 px-2.5 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold active:scale-95">Refermer</button>' +
          '</div></div>';
      }
      openedListHtml += '</div>';
    }
    var openMoreBtn = closedCount > 0 ? '<button type="button" data-action="matchAddOpened" data-id="' + it.id + '" class="py-2 px-2.5 rounded-lg bg-amber-500 text-white text-xs font-bold shadow-sm active:scale-95">+ Entamer 1 (' + closedCount + ' disp.)</button>' : '<span class="py-2 px-2.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-semibold">Tout est entamé</span>';
    var addPackBtn = isPack ? '<button type="button" data-action="matchQty" data-id="' + it.id + '" data-val="' + it.packSize + '" class="py-2 px-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold active:scale-95">+1 pack</button>' : '';
    html += '<div class="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">' +
      '<div class="flex items-center justify-between gap-2 flex-wrap"><div class="flex items-center gap-1.5 flex-wrap"><span class="text-[11px] font-bold px-2 py-0.5 rounded-md ' + badge + '">' + label + '</span><span class="text-xs text-slate-700">' + it.dateType + ' : <strong>' + dt + '</strong></span></div><span class="text-xs font-extrabold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200">' + stockSummary + '</span></div>' +
      '<div class="flex items-center gap-1.5 flex-wrap">' + openMoreBtn + '<button type="button" data-action="matchQty" data-id="' + it.id + '" data-val="-1" class="py-2 px-2.5 rounded-lg bg-red-600 text-white text-xs font-bold shadow-sm active:scale-95">-1 stock</button><button type="button" data-action="matchQty" data-id="' + it.id + '" data-val="1" class="py-2 px-2.5 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold active:scale-95">+1 stock</button>' + addPackBtn + '</div>' +
      openedListHtml + '</div>';
  }
  listEl.innerHTML = html;
}

function openNewLotFromMatch() {
  if (!matchedTemplate) return openNewProductFormFromApi(scannedCode);
  editingItemId = null; formOpenedEntries = []; formCategory = matchedTemplate.category || "autre"; productImg = matchedTemplate.image || "";
  switchView("viewConfirm");
  updateConfirmOffButton();
  var img = document.getElementById("confirmProductImg");
  if (productImg) { img.src = productImg; img.classList.remove("hidden"); } else { img.classList.add("hidden"); }
  document.getElementById("formHeading").textContent = "Nouveau lot (nouvelle date)";
  document.getElementById("productFetchStatus").textContent = "Article reconnu (" + scannedCode + ")";
  document.getElementById("confirmName").value = matchedTemplate.name || ""; document.getElementById("confirmBrand").value = matchedTemplate.brand || "";
  document.getElementById("confirmQty").value = 1; document.getElementById("confirmPackSize").value = matchedTemplate.packSize || 1;
  renderFormCategoryGrid(); updatePackPreview(); setDateType(matchedTemplate.dateType || "DLC"); setRelDate(7, 0, true);
  setTimeout(function() { document.getElementById("quickDay").focus(); }, 100);
}

function openNewProductFormFromApi(code) {
  productImg = ""; formOpenedEntries = []; formCategory = (currentCategory !== "all") ? currentCategory : "autre";
  switchView("viewConfirm");
  updateConfirmOffButton();
  var img = document.getElementById("confirmProductImg"); img.classList.add("hidden");
  document.getElementById("formHeading").textContent = "Nouvel article";
  document.getElementById("productFetchStatus").textContent = "Recherche " + code + "...";
  document.getElementById("confirmName").value = "Produit (" + code + ")"; document.getElementById("confirmBrand").value = "";
  document.getElementById("confirmQty").value = 1; document.getElementById("confirmPackSize").value = 1;
  renderFormCategoryGrid(); updatePackPreview(); setDateType("DLC"); setRelDate(7, 0, true);
  fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.status === 1 && data.product) {
        document.getElementById("confirmName").value = data.product.product_name_fr || data.product.product_name || "Produit (" + code + ")";
        document.getElementById("confirmBrand").value = data.product.brands || "";
        document.getElementById("productFetchStatus").textContent = "Produit reconnu (" + code + ")";
        formCategory = detectCategoryFromOff(data.product.categories_tags || []); renderFormCategoryGrid();
        var url = data.product.image_front_small_url || data.product.image_front_url || "";
        if (url) { productImg = url; img.src = url; img.classList.remove("hidden"); }
      } else { document.getElementById("productFetchStatus").textContent = "Code " + code + " inconnu"; }
    }).catch(function() {});
}

function openEditItem(id) {
  var target = null;
  for (var i = 0; i < inventory.length; i++) { if (inventory[i].id === id) { target = normalizeItem(inventory[i]); break; } }
  if (!target) return;
  editingItemId = target.id; scannedCode = target.barcode || ""; productImg = target.image || ""; formCategory = target.category || "autre";
  formOpenedEntries = target.openedEntries.map(function(op) { return { id: op.id, openedDate: op.openedDate, keepDays: op.keepDays || 0 }; });
  switchView("viewConfirm");
  updateConfirmOffButton();
  var img = document.getElementById("confirmProductImg");
  if (productImg) { img.src = productImg; img.classList.remove("hidden"); } else { img.classList.add("hidden"); }
  var pSize = Math.max(1, parseInt(target.packSize, 10) || 1), totalUnits = Math.max(1, parseInt(target.quantity, 10) || 1);
  document.getElementById("formHeading").textContent = "Modifier l'article";
  document.getElementById("productFetchStatus").textContent = scannedCode ? ("Code EAN : " + scannedCode) : "Article sans code-barres";
  document.getElementById("confirmName").value = target.name || ""; document.getElementById("confirmBrand").value = target.brand || "";
  document.getElementById("confirmQty").value = (pSize > 1) ? Math.max(1, Math.ceil(totalUnits / pSize)) : totalUnits;
  document.getElementById("confirmPackSize").value = pSize;
  renderFormCategoryGrid(); updatePackPreview(); setDateType(target.dateType || "DLC");
  document.getElementById("confirmExpiry").value = target.expiryDate; syncQuick(target.expiryDate, false);
}

function setDateType(t) {
  dateType = t;
  document.getElementById("btnTypeDLC").className = (t === "DLC") ? "py-2 rounded-lg text-xs font-bold border-2 border-emerald-700 bg-emerald-50 text-emerald-900" : "py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-600";
  document.getElementById("btnTypeDLUO").className = (t === "DLUO") ? "py-2 rounded-lg text-xs font-bold border-2 border-emerald-700 bg-emerald-50 text-emerald-900" : "py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-600";
}

function setRelDate(days, months, clear) {
  var d = new Date(); if (months) d.setMonth(d.getMonth() + months); if (days) d.setDate(d.getDate() + days);
  var iso = d.toISOString().split("T")[0]; document.getElementById("confirmExpiry").value = iso; syncQuick(iso, clear);
}

function syncQuick(iso, clear) {
  if (!iso) return; var p = iso.split("-");
  document.getElementById("formattedPreview").textContent = p[2] + "/" + p[1] + "/" + p[0];
  document.getElementById("quickDay").value = clear ? "" : p[2];
  document.getElementById("quickMonth").value = clear ? "" : p[1];
  document.getElementById("quickYear").value = p[0].slice(2);
}

function saveProduct() {
  var nameVal = document.getElementById("confirmName").value.trim();
  if (!nameVal) { document.getElementById("confirmName").focus(); return alert("Veuillez saisir le nom du produit."); }
  var exp = document.getElementById("confirmExpiry").value; if (!exp) return alert("Veuillez indiquer une date.");
  var qtyVal = Math.max(1, parseInt(document.getElementById("confirmQty").value, 10) || 1);
  var packVal = Math.max(1, parseInt(document.getElementById("confirmPackSize").value, 10) || 1);
  var totalUnits = qtyVal * packVal, cleanOpened = formOpenedEntries.slice(0, totalUnits);
  var item = {
    id: editingItemId ? editingItemId : Date.now().toString(), barcode: scannedCode, name: nameVal,
    brand: document.getElementById("confirmBrand").value.trim(), category: formCategory || "autre",
    image: productImg, dateType: dateType, packSize: packVal, unitMode: true, quantity: totalUnits,
    expiryDate: exp, openedEntries: cleanOpened, openedDate: cleanOpened.length > 0 ? cleanOpened[0].openedDate : ""
  };
  if (editingItemId) { for (var i = 0; i < inventory.length; i++) { if (inventory[i].id === editingItemId) { inventory[i] = item; break; } } }
  else { inventory.push(item); }
  editingItemId = null; matchedTemplate = null; formOpenedEntries = [];
  localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); switchView("viewInventory"); renderInventory(); writeItem(item);
}

function updateCardQty(id, delta) {
  for (var i = 0; i < inventory.length; i++) {
    if (inventory[i].id === id) {
      var it = normalizeItem(inventory[i]), snapshot = { name: it.name, barcode: it.barcode, category: it.category, brand: it.brand };
      var next = (it.quantity || 1) + delta;
      if (next <= 0) {
        inventory.splice(i, 1); localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); deleteItem(id); promptAddToShopping(snapshot);
      } else {
        it.quantity = next; it.unitMode = true;
        if (it.openedEntries.length > next) it.openedEntries = it.openedEntries.slice(0, next);
        localStorage.setItem(CACHE_KEY, JSON.stringify(inventory)); renderInventory(); writeItem(it);
      }
      break;
    }
  }
}

function renderInventory() {
  renderCategoryRail(); updateShoppingBadge(); updateDisplayToggleButtons();
  var railEl = document.getElementById("categoryRail");
  if (railEl) {
    if (inventoryDisplayMode === "sections") railEl.classList.add("hidden");
    else railEl.classList.remove("hidden");
  }
  if (inventoryDisplayMode === "sections") {
    var catHeader = document.getElementById("activeCategoryHeader");
    if (catHeader) catHeader.classList.add("hidden");
  }
  var container = document.getElementById("productList"), q = document.getElementById("searchInput").value.toLowerCase().trim();
  var sorted = inventory.slice().map(normalizeItem).sort(function(a, b) {
    var aPrio = (getItemEffectiveDays(a) <= 3 || a.openedEntries.length > 0) ? 0 : 1;
    var bPrio = (getItemEffectiveDays(b) <= 3 || b.openedEntries.length > 0) ? 0 : 1;
    if (aPrio !== bPrio) return aPrio - bPrio;
    return getItemEffectiveDays(a) - getItemEffectiveDays(b);
  });
  var urgents = 0, openedUnitsTotal = 0;
  for (var i = 0; i < sorted.length; i++) { if (getItemEffectiveDays(sorted[i]) <= 3) urgents++; openedUnitsTotal += sorted[i].openedEntries.length; }
  var banner = document.getElementById("alertBanner");
  if (!document.getElementById("viewInventory").classList.contains("hidden") && (urgents > 0 || openedUnitsTotal > 0)) {
    banner.classList.remove("hidden");
    var parts = []; if (urgents > 0) parts.push(urgents + " urgent(s) ≤ 3j"); if (openedUnitsTotal > 0) parts.push(openedUnitsTotal + " entamé(s)");
    document.getElementById("alertBannerText").textContent = "À consommer : " + parts.join(" • ");
  } else { banner.classList.add("hidden"); }

  var filtered = sorted.filter(function(item) {
    var effD = getItemEffectiveDays(item);
    if (inventoryDisplayMode === "rail" && currentCategory !== "all" && getCategoryObj(item.category || "autre").id !== currentCategory) return false;
    if (currentFilter === "opened" && item.openedEntries.length === 0) return false;
    if (currentFilter === "urgent" && effD > 3) return false;
    if (currentFilter === "DLC" && item.dateType !== "DLC") return false;
    if (currentFilter === "DLUO" && item.dateType !== "DLUO") return false;
    if (q && item.name.toLowerCase().indexOf(q) === -1 && (item.brand || "").toLowerCase().indexOf(q) === -1) return false;
    return true;
  });

  if (filtered.length === 0) { container.innerHTML = '<div class="text-center py-10 text-slate-500 text-xs">Aucun article dans cette catégorie.</div>'; return; }
  var cards = [];
  for (var j = 0; j < filtered.length; j++) {
    var it = filtered[j], d = getDays(it.expiryDate), dt = formatFrDate(it.expiryDate);
    var badge = "bg-emerald-100 text-emerald-800", label = "Dans " + d + " j";
    if (d < 0) { badge = "bg-red-900 text-white"; label = "Périmé (" + Math.abs(d) + "j)"; }
    else if (d === 0) { badge = "bg-red-600 text-white"; label = "Aujourd'hui"; }
    else if (d <= 3) { badge = "bg-red-100 text-red-800"; }
    else if (d <= 7) { badge = "bg-amber-100 text-amber-800"; }
    var catObj = getCategoryObj(it.category);
    var imgTag = it.image ? '<img src="' + it.image + '" class="w-10 h-10 rounded-xl object-contain bg-slate-50 border shrink-0" />' : '<div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-base shrink-0">' + catObj.icon + '</div>';
    var isPack = (it.packSize && it.packSize > 1), packsLeft = isPack ? Math.ceil(it.quantity / it.packSize) : it.quantity;
    var openedBadges = "";
    for (var k = 0; k < it.openedEntries.length; k++) {
      var op = it.openedEntries[k], prefix = it.openedEntries.length > 1 ? ("#" + (k + 1) + " ") : "", keepInfo = "";
      if (op.keepDays && op.keepDays > 0) { var limD = getDays(getEntryEffectiveLimit(it, op)); keepInfo = limD < 0 ? (" • dépassé (" + Math.abs(limD) + "j)") : (" • garde " + limD + "j"); }
      openedBadges += '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white">' + prefix + 'Entamé ' + formatFrDate(op.openedDate).slice(0, 5) + keepInfo + '</span>';
    }
    var offBtn = it.barcode
      ? '<button type="button" data-action="openProductModal" data-barcode="' + encodeURIComponent(it.barcode) + '" class="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold active:scale-95">ℹ️ Fiche</button>'
      : '';
    var cardStyle = it.openedEntries.length > 0 ? 'bg-amber-50/50 p-2.5 rounded-2xl border-2 border-amber-400 shadow-sm flex items-center justify-between gap-2' : 'bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2';
    var controlsHtml = isPack
      ? '<div class="flex flex-col items-end gap-1 shrink-0"><div class="flex items-center gap-0.5"><span class="text-[9px] text-slate-500 mr-0.5">U</span><button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-1" class="w-6 h-6 rounded bg-slate-100 font-bold text-xs">-</button><span class="text-xs font-bold w-5 text-center">' + it.quantity + '</span><button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="1" class="w-6 h-6 rounded bg-slate-100 font-bold text-xs">+</button></div><div class="flex items-center gap-0.5"><span class="text-[9px] text-emerald-700 mr-0.5">P</span><button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-' + it.packSize + '" class="w-6 h-6 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">-</button><span class="text-xs font-bold w-5 text-center text-emerald-800">' + packsLeft + '</span><button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="' + it.packSize + '" class="w-6 h-6 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">+</button></div></div>'
      : '<div class="flex items-center gap-1 shrink-0"><button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="-1" class="w-6 h-6 rounded-lg bg-slate-100 font-bold text-xs">-</button><span class="text-xs font-bold w-5 text-center">' + it.quantity + '</span><button type="button" data-action="cardQty" data-id="' + it.id + '" data-val="1" class="w-6 h-6 rounded-lg bg-slate-100 font-bold text-xs">+</button></div>';
    cards.push({ category: catObj.id, html: '<div class="' + cardStyle + '"><div data-action="edit" data-id="' + it.id + '" class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer active:opacity-70">' + imgTag +
      '<div class="min-w-0 flex-1"><div class="font-bold text-xs sm:text-sm truncate text-slate-900 underline decoration-slate-300 underline-offset-2">' + it.name + '</div>' +
      '<div class="flex items-center gap-1 mt-0.5 flex-wrap"><span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">' + catObj.icon + ' ' + catObj.label + '</span>' + (isPack ? '<span class="text-[10px] text-emerald-700 font-semibold">(x' + it.packSize + ')</span>' : '') + offBtn + '</div>' +
      '<div class="flex items-center gap-1 mt-1 flex-wrap">' + openedBadges + '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded ' + badge + '">' + label + '</span><span class="text-[10px] text-slate-600">' + dt + '</span></div></div></div>' + controlsHtml + '</div>' });
  }
  var html = "";
  if (inventoryDisplayMode === "sections") {
    // Sections par catégorie (ordre des rayons) ; dans chaque section,
    // le tri par urgence / péremption est conservé.
    for (var ci = 0; ci < CATEGORIES.length; ci++) {
      var catCards = cards.filter(function(card) { return card.category === CATEGORIES[ci].id; });
      if (catCards.length === 0) continue;
      html += '<div class="space-y-2 pt-1">' + categorySectionHeaderHtml(CATEGORIES[ci], catCards.length);
      for (var cj = 0; cj < catCards.length; cj++) html += catCards[cj].html;
      html += '</div>';
    }
  } else {
    for (var ck = 0; ck < cards.length; ck++) html += cards[ck].html;
  }
  container.innerHTML = html;
}

document.addEventListener("click", function(e) {
  var btn = e.target.closest("[data-action]");
  if (!btn) return;
  var act = btn.getAttribute("data-action");
  if (act === "openProductModal") {
    e.stopPropagation();
    openProductModal(decodeURIComponent(btn.getAttribute("data-barcode") || ""));
  }
  else if (act === "openConfirmOffModal") {
    if (scannedCode) openProductModal(scannedCode);
  }
  else if (act === "closeModal") { closeProductModal(); }
  else if (act === "closeModalBackdrop") {
    if (e.target.id === "productModal") closeProductModal();
  }
  else if (act === "closeRecipeModal") { closeRecipeModal(); }
  else if (act === "closeRecipeModalBackdrop") {
    if (e.target.id === "recipeModal") closeRecipeModal();
  }
  else if (act === "modalSaveRecipe") {
    if (currentModalRecipe) { saveRecipeToCarnet(currentModalRecipe); alert("Enregistré dans vos recettes sauvegardées !"); }
  }
  else if (act === "modalMissingToShop") {
    if (currentModalRecipe && Array.isArray(currentModalRecipe.missing)) {
      currentModalRecipe.missing.forEach(function(m) { addToShoppingList(m, "", "autre", ""); });
      alert("Ingrédients manquants ajoutés à la liste de courses !");
    }
  }
  else if (act === "sync") syncFirebase(true);
  else if (act === "tab") {
    var t = btn.getAttribute("data-val");
    if (t === "inventory") switchView("viewInventory");
    else if (t === "ideas") switchView("viewIdeas");
    else if (t === "shopping") switchView("viewShopping");
  }
  else if (act === "openSettings") openSettingsView();
  else if (act === "saveSettings") saveSettingsUrl();
  else if (act === "resetDbUrl") resetSettingsUrl();
  else if (act === "manualAdd") startManualAdd();
  else if (act === "scan") startScan();
  else if (act === "home") switchView("viewInventory");
  else if (act === "manualCode") onBarcode(document.getElementById("manualBarcodeInput").value.trim());
  else if (act === "newLotFromMatch") openNewLotFromMatch();
  else if (act === "selectCategory") { currentCategory = btn.getAttribute("data-val") || "all"; renderInventory(); }
  else if (act === "selectShoppingCategory") { currentShoppingCategory = btn.getAttribute("data-val") || "all"; renderShoppingList(); }
  else if (act === "toggleInventoryDisplay") {
    inventoryDisplayMode = (inventoryDisplayMode === "sections") ? "rail" : "sections";
    localStorage.setItem("inventaire_display_inventory", inventoryDisplayMode);
    renderInventory();
  }
  else if (act === "toggleShoppingDisplay") {
    shoppingDisplayMode = (shoppingDisplayMode === "rail") ? "sections" : "rail";
    localStorage.setItem("inventaire_display_shopping", shoppingDisplayMode);
    renderShoppingList();
  }
  else if (act === "setFormCategory") { formCategory = btn.getAttribute("data-val") || "autre"; renderFormCategoryGrid(); }
  else if (act === "toggleIdeaIng") {
    var ingName = btn.getAttribute("data-val");
    var pos = selectedIdeaIngredients.indexOf(ingName);
    if (pos === -1) selectedIdeaIngredients.push(ingName);
    else selectedIdeaIngredients.splice(pos, 1);
    renderIdeasView();
  }
  else if (act === "selectUrgentIdeas") {
    selectedIdeaIngredients = [];
    for (var u = 0; u < inventory.length; u++) {
      var uit = normalizeItem(inventory[u]);
      if ((uit.openedEntries.length > 0 || getItemEffectiveDays(uit) <= 3) && selectedIdeaIngredients.indexOf(uit.name) === -1) {
        selectedIdeaIngredients.push(uit.name);
      }
    }
    renderIdeasView();
  }
  else if (act === "clearIdeasSelection") { selectedIdeaIngredients = []; renderIdeasView(); }
  else if (act === "generateIdeas") generateRecipeIdeas(false);
  else if (act === "generateMoreIdeas") generateRecipeIdeas(true);
  else if (act === "detailIdea") {
    var rIdx = parseInt(btn.getAttribute("data-idx"), 10);
    if (generatedIdeas[rIdx]) openRecipeModal(generatedIdeas[rIdx], false);
  }
  else if (act === "saveIdea") {
    var sIdx = parseInt(btn.getAttribute("data-idx"), 10);
    if (generatedIdeas[sIdx]) { saveRecipeToCarnet(generatedIdeas[sIdx]); alert("Enregistré dans vos recettes sauvegardées !"); }
  }
  else if (act === "ideaMissingToShop") {
    var mIdx = parseInt(btn.getAttribute("data-idx"), 10);
    if (generatedIdeas[mIdx]) {
      generatedIdeas[mIdx].missing.forEach(function(m) { addToShoppingList(m, "", "autre", ""); });
      alert("Ingrédients manquants ajoutés à la liste de courses !");
    }
  }
  else if (act === "detailSavedRec") {
    var rid = btn.getAttribute("data-id");
    for (var r = 0; r < savedRecipes.length; r++) {
      if (savedRecipes[r].id === rid) {
        openRecipeModal(savedRecipes[r], true);
        break;
      }
    }
  }
  else if (act === "savedMissingToShop") {
    var mrid = btn.getAttribute("data-id");
    for (var mr = 0; mr < savedRecipes.length; mr++) {
      if (savedRecipes[mr].id === mrid && Array.isArray(savedRecipes[mr].missing)) {
        savedRecipes[mr].missing.forEach(function(m) { addToShoppingList(m, "", "autre", ""); });
        alert("Ingrédients manquants ajoutés à la liste de courses !");
        break;
      }
    }
  }
  else if (act === "deleteSavedRec") {
    var drid = btn.getAttribute("data-id");
    savedRecipes = savedRecipes.filter(function(x) { return x.id !== drid; });
    localStorage.setItem(RECIPES_CACHE_KEY, JSON.stringify(savedRecipes));
    renderSavedRecipes();
    deleteSavedRecipe(drid);
  }
  else if (act === "addManualShopping") {
    var inpShop = document.getElementById("shoppingManualInput");
    if (inpShop && inpShop.value.trim()) { addToShoppingList(inpShop.value.trim(), "", "autre", ""); inpShop.value = ""; }
  }
  else if (act === "copyShoppingList") copyShoppingListText();
  else if (act === "clearCheckedShopping") {
    var toDel = shoppingList.filter(function(x) { return x.checked; });
    shoppingList = shoppingList.filter(function(x) { return !x.checked; });
    localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList)); renderShoppingList();
    for (var d = 0; d < toDel.length; d++) deleteShoppingItem(toDel[d].id);
  }
  else if (act === "toggleShopCheck") {
    var sid = btn.getAttribute("data-id");
    for (var s = 0; s < shoppingList.length; s++) {
      if (shoppingList[s].id === sid) {
        shoppingList[s].checked = !shoppingList[s].checked;
        localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList)); renderShoppingList(); writeShoppingItem(shoppingList[s]); break;
      }
    }
  }
  else if (act === "deleteShop") {
    var did = btn.getAttribute("data-id");
    shoppingList = shoppingList.filter(function(x) { return x.id !== did; });
    localStorage.setItem(SHOPPING_CACHE_KEY, JSON.stringify(shoppingList)); renderShoppingList(); deleteShoppingItem(did);
  }
  else if (act === "matchAddOpened") { addOpenedUnitToItem(btn.getAttribute("data-id")); refreshExistingMatchView(); }
  else if (act === "matchSetKeep") { setOpenedEntryKeep(btn.getAttribute("data-id"), btn.getAttribute("data-entry"), parseInt(btn.getAttribute("data-keep"), 10)); refreshExistingMatchView(); }
  else if (act === "matchCloseOpened") { closeOpenedEntry(btn.getAttribute("data-id"), btn.getAttribute("data-entry")); refreshExistingMatchView(); }
  else if (act === "matchConsumeOpened") { consumeOpenedEntry(btn.getAttribute("data-id"), btn.getAttribute("data-entry")); refreshExistingMatchView(); }
  else if (act === "matchQty") { updateCardQty(btn.getAttribute("data-id"), parseInt(btn.getAttribute("data-val"), 10)); refreshExistingMatchView(); }
  else if (act === "formAddOpened") {
    var total = getFormTotalUnits();
    if (formOpenedEntries.length >= total) return alert("Toutes les unités en stock (" + total + ") sont déjà entamées.");
    formOpenedEntries.push({ id: Date.now().toString() + "_" + Math.floor(Math.random() * 1000), openedDate: getTodayIso(), keepDays: 0 });
    renderFormOpenedList();
  }
  else if (act === "formRemoveOpened") { formOpenedEntries.splice(parseInt(btn.getAttribute("data-idx"), 10), 1); renderFormOpenedList(); }
  else if (act === "formSetOpenedKeep") {
    var idxK = parseInt(btn.getAttribute("data-idx"), 10);
    if (formOpenedEntries[idxK]) { formOpenedEntries[idxK].keepDays = parseInt(btn.getAttribute("data-keep"), 10) || 0; renderFormOpenedList(); }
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
  else if (act === "setPack") { document.getElementById("confirmPackSize").value = parseInt(btn.getAttribute("data-val"), 10) || 1; updatePackPreview(); }
  else if (act === "cardQty") updateCardQty(btn.getAttribute("data-id"), parseInt(btn.getAttribute("data-val"), 10));
  else if (act === "filter") {
    currentFilter = btn.getAttribute("data-val");
    var chips = document.querySelectorAll(".filter-chip");
    for (var i = 0; i < chips.length; i++) {
      var active = chips[i].getAttribute("data-val") === currentFilter;
      chips[i].className = active
        ? "filter-chip px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-700 text-white shrink-0"
        : "filter-chip px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 shrink-0";
    }
    renderInventory();
  }
});

document.addEventListener("change", function(e) {
  if (e.target && e.target.hasAttribute("data-form-op-date")) {
    var idx = parseInt(e.target.getAttribute("data-form-op-date"), 10);
    if (formOpenedEntries[idx] && e.target.value) { formOpenedEntries[idx].openedDate = e.target.value; renderFormOpenedList(); }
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
renderShoppingList();
initFirebaseAuthUi();
syncFirebase(true);
setInterval(function() { if (!isWriting) syncFirebase(false); }, 5000);
