/* ====== PARAMÈTRES (v32) ====== */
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

  // Clés API
  document.getElementById("settingGroqKey").value = localStorage.getItem(GROQ_KEY_STORAGE) || "";
  document.getElementById("settingGeminiKey").value = localStorage.getItem(GEMINI_KEY_STORAGE) || "";
  document.getElementById("settingOpenRouterKey").value = localStorage.getItem(OPENROUTER_KEY_STORAGE) || "";

  // Cases à cocher
  var enabled = getAiEnabledProviders();
  document.getElementById("aiEnableGroq").checked = enabled.indexOf("groq") !== -1;
  document.getElementById("aiEnableGemini").checked = enabled.indexOf("gemini") !== -1;
  document.getElementById("aiEnableOpenRouter").checked = enabled.indexOf("openrouter") !== -1;

  // Mode Course / Cascade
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

  // Sauvegarde des 3 clés API
  var groqKey = document.getElementById("settingGroqKey").value.trim();
  if (groqKey) localStorage.setItem(GROQ_KEY_STORAGE, groqKey);
  else localStorage.removeItem(GROQ_KEY_STORAGE);

  var gemKey = document.getElementById("settingGeminiKey").value.trim();
  if (gemKey) localStorage.setItem(GEMINI_KEY_STORAGE, gemKey);
  else localStorage.removeItem(GEMINI_KEY_STORAGE);

  var orKey = document.getElementById("settingOpenRouterKey").value.trim();
  if (orKey) localStorage.setItem(OPENROUTER_KEY_STORAGE, orKey);
  else localStorage.removeItem(OPENROUTER_KEY_STORAGE);

  // Sauvegarde des fournisseurs cochés
  var aiEnabled = [];
  if (document.getElementById("aiEnableGroq").checked) aiEnabled.push("groq");
  if (document.getElementById("aiEnableGemini").checked) aiEnabled.push("gemini");
  if (document.getElementById("aiEnableOpenRouter").checked) aiEnabled.push("openrouter");
  localStorage.setItem(AI_ENABLED_STORAGE, JSON.stringify(aiEnabled));

  // Sauvegarde du mode (race / cascade)
  var aiMode = document.getElementById("aiModeRace").checked ? "race" : "cascade";
  localStorage.setItem(AI_MODE_STORAGE, aiMode);

  FIREBASE_URL = raw;
  localStorage.setItem(DB_URL_STORAGE_KEY, FIREBASE_URL);
  switchView("viewInventory");
  renderInventory();
  renderShoppingList();
  syncFirebase(true);
}
