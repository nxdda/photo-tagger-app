// Application State
const STORAGE_KEY = "pmd_photo_studio_settings_v1";

let appState = {
  currentFolder: "",
  photos: [],
  currentPhotoIndex: -1,
  statusFilter: "all", // all | untagged | tagged | marked
  isDirty: false,
  map: null,
  marker: null,
  customTags: [],
  markedPhotoPaths: new Set(),
  zoomState: {
    scale: 1,
    rotation: 0,
    translateX: 0,
    translateY: 0,
    isDragging: false,
    startX: 0,
    startY: 0
  }
};

// DOM Element References
const folderInput = document.getElementById("folderInput");
const browseFolderBtn = document.getElementById("browseFolderBtn");
const scanBtn = document.getElementById("scanBtn");
const filterInput = document.getElementById("filterInput");
const sidebarFilterChips = document.getElementById("sidebarFilterChips");
const photoList = document.getElementById("photoList");
const taggedCount = document.getElementById("taggedCount");
const totalCount = document.getElementById("totalCount");

const selectAllBackup = document.getElementById("selectAllBackup");
const markedBackupBadge = document.getElementById("markedBackupBadge");
const backupNavCount = document.getElementById("backupNavCount");
const backupSelectedCounter = document.getElementById("backupSelectedCounter");
const markBackupBtn = document.getElementById("markBackupBtn");
const startBackupBtn = document.getElementById("startBackupBtn");
const backupDestinationInput = document.getElementById("backupDestinationInput");
const backupFolderNameInput = document.getElementById("backupFolderNameInput");
const backupStatusBanner = document.getElementById("backupStatusBanner");
const backupImportLightroom = document.getElementById("backupImportLightroom");
const lrOptionsRow = document.getElementById("lrOptionsRow");
const backupLightroomExeInput = document.getElementById("backupLightroomExeInput");
const backupLightroomWatchedFolder = document.getElementById("backupLightroomWatchedFolder");
const browseBackupDestBtn = document.getElementById("browseBackupDestBtn");
const browseLrWatchedBtn = document.getElementById("browseLrWatchedBtn");

const openBackupModalBtn = document.getElementById("openBackupModalBtn");
const openSettingsBtn = document.getElementById("openSettingsBtn");
const openShortcutsBtn = document.getElementById("openShortcutsBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const geminiApiKeyInput = document.getElementById("geminiApiKeyInput");
const settingsDefaultDest = document.getElementById("settingsDefaultDest");
const settingsDefaultLrWatched = document.getElementById("settingsDefaultLrWatched");

const emptyWorkspace = document.getElementById("emptyWorkspace");
const workspaceActive = document.getElementById("workspaceActive");

const toggleSessionDrawerBtn = document.getElementById("toggleSessionDrawerBtn");
const sessionDrawer = document.getElementById("sessionDrawer");
const sessionChevron = document.getElementById("sessionChevron");
const summaryPhotographer = document.getElementById("summaryPhotographer");
const summaryEvent = document.getElementById("summaryEvent");
const summaryDate = document.getElementById("summaryDate");
const summaryLocation = document.getElementById("summaryLocation");

const prevPhotoBtn = document.getElementById("prevPhotoBtn");
const nextPhotoBtn = document.getElementById("nextPhotoBtn");
const currentPhotoTitle = document.getElementById("currentPhotoTitle");
const currentPhotoRes = document.getElementById("currentPhotoRes");
const currentPhotoMP = document.getElementById("currentPhotoMP");
const currentPhotoSize = document.getElementById("currentPhotoSize");
const currentPhotoClassification = document.getElementById("currentPhotoClassification");
const currentPhotoStatus = document.getElementById("currentPhotoStatus");

const photoViewport = document.getElementById("photoViewport");
const photoViewerImg = document.getElementById("photoViewerImg");
const zoomLevelBadge = document.getElementById("zoomLevelBadge");

const zoomInBtn = document.getElementById("zoomInBtn");
const zoomOutBtn = document.getElementById("zoomOutBtn");
const zoom100Btn = document.getElementById("zoom100Btn");
const rotateBtn = document.getElementById("rotateBtn");
const resetZoomBtn = document.getElementById("resetZoomBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");

const exifCamera = document.getElementById("exifCamera");
const exifLens = document.getElementById("exifLens");
const exifExposure = document.getElementById("exifExposure");
const exifFocal = document.getElementById("exifFocal");
const exifDate = document.getElementById("exifDate");
const exifGps = document.getElementById("exifGps");

const aiSuggestBtn = document.getElementById("aiSuggestBtn");
const clearTagsBtn = document.getElementById("clearTagsBtn");
const batchRenameBtn = document.getElementById("batchRenameBtn");
const applyToBelowBtn = document.getElementById("applyToBelowBtn");

const unsavedIndicator = document.getElementById("unsavedIndicator");
const unsavedIndicatorText = document.getElementById("unsavedIndicatorText");

const photographerInput = document.getElementById("photographerInput");
const eventNameInput = document.getElementById("eventNameInput");
const locationInput = document.getElementById("locationInput");
const locationPresets = document.getElementById("locationPresets");
const eventDateInput = document.getElementById("eventDateInput");

const customTagInput = document.getElementById("customTagInput");
const customTagsContainer = document.getElementById("customTagsContainer");
const summaryInput = document.getElementById("summaryInput");

const lightboxModal = document.getElementById("lightboxModal");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxClose = document.getElementById("lightboxClose");
const toastContainer = document.getElementById("toastContainer");

// Initialize Application
document.addEventListener("DOMContentLoaded", () => {
  loadPersistedSettings();
  setupEventListeners();
  setupImageViewerControls();
  initMap();
  updateSessionSummaryStrip();
  syncLightroomRowVisibility();
});

// ── LocalStorage Settings Persistence ────────────────────────────────────────
function getPersistedSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function savePersistedSettings(patch) {
  const current = getPersistedSettings();
  const next = { ...current, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (e) {
    console.warn("Could not save settings to localStorage:", e);
  }
}

function loadPersistedSettings() {
  const s = getPersistedSettings();
  if (s.lastFolder && folderInput) folderInput.value = s.lastFolder;
  if (s.geminiApiKey && geminiApiKeyInput) geminiApiKeyInput.value = s.geminiApiKey;
  if (s.backupDestination) {
    if (backupDestinationInput) backupDestinationInput.value = s.backupDestination;
    if (settingsDefaultDest) settingsDefaultDest.value = s.backupDestination;
  }
  if (s.lrWatchedFolder) {
    if (backupLightroomWatchedFolder) backupLightroomWatchedFolder.value = s.lrWatchedFolder;
    if (settingsDefaultLrWatched) settingsDefaultLrWatched.value = s.lrWatchedFolder;
  }
  if (s.lrExePath && backupLightroomExeInput) {
    backupLightroomExeInput.value = s.lrExePath;
  }
}

// ── Modal & Confirmation Helpers ─────────────────────────────────────────────
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("hidden");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
}

function closeAllModals() {
  document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
}

function showConfirmModal(title, message, okLabel = "Confirm", isDanger = false) {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirmModal");
    const titleEl = document.getElementById("confirmModalTitle");
    const msgEl = document.getElementById("confirmModalMessage");
    const okBtn = document.getElementById("confirmOkBtn");
    const cancelBtn = document.getElementById("confirmCancelBtn");
    const cancelX = document.getElementById("confirmCancelX");

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = okLabel;
    okBtn.className = isDanger ? "btn btn-subtle-danger" : "btn btn-primary";

    const cleanup = (val) => {
      modal.classList.add("hidden");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      cancelX.removeEventListener("click", onCancel);
      resolve(val);
    };

    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    cancelX.addEventListener("click", onCancel);
    modal.classList.remove("hidden");
    okBtn.focus();
  });
}

// ── Auto-Save Indicator & Debouncer ──────────────────────────────────────────
let autoSaveTimer = null;

function setSaveStatus(state, label) {
  if (unsavedIndicator) {
    unsavedIndicator.classList.remove("saved", "dirty", "saving");
    unsavedIndicator.classList.add(state);
  }
  if (unsavedIndicatorText) unsavedIndicatorText.textContent = label;
}

function markDirty() {
  if (appState.currentPhotoIndex === -1) return;
  appState.isDirty = true;
  setSaveStatus("dirty", "Unsaved changes...");
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = null;
    saveCurrentTagsSilent();
  }, 600);
}

function markSaved() {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
  appState.isDirty = false;
  setSaveStatus("saved", "Auto-saved");
}

async function flushPendingAutoSave() {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
  if (appState.isDirty && appState.currentPhotoIndex !== -1) {
    await saveCurrentTagsSilent();
  }
}

// ── Native Folder Browser ────────────────────────────────────────────────────
async function browseLocalFolder(targetInput, title = "Select Folder", autoScan = false) {
  try {
    const resp = await fetch("/api/browse-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        initial_dir: targetInput ? targetInput.value.trim() : ""
      })
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Could not open folder picker");
    if (data.status === "selected" && data.path && targetInput) {
      targetInput.value = data.path;
      targetInput.dispatchEvent(new Event("input"));
      if (autoScan) {
        await scanFolder();
      }
    }
  } catch (err) {
    showToast("Folder picker error: " + err.message, "error");
  }
}

// ── Session Summary Strip & Drawer ───────────────────────────────────────────
function updateSessionSummaryStrip() {
  if (summaryPhotographer) summaryPhotographer.textContent = (photographerInput && photographerInput.value.trim()) || "Not set";
  if (summaryEvent) summaryEvent.textContent = (eventNameInput && eventNameInput.value.trim()) || "Not set";
  if (summaryDate) summaryDate.textContent = (eventDateInput && eventDateInput.value) || "Auto";
  if (summaryLocation) summaryLocation.textContent = (locationInput && locationInput.value.trim()) || "Not set";
}

function toggleSessionDrawer(forceState) {
  if (!sessionDrawer) return;
  const shouldOpen = typeof forceState === "boolean" ? forceState : sessionDrawer.classList.contains("hidden");
  sessionDrawer.classList.toggle("hidden", !shouldOpen);
  if (sessionChevron) sessionChevron.classList.toggle("open", shouldOpen);
  if (toggleSessionDrawerBtn) toggleSessionDrawerBtn.setAttribute("aria-expanded", String(shouldOpen));

  // Fix Leaflet gray tiles whenever the map container becomes visible
  if (shouldOpen && appState.map) {
    setTimeout(() => {
      appState.map.invalidateSize();
    }, 80);
  }
}

function syncLightroomRowVisibility() {
  if (!backupImportLightroom || !lrOptionsRow) return;
  lrOptionsRow.classList.toggle("hidden", !backupImportLightroom.checked);
}

// ── Event Listeners ──────────────────────────────────────────────────────────
function setupEventListeners() {
  if (scanBtn) scanBtn.addEventListener("click", scanFolder);
  if (browseFolderBtn) {
    browseFolderBtn.addEventListener("click", () => browseLocalFolder(folderInput, "Select Photo Folder", true));
  }
  if (folderInput) {
    folderInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        scanFolder();
      }
    });
  }

  if (browseBackupDestBtn) {
    browseBackupDestBtn.addEventListener("click", () => browseLocalFolder(backupDestinationInput, "Select External Backup Destination"));
  }
  if (browseLrWatchedBtn) {
    browseLrWatchedBtn.addEventListener("click", () => browseLocalFolder(backupLightroomWatchedFolder, "Select Lightroom Auto-Import Watched Folder"));
  }

  if (filterInput) filterInput.addEventListener("input", renderPhotoList);

  // Quick status filter chips
  if (sidebarFilterChips) {
    sidebarFilterChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".filter-chip");
      if (!chip) return;
      sidebarFilterChips.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      appState.statusFilter = chip.dataset.filter || "all";
      renderPhotoList();
    });
  }

  // Modal triggers & close buttons
  if (openBackupModalBtn) {
    openBackupModalBtn.addEventListener("click", () => {
      updateBackupMarkedBadges();
      // Auto-suggest folder name from event date & name if empty
      if (backupFolderNameInput && !backupFolderNameInput.value.trim()) {
        const dt = (eventDateInput && eventDateInput.value) || new Date().toISOString().slice(0, 10);
        const ev = (eventNameInput && eventNameInput.value.trim().replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")) || "Photo_Selection";
        backupFolderNameInput.value = `${dt}_${ev}`;
      }
      openModal("backupModal");
    });
  }
  if (openSettingsBtn) openSettingsBtn.addEventListener("click", () => openModal("settingsModal"));
  if (openShortcutsBtn) openShortcutsBtn.addEventListener("click", () => openModal("shortcutsModal"));

  if (saveSettingsBtn) {
    saveSettingsBtn.addEventListener("click", () => {
      const apiKey = geminiApiKeyInput ? geminiApiKeyInput.value.trim() : "";
      const defaultDest = settingsDefaultDest ? settingsDefaultDest.value.trim() : "";
      const defaultLr = settingsDefaultLrWatched ? settingsDefaultLrWatched.value.trim() : "";

      savePersistedSettings({
        geminiApiKey: apiKey,
        backupDestination: defaultDest,
        lrWatchedFolder: defaultLr
      });

      if (defaultDest && backupDestinationInput) backupDestinationInput.value = defaultDest;
      if (defaultLr && backupLightroomWatchedFolder) backupLightroomWatchedFolder.value = defaultLr;

      closeModal("settingsModal");
      showToast("Studio settings saved.");
    });
  }

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });

  // Backdrop click closes modals (except confirmModal which uses explicit buttons)
  document.querySelectorAll(".modal").forEach((modal) => {
    if (modal.id === "confirmModal") return;
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  });

  // Session drawer toggle & live summary sync
  if (toggleSessionDrawerBtn) {
    toggleSessionDrawerBtn.addEventListener("click", () => toggleSessionDrawer());
  }
  [photographerInput, eventNameInput, eventDateInput, locationInput].forEach((inp) => {
    if (!inp) return;
    inp.addEventListener("input", () => {
      updateSessionSummaryStrip();
      markDirty();
    });
  });

  // Lightroom row visibility toggle
  if (backupImportLightroom) {
    backupImportLightroom.addEventListener("change", syncLightroomRowVisibility);
  }

  // Photo actions
  if (prevPhotoBtn) prevPhotoBtn.addEventListener("click", selectPrevPhoto);
  if (nextPhotoBtn) nextPhotoBtn.addEventListener("click", selectNextPhoto);
  if (aiSuggestBtn) aiSuggestBtn.addEventListener("click", runAISuggestion);
  if (clearTagsBtn) clearTagsBtn.addEventListener("click", clearAllPostTags);
  if (batchRenameBtn) batchRenameBtn.addEventListener("click", batchRenamePhotos);
  if (applyToBelowBtn) applyToBelowBtn.addEventListener("click", applyTagsToBelow);
  if (selectAllBackup) selectAllBackup.addEventListener("change", toggleSelectAllBackup);
  if (markBackupBtn) markBackupBtn.addEventListener("click", toggleCurrentPhotoBackupMark);
  if (startBackupBtn) startBackupBtn.addEventListener("click", executeBackup);
  if (summaryInput) summaryInput.addEventListener("input", markDirty);

  // Pill selectors
  setupPillGroup("classificationOptions", false);
  setupPillGroup("timeOfDayOptions", true);
  setupPillGroup("engagementOptions", true);
  setupPillGroup("shotTypeOptions", true);
  setupPillGroup("movementOptions", true);
  setupPillGroup("lightingOptions", true);
  setupPillGroup("moodOptions", true);
  setupPillGroup("emotionOptions", true);

  // "+ Custom" inline toggle buttons
  document.querySelectorAll(".btn-toggle-custom").forEach((btn) => {
    btn.addEventListener("click", () => {
      const row = document.getElementById(btn.dataset.target);
      if (!row) return;
      row.classList.toggle("hidden");
      if (!row.classList.contains("hidden")) {
        const inp = row.querySelector("input");
        if (inp) inp.focus();
      }
    });
  });

  // Preset location buttons
  if (locationPresets) {
    locationPresets.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locName = btn.dataset.name;
        const lat = parseFloat(btn.dataset.lat);
        const lng = parseFloat(btn.dataset.lng);
        locationInput.value = locName;
        updateMapMarker(lat, lng, locName);
        updateSessionSummaryStrip();
        markDirty();
      });
    });
  }

  // Category-level custom tag inputs & buttons
  document.querySelectorAll(".inline-tag-input").forEach((input) => {
    const group = input.dataset.group;
    const isMulti = input.dataset.multi === "true";
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && input.value.trim() !== "") {
        e.preventDefault();
        addCategoryCustomTag(group, input.id, isMulti);
      }
    });
  });

  const inlineAddMap = [
    ["addClassificationBtn", "classificationOptions", "addClassificationInput", false],
    ["addEngagementBtn", "engagementOptions", "addEngagementInput", true],
    ["addShotTypeBtn", "shotTypeOptions", "addShotTypeInput", true],
    ["addMovementBtn", "movementOptions", "addMovementInput", true],
    ["addLightingBtn", "lightingOptions", "addLightingInput", true],
    ["addMoodBtn", "moodOptions", "addMoodInput", true],
    ["addEmotionBtn", "emotionOptions", "addEmotionInput", true]
  ];
  inlineAddMap.forEach(([btnId, groupId, inputId, isMulti]) => {
    const btn = document.getElementById(btnId);
    if (btn) btn.addEventListener("click", () => addCategoryCustomTag(groupId, inputId, isMulti));
  });

  // Custom freeform tags
  if (customTagInput) {
    customTagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && customTagInput.value.trim() !== "") {
        e.preventDefault();
        addCustomTag(customTagInput.value.trim());
        customTagInput.value = "";
      }
    });
  }

  // Lightbox close
  if (lightboxClose) {
    lightboxClose.addEventListener("click", () => closeModal("lightboxModal"));
  }

  // Global Keyboard Shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllModals();
      return;
    }

    const inField = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
    if (inField) return;

    if (e.key === "?") {
      e.preventDefault();
      openModal("shortcutsModal");
      return;
    }

    if (appState.currentPhotoIndex === -1) return;

    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      saveCurrentTags();
    } else if (e.key === "b" || e.key === "B") {
      e.preventDefault();
      toggleCurrentPhotoBackupMark();
    } else if (e.key === "a" || e.key === "A") {
      e.preventDefault();
      runAISuggestion();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      rotateImage();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      openLightbox();
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "j") {
      e.preventDefault();
      selectNextPhoto();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "k") {
      e.preventDefault();
      selectPrevPhoto();
    }
  });
}

// ── Interactive Image Viewer Controls ────────────────────────────────────────
function setupImageViewerControls() {
  zoomInBtn.addEventListener("click", () => applyZoom(1.25));
  zoomOutBtn.addEventListener("click", () => applyZoom(0.8));
  zoom100Btn.addEventListener("click", setZoom100);
  rotateBtn.addEventListener("click", rotateImage);
  resetZoomBtn.addEventListener("click", resetZoom);
  fullscreenBtn.addEventListener("click", openLightbox);

  photoViewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.85;
    applyZoom(factor);
  });

  photoViewport.addEventListener("dblclick", () => {
    if (appState.zoomState.scale > 1.05) resetZoom();
    else setZoom100();
  });

  photoViewport.addEventListener("mousedown", (e) => {
    if (appState.zoomState.scale <= 1) return;
    appState.zoomState.isDragging = true;
    appState.zoomState.startX = e.clientX - appState.zoomState.translateX;
    appState.zoomState.startY = e.clientY - appState.zoomState.translateY;
    photoViewport.style.cursor = "grabbing";
  });

  window.addEventListener("mousemove", (e) => {
    if (!appState.zoomState.isDragging) return;
    appState.zoomState.translateX = e.clientX - appState.zoomState.startX;
    appState.zoomState.translateY = e.clientY - appState.zoomState.startY;
    updateImageTransform();
  });

  window.addEventListener("mouseup", () => {
    appState.zoomState.isDragging = false;
    photoViewport.style.cursor = "grab";
  });
}

function applyZoom(factor) {
  let newScale = appState.zoomState.scale * factor;
  newScale = Math.max(0.5, Math.min(newScale, 6.0));
  appState.zoomState.scale = newScale;
  updateImageTransform();
}

// True 1:1 pixel zoom relative to rendered image size
function setZoom100() {
  const natW = photoViewerImg.naturalWidth || 0;
  const renW = photoViewerImg.clientWidth || 0;
  let targetScale = 2.0;
  if (natW > 0 && renW > 0) {
    targetScale = Math.max(1.25, Math.min(natW / renW, 5.0));
  }
  appState.zoomState.scale = targetScale;
  appState.zoomState.translateX = 0;
  appState.zoomState.translateY = 0;
  updateImageTransform();
}

function rotateImage() {
  appState.zoomState.rotation = (appState.zoomState.rotation + 90) % 360;
  updateImageTransform();
}

function resetZoom() {
  appState.zoomState.scale = 1.0;
  appState.zoomState.rotation = 0;
  appState.zoomState.translateX = 0;
  appState.zoomState.translateY = 0;
  updateImageTransform();
}

function updateImageTransform() {
  const { scale, rotation, translateX, translateY } = appState.zoomState;
  photoViewerImg.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale}) rotate(${rotation}deg)`;
  if (zoomLevelBadge) {
    zoomLevelBadge.textContent = Math.abs(scale - 1) < 0.02 ? "Fit" : `${Math.round(scale * 100)}%`;
  }
}

function openLightbox() {
  lightboxImg.src = photoViewerImg.src;
  openModal("lightboxModal");
}

// ── Leaflet Interactive Location Map ─────────────────────────────────────────
function initMap() {
  const defaultLat = 6.9328;
  const defaultLng = 79.8436;

  appState.map = L.map("mapContainer").setView([defaultLat, defaultLng], 14);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap"
  }).addTo(appState.map);

  appState.marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(appState.map);

  appState.map.on("click", (e) => {
    const { lat, lng } = e.latlng;
    updateMapMarker(lat, lng, `Pinned: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    markDirty();
  });

  appState.marker.on("dragend", () => {
    const pos = appState.marker.getLatLng();
    updateMapMarker(pos.lat, pos.lng, `Pinned: ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`);
    markDirty();
  });
}

function updateMapMarker(lat, lng, title) {
  if (!appState.map || !appState.marker) return;
  appState.marker.setLatLng([lat, lng]);
  appState.map.panTo([lat, lng]);
  if (title) appState.marker.bindPopup(title).openPopup();
}

// ── Scan Directory ───────────────────────────────────────────────────────────
async function scanFolder() {
  const folderPath = folderInput.value.trim();
  if (!folderPath) {
    showToast("Please enter a folder path or click Browse.", "error");
    return;
  }

  scanBtn.disabled = true;
  scanBtn.innerHTML = "<span>Scanning...</span>";

  try {
    const resp = await fetch("/api/scan-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_path: folderPath }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Failed to scan folder");

    appState.currentFolder = data.folder;
    appState.photos = data.photos;
    appState.markedPhotoPaths.clear();
    appState.currentPhotoIndex = -1;
    savePersistedSettings({ lastFolder: folderPath });

    // Auto-detect Photographer, Event Name, Location, and Event Date
    if (appState.photos.length > 0) {
      const withPhotog = appState.photos.find((p) => p.photographer_name);
      if (withPhotog && photographerInput) photographerInput.value = withPhotog.photographer_name;

      const withEvent = appState.photos.find((p) => p.event_name);
      if (withEvent && eventNameInput) eventNameInput.value = withEvent.event_name;

      const withLoc = appState.photos.find((p) => p.location);
      if (withLoc && locationInput) locationInput.value = withLoc.location;

      const withDate = appState.photos.find((p) => p.event_date || (p.exif_info && p.exif_info.date_taken));
      if (withDate && eventDateInput) {
        eventDateInput.value = withDate.event_date || (withDate.exif_info ? withDate.exif_info.date_taken : "");
      }
      updateSessionSummaryStrip();
    }

    renderPhotoList();

    if (appState.photos.length > 0) {
      emptyWorkspace.classList.add("hidden");
      workspaceActive.classList.remove("hidden");
      await selectPhoto(0);
    } else {
      emptyWorkspace.classList.remove("hidden");
      workspaceActive.classList.add("hidden");
    }

    showToast(`Scanned ${data.count} photo(s) successfully.`);
  } catch (err) {
    showToast("Scan Error: " + err.message, "error");
  } finally {
    scanBtn.disabled = false;
    scanBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg><span>Open</span>';
  }
}

// ── Sidebar Photo List & Rich Filtering ──────────────────────────────────────
function photoMatchesSearch(p, q) {
  if (!q) return true;
  const parts = [
    p.photo_name,
    p.location,
    p.summary,
    p.photographer_name,
    p.event_name,
    p.exif_info && p.exif_info.camera_make,
    p.exif_info && p.exif_info.camera_model,
    p.exif_info && p.exif_info.lens,
    ...(Array.isArray(p.classification_level) ? p.classification_level : [p.classification_level]),
    ...(Array.isArray(p.engagement_type) ? p.engagement_type : [p.engagement_type]),
    ...(Array.isArray(p.shot_type) ? p.shot_type : [p.shot_type]),
    ...(Array.isArray(p.movement_action) ? p.movement_action : [p.movement_action]),
    ...(Array.isArray(p.environment_lighting) ? p.environment_lighting : [p.environment_lighting]),
    ...(Array.isArray(p.mood) ? p.mood : [p.mood]),
    ...(Array.isArray(p.emotions) ? p.emotions : [p.emotions]),
    ...(Array.isArray(p.custom_tags) ? p.custom_tags : [p.custom_tags]),
  ];
  return parts.some((v) => v && String(v).toLowerCase().includes(q));
}

function renderPhotoList(scrollActive = false) {
  const filterText = filterInput.value.toLowerCase().trim();

  // Compute global tagged count accurately regardless of active filter
  let totalTaggedNum = 0;
  appState.photos.forEach((p) => {
    const t = isPhotoIndividuallyTagged(p);
    p.is_tagged = t;
    p.is_marked_backup = appState.markedPhotoPaths.has(p.photo_path || p.video_path);
    if (t) totalTaggedNum++;
  });

  const filtered = appState.photos.filter((p) => {
    if (appState.statusFilter === "tagged" && !p.is_tagged) return false;
    if (appState.statusFilter === "untagged" && p.is_tagged) return false;
    if (appState.statusFilter === "marked" && !p.is_marked_backup) return false;
    return photoMatchesSearch(p, filterText);
  });

  photoList.innerHTML = "";

  if (filtered.length === 0) {
    photoList.innerHTML = '<div class="empty-state">No matching photos found.</div>';
  } else {
    filtered.forEach((p) => {
      const originalIndex = appState.photos.indexOf(p);
      const pName = p.photo_name || p.video_name;
      const isTagged = p.is_tagged;
      const isMarkedBackup = p.is_marked_backup;

      const item = document.createElement("div");
      item.className = `video-item ${originalIndex === appState.currentPhotoIndex ? "active" : ""} ${isMarkedBackup ? "marked" : ""}`;
      item.dataset.index = originalIndex;

      item.innerHTML = `
        <label class="backup-mark-toggle" title="Mark for backup">
          <input type="checkbox" class="sidebar-backup-checkbox" data-index="${originalIndex}" ${isMarkedBackup ? "checked" : ""} />
          <span class="backup-mark-icon">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z" fill="currentColor"/>
            </svg>
          </span>
        </label>
        <img class="video-thumb" src="${p.thumbnail_url}" alt="thumb" loading="lazy" />
        <div class="video-item-info">
          <div class="video-item-title" title="${pName}">${pName}</div>
          <div class="video-item-sub">
            <span>${p.resolution || ""} ${p.file_size_mb ? p.file_size_mb + " MB" : ""}</span>
            ${isTagged ? '<span class="badge-tagged">Tagged</span>' : ''}
          </div>
        </div>
      `;

      item.addEventListener("click", (e) => {
        if (
          e.target.classList.contains("sidebar-backup-checkbox") ||
          e.target.closest(".backup-mark-toggle")
        ) return;
        selectPhoto(originalIndex);
      });

      const chk = item.querySelector(".sidebar-backup-checkbox");
      chk.addEventListener("change", (e) => {
        e.stopPropagation();
        togglePhotoBackupMark(originalIndex, chk.checked);
      });

      photoList.appendChild(item);
    });
  }

  taggedCount.textContent = totalTaggedNum;
  totalCount.textContent = appState.photos.length;
  updateBackupMarkedBadges();

  if (scrollActive) {
    const activeEl = photoList.querySelector(".video-item.active");
    if (activeEl) activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

// ── Photo Selection Logic ────────────────────────────────────────────────────
async function selectPhoto(index) {
  if (index < 0 || index >= appState.photos.length) return;

  if (appState.currentPhotoIndex !== -1 && appState.currentPhotoIndex !== index) {
    await flushPendingAutoSave();
  }

  appState.currentPhotoIndex = index;
  const p = appState.photos[index];
  const pName = p.photo_name || p.video_name;

  currentPhotoTitle.textContent = pName;
  currentPhotoTitle.title = pName;
  currentPhotoRes.textContent = p.resolution || "Unknown";
  currentPhotoMP.textContent = p.megapixels || "";
  currentPhotoSize.textContent = p.file_size_mb ? `${p.file_size_mb} MB` : "";

  if (prevPhotoBtn) prevPhotoBtn.disabled = index <= 0;
  if (nextPhotoBtn) nextPhotoBtn.disabled = index >= appState.photos.length - 1;

  updateHeaderClassificationBadge(p.classification_level);
  updateHeaderStatusBadge(p);
  updateMarkBackupButtonState(p.photo_path || p.video_path);

  photoViewerImg.src = p.preview_url || p.thumbnail_url;
  resetZoom();

  // EXIF Display
  if (p.exif_info) {
    const ex = p.exif_info;
    exifCamera.textContent = [ex.camera_make, ex.camera_model].filter(Boolean).join(" ") || "Unknown";
    exifLens.textContent = ex.lens || "N/A";
    const expParts = [ex.aperture, ex.shutter_speed, ex.iso ? `ISO ${ex.iso}` : ""].filter(Boolean);
    exifExposure.textContent = expParts.length > 0 ? expParts.join(" • ") : "N/A";
    exifFocal.textContent = ex.focal_length || "N/A";
    exifDate.textContent = ex.date_taken || "N/A";

    if (ex.gps && ex.gps.lat && ex.gps.lng) {
      exifGps.textContent = `${ex.gps.lat.toFixed(4)}, ${ex.gps.lng.toFixed(4)}`;
      updateMapMarker(ex.gps.lat, ex.gps.lng, `EXIF GPS (${ex.gps.lat.toFixed(4)}, ${ex.gps.lng.toFixed(4)})`);
    } else {
      exifGps.textContent = "N/A";
    }
  } else {
    exifCamera.textContent = "N/A";
    exifLens.textContent = "N/A";
    exifExposure.textContent = "N/A";
    exifFocal.textContent = "N/A";
    exifDate.textContent = "N/A";
    exifGps.textContent = "N/A";
  }

  // Populate Form Fields
  const clsVal = (Array.isArray(p.classification_level) && p.classification_level.length > 0)
    ? p.classification_level
    : ["Unclassified"];
  setPillValues("classificationOptions", clsVal, true);

  if (photographerInput && p.photographer_name) photographerInput.value = p.photographer_name;
  if (eventNameInput && p.event_name) eventNameInput.value = p.event_name;
  if (locationInput && p.location) locationInput.value = p.location;

  if (eventDateInput) {
    if (p.event_date) eventDateInput.value = p.event_date;
    else if (p.exif_info && p.exif_info.date_taken && !eventDateInput.value) {
      eventDateInput.value = p.exif_info.date_taken;
    }
  }
  updateSessionSummaryStrip();

  setPillValues("timeOfDayOptions", p.time_of_day, true);
  setPillValues("engagementOptions", p.engagement_type, true);
  setPillValues("shotTypeOptions", p.shot_type, true);
  setPillValues("movementOptions", p.movement_action, true);
  setPillValues("lightingOptions", p.environment_lighting, true);
  setPillValues("moodOptions", p.mood, true);
  setPillValues("emotionOptions", p.emotions, true);

  summaryInput.value = p.summary || "";
  appState.customTags = Array.isArray(p.custom_tags) ? [...p.custom_tags] : [];
  renderCustomTags();

  if (p.location_coords && p.location_coords.lat && p.location_coords.lng) {
    updateMapMarker(p.location_coords.lat, p.location_coords.lng, p.location);
  } else if (!p.exif_info || !p.exif_info.gps) {
    updateMapMarker(6.9328, 79.8436, "Presidential Secretariat, Colombo 01");
  }

  markSaved();
  renderPhotoList(true);
}

function selectNextPhoto() {
  if (appState.currentPhotoIndex < appState.photos.length - 1) {
    selectPhoto(appState.currentPhotoIndex + 1);
  }
}

function selectPrevPhoto() {
  if (appState.currentPhotoIndex > 0) {
    selectPhoto(appState.currentPhotoIndex - 1);
  }
}

// ── Pill Selector Helpers ────────────────────────────────────────────────────
function setupPillGroup(containerId, isMulti = true) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".opt-btn");
    if (!btn) return;

    if (isMulti) {
      const next = !btn.classList.contains("selected");
      btn.classList.toggle("selected", next);
      btn.classList.toggle("active", next);
      btn.setAttribute("aria-pressed", String(next));
    } else {
      container.querySelectorAll(".opt-btn").forEach((b) => {
        b.classList.remove("selected", "active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("selected", "active");
      btn.setAttribute("aria-pressed", "true");
      if (containerId === "classificationOptions") {
        updateHeaderClassificationBadge([btn.dataset.val]);
      }
    }
    markDirty();
  });
}

function getPillValues(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return [];
  const selected = [];
  container.querySelectorAll(".opt-btn.selected, .opt-btn.active").forEach((btn) => {
    selected.push(btn.dataset.val);
  });
  return selected;
}

function setPillValues(containerId, values, appendIfMissing = true) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.querySelectorAll(".custom-added-pill").forEach((pill) => pill.remove());

  const valArray = Array.isArray(values) ? values : (values ? [values] : []);
  const normalizedVals = valArray.map((v) => String(v).trim().toLowerCase());
  const matchedNorms = new Set();

  container.querySelectorAll(".opt-btn").forEach((btn) => {
    const btnVal = String(btn.dataset.val || "").trim().toLowerCase();
    const isSel = normalizedVals.includes(btnVal);
    btn.classList.toggle("selected", isSel);
    btn.classList.toggle("active", isSel);
    btn.setAttribute("aria-pressed", String(isSel));
    if (isSel) matchedNorms.add(btnVal);
  });

  if (appendIfMissing) {
    valArray.forEach((v) => {
      const vStr = String(v).trim();
      const norm = vStr.toLowerCase();
      if (norm && !matchedNorms.has(norm)) {
        const newBtn = document.createElement("button");
        newBtn.type = "button";
        newBtn.className = "opt-btn selected active custom-added-pill";
        newBtn.dataset.val = vStr;
        newBtn.setAttribute("aria-pressed", "true");
        newBtn.textContent = vStr;
        container.appendChild(newBtn);
      }
    });
  }
}

function addCategoryCustomTag(groupContainerId, inputId, isMulti = true) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;

  const container = document.getElementById(groupContainerId);
  if (!container) return;

  let existing = null;
  container.querySelectorAll(".opt-btn").forEach((b) => {
    if (b.dataset.val.toLowerCase() === val.toLowerCase()) existing = b;
  });

  if (!isMulti) {
    container.querySelectorAll(".opt-btn").forEach((b) => {
      b.classList.remove("selected", "active");
      b.setAttribute("aria-pressed", "false");
    });
  }

  if (existing) {
    existing.classList.add("selected", "active");
    existing.setAttribute("aria-pressed", "true");
  } else {
    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "opt-btn selected active custom-added-pill";
    newBtn.dataset.val = val;
    newBtn.setAttribute("aria-pressed", "true");
    newBtn.textContent = val;
    container.appendChild(newBtn);
  }

  input.value = "";
  markDirty();
}

// ── Custom Freeform Tags ─────────────────────────────────────────────────────
function renderCustomTags() {
  customTagsContainer.innerHTML = "";
  appState.customTags.forEach((tag, idx) => {
    const tagEl = document.createElement("span");
    tagEl.className = "custom-tag-pill";
    const textNode = document.createTextNode(tag);
    const removeBtn = document.createElement("span");
    removeBtn.className = "custom-pill-remove";
    removeBtn.innerHTML = "&times;";
    removeBtn.title = "Remove tag";
    removeBtn.addEventListener("click", () => removeCustomTag(idx));
    tagEl.appendChild(textNode);
    tagEl.appendChild(removeBtn);
    customTagsContainer.appendChild(tagEl);
  });
}

function addCustomTag(tag) {
  if (!tag) return;
  if (!appState.customTags.includes(tag)) {
    appState.customTags.push(tag);
    renderCustomTags();
    markDirty();
  }
}

function removeCustomTag(idx) {
  appState.customTags.splice(idx, 1);
  renderCustomTags();
  markDirty();
}

// ── Save Tags ────────────────────────────────────────────────────────────────
function buildCurrentPayload(p) {
  const pPath = p.photo_path || p.video_path;
  const latLng = appState.marker ? appState.marker.getLatLng() : null;
  return {
    photo_path: pPath,
    video_path: pPath,
    classification_level: getPillValues("classificationOptions"),
    event_date: eventDateInput ? eventDateInput.value : "",
    photographer_name: photographerInput ? photographerInput.value.trim() : "",
    event_name: eventNameInput ? eventNameInput.value.trim() : "",
    time_of_day: getPillValues("timeOfDayOptions"),
    engagement_type: getPillValues("engagementOptions"),
    shot_type: getPillValues("shotTypeOptions"),
    movement_action: getPillValues("movementOptions"),
    environment_lighting: getPillValues("lightingOptions"),
    mood: getPillValues("moodOptions"),
    emotions: getPillValues("emotionOptions"),
    location: locationInput ? locationInput.value.trim() : "",
    location_coords: latLng ? { lat: latLng.lat, lng: latLng.lng } : null,
    custom_tags: [...appState.customTags],
    summary: summaryInput.value.trim()
  };
}

async function saveCurrentTags() {
  if (appState.currentPhotoIndex === -1) return;
  const ok = await saveCurrentTagsSilent();
  if (ok) showToast("Saved & XMP exported.");
}

async function saveCurrentTagsSilent() {
  if (appState.currentPhotoIndex === -1) return false;
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
  const p = appState.photos[appState.currentPhotoIndex];
  const payload = buildCurrentPayload(p);
  setSaveStatus("saving", "Saving...");
  try {
    const resp = await fetch("/api/save-tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Failed to save tags");

    Object.assign(p, payload);
    markSaved();
    renderPhotoList();
    updateHeaderClassificationBadge(p.classification_level);
    updateHeaderStatusBadge(p);
    return true;
  } catch (e) {
    console.log("Auto-save warning:", e);
    setSaveStatus("dirty", "Save failed — retrying on edit");
    return false;
  }
}

// ── Clear / Rename / AI / Copy Below ─────────────────────────────────────────
async function clearAllPostTags() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pName = p.photo_name || p.video_name;

  const ok = await showConfirmModal(
    "Clear Photo Tags",
    `Remove all post-added tags for "${pName}"?\n\nCamera EXIF metadata (camera, lens, exposure, date taken) will be preserved.`,
    "Clear Tags",
    true
  );
  if (!ok) return;

  setPillValues("classificationOptions", ["Unclassified"], true);
  setPillValues("timeOfDayOptions", [], true);
  setPillValues("engagementOptions", [], true);
  setPillValues("shotTypeOptions", [], true);
  setPillValues("movementOptions", [], true);
  setPillValues("lightingOptions", [], true);
  setPillValues("moodOptions", [], true);
  setPillValues("emotionOptions", [], true);

  summaryInput.value = "";
  appState.customTags = [];
  renderCustomTags();

  await saveCurrentTags();
  showToast("All post-added tags cleared.", "info");
}

async function batchRenamePhotos() {
  await flushPendingAutoSave();
  const markedPhotos = appState.photos.filter((p) => p.is_marked_backup);
  const photosToRename = markedPhotos.length > 0
    ? markedPhotos
    : (appState.currentPhotoIndex !== -1 ? [appState.photos[appState.currentPhotoIndex]] : appState.photos);

  if (photosToRename.length === 0) {
    showToast("No photos loaded to rename.", "error");
    return;
  }

  const photog = photographerInput ? photographerInput.value.trim() : "";
  const evt = eventNameInput ? eventNameInput.value.trim() : "";

  const ok = await showConfirmModal(
    "Batch Rename Photos",
    `Rename ${photosToRename.length} photo(s) using format:\n[Date]_[Photographer]_[EventInitials]_[SeqNum].ext\n\nPhotographer: ${photog || "Photographer"}\nEvent Name: ${evt || "EVT"}`,
    "Rename Files"
  );
  if (!ok) return;

  try {
    const resp = await fetch("/api/rename-photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        photo_paths: photosToRename.map((p) => p.photo_path || p.video_path),
        photographer_name: photog,
        event_name: evt
      }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Rename failed");

    showToast(data.message);
    await scanFolder();
  } catch (err) {
    showToast("Batch Rename Error: " + err.message, "error");
  }
}

async function runAISuggestion() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pPath = p.photo_path || p.video_path;
  const apiKey = geminiApiKeyInput ? geminiApiKeyInput.value.trim() : "";

  aiSuggestBtn.disabled = true;
  aiSuggestBtn.innerHTML = "<span>Analyzing...</span>";

  try {
    const resp = await fetch("/api/ai-suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photo_path: pPath, video_path: pPath, api_key: apiKey }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "AI Suggestion failed");

    if (data.engagement_type) setPillValues("engagementOptions", data.engagement_type, true);
    if (data.shot_type) setPillValues("shotTypeOptions", data.shot_type, true);
    if (data.movement_action) setPillValues("movementOptions", data.movement_action, true);
    if (data.environment_lighting) setPillValues("lightingOptions", data.environment_lighting, true);
    if (data.mood) setPillValues("moodOptions", data.mood, true);
    if (data.emotions) setPillValues("emotionOptions", data.emotions, true);
    if (data.location && locationInput && !locationInput.value.trim()) {
      locationInput.value = data.location;
      updateSessionSummaryStrip();
    }
    if (data.summary) summaryInput.value = data.summary;

    await saveCurrentTagsSilent();
    renderPhotoList();
    updateHeaderStatusBadge(p);
    showToast(`AI suggestions applied (${data.source}).`);
  } catch (err) {
    showToast("AI Suggestion Error: " + err.message, "error");
  } finally {
    aiSuggestBtn.disabled = false;
    aiSuggestBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2L9.5 7.5L4 10l5.5 2.5L12 18l2.5-5.5L20 10l-5.5-2.5L12 2zm-7 14l-1.25 2.75L1 20l2.75 1.25L5 24l1.25-2.75L9 20l-2.75-1.25L5 16z"/></svg><span>AI Suggest</span>';
  }
}

async function applyTagsToBelow() {
  if (appState.currentPhotoIndex === -1) return;
  const targetPhotos = appState.photos.slice(appState.currentPhotoIndex + 1);

  if (targetPhotos.length === 0) {
    showToast("No photos below the current selection.", "info");
    return;
  }

  const ok = await showConfirmModal(
    "Copy Tags to Photos Below",
    `Apply the current photo's tags to ${targetPhotos.length} photo(s) below in the list?`,
    `Copy to ${targetPhotos.length} Photo(s)`
  );
  if (!ok) return;

  const sourceTags = buildCurrentPayload(appState.photos[appState.currentPhotoIndex]);
  let successCount = 0;

  for (const targetP of targetPhotos) {
    const pPath = targetP.photo_path || targetP.video_path;
    const payload = { ...sourceTags, photo_path: pPath, video_path: pPath };
    try {
      await fetch("/api/save-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      Object.assign(targetP, payload);
      successCount++;
    } catch (e) {
      console.log(`Error copying tags to ${targetP.photo_name}:`, e);
    }
  }

  renderPhotoList();
  showToast(`Copied tags to ${successCount} photo(s) below.`);
}

// ── Backup Marking & Execution ───────────────────────────────────────────────
function togglePhotoBackupMark(index, isMarked) {
  const p = appState.photos[index];
  const pPath = p.photo_path || p.video_path;
  if (isMarked) appState.markedPhotoPaths.add(pPath);
  else appState.markedPhotoPaths.delete(pPath);
  p.is_marked_backup = isMarked;
  updateBackupMarkedBadges();
  if (index === appState.currentPhotoIndex) updateMarkBackupButtonState(pPath);
  renderPhotoList();
}

function toggleCurrentPhotoBackupMark() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pPath = p.photo_path || p.video_path;
  const isMarked = appState.markedPhotoPaths.has(pPath);
  togglePhotoBackupMark(appState.currentPhotoIndex, !isMarked);
}

function toggleSelectAllBackup() {
  const isAllChecked = selectAllBackup.checked;
  appState.photos.forEach((p) => {
    const pPath = p.photo_path || p.video_path;
    p.is_marked_backup = isAllChecked;
    if (isAllChecked) appState.markedPhotoPaths.add(pPath);
    else appState.markedPhotoPaths.delete(pPath);
  });
  if (appState.currentPhotoIndex !== -1) {
    const cur = appState.photos[appState.currentPhotoIndex];
    updateMarkBackupButtonState(cur.photo_path || cur.video_path);
  }
  renderPhotoList();
}

function updateBackupMarkedBadges() {
  const count = appState.markedPhotoPaths.size;
  if (markedBackupBadge) markedBackupBadge.textContent = `${count} Marked`;
  if (backupNavCount) backupNavCount.textContent = count;
  if (backupSelectedCounter) backupSelectedCounter.textContent = count;
}

function updateMarkBackupButtonState(pPath) {
  const isMarked = appState.markedPhotoPaths.has(pPath);
  if (isMarked) {
    markBackupBtn.className = "btn btn-secondary btn-mark marked";
    markBackupBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3l7 3V5c0-1.1-.9-2-2-2z"/></svg><span>Marked</span>';
  } else {
    markBackupBtn.className = "btn btn-secondary btn-mark";
    markBackupBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3l7 3V5c0-1.1-.9-2-2-2z"/></svg><span>Mark Backup</span>';
  }
}

async function executeBackup() {
  // Always flush any pending unsaved edits on the current photo before backing up
  await flushPendingAutoSave();

  const destPath = backupDestinationInput.value.trim();
  const folderName = backupFolderNameInput.value.trim();
  const markedPaths = Array.from(appState.markedPhotoPaths);

  if (!destPath) {
    showToast("Please enter or browse an external backup destination path.", "error");
    return;
  }
  if (!folderName) {
    showToast("Please enter a new folder name for the backup.", "error");
    return;
  }
  if (markedPaths.length === 0) {
    showToast("No photos marked for backup. Mark photos in the sidebar first.", "error");
    return;
  }

  const embedMetadata = document.getElementById("backupEmbedMetadata")
    ? document.getElementById("backupEmbedMetadata").checked
    : true;
  const includeXmp = document.getElementById("backupIncludeXmp").checked;
  const includeMeta = document.getElementById("backupIncludeMeta").checked;
  const importLightroom = backupImportLightroom ? backupImportLightroom.checked : false;
  const lrExePath = backupLightroomExeInput ? backupLightroomExeInput.value.trim() : "";
  const lrWatchedFolder = backupLightroomWatchedFolder ? backupLightroomWatchedFolder.value.trim() : "";

  savePersistedSettings({
    backupDestination: destPath,
    lrExePath,
    lrWatchedFolder
  });

  const photog = photographerInput ? photographerInput.value.trim() : "";
  const evt = eventNameInput ? eventNameInput.value.trim() : "";

  startBackupBtn.disabled = true;
  startBackupBtn.innerHTML = "<span>Backing up &amp; Embedding...</span>";

  try {
    const resp = await fetch("/api/backup-photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        photo_paths: markedPaths,
        video_paths: markedPaths,
        destination_path: destPath,
        new_folder_name: folderName,
        photographer_name: photog,
        event_name: evt,
        embed_metadata: embedMetadata,
        include_xmp: includeXmp,
        include_meta_files: includeMeta,
        import_to_lightroom: importLightroom,
        lightroom_exe_path: lrExePath,
        lightroom_watched_folder: lrWatchedFolder
      }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Backup failed");

    backupStatusBanner.className = "backup-status-banner success";
    backupStatusBanner.textContent = data.message;
    backupStatusBanner.classList.remove("hidden");
    showToast("Backup complete!" + (embedMetadata ? ` Embedded metadata into ${data.embedded_count} photo(s).` : ""));

    await scanFolder();
  } catch (err) {
    backupStatusBanner.className = "backup-status-banner error";
    backupStatusBanner.textContent = `Backup Error: ${err.message}`;
    backupStatusBanner.classList.remove("hidden");
    showToast("Backup Error: " + err.message, "error");
  } finally {
    startBackupBtn.disabled = false;
    startBackupBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3s3 1.34 3 3s-1.34 3-3 3zm3-10H5V5h10v4z"/></svg><span>Backup Marked Photos</span>';
  }
}

// ── UI Badges & Toasts ───────────────────────────────────────────────────────
function updateHeaderClassificationBadge(cls) {
  const clsArray = Array.isArray(cls) ? cls : (cls ? [cls] : []);
  currentPhotoClassification.className = "pill pill-classification";
  if (clsArray.length === 0) {
    currentPhotoClassification.textContent = "Unclassified";
    currentPhotoClassification.classList.add("cls-unclassified");
  } else {
    currentPhotoClassification.textContent = clsArray[0];
    const lowCls = clsArray[0].toLowerCase();
    if (lowCls.includes("top secret")) currentPhotoClassification.classList.add("cls-ts");
    else if (lowCls.includes("secret")) currentPhotoClassification.classList.add("cls-secret");
    else if (lowCls.includes("confidential")) currentPhotoClassification.classList.add("cls-confidential");
    else if (lowCls.includes("restricted")) currentPhotoClassification.classList.add("cls-restricted");
    else if (lowCls.includes("controlled")) currentPhotoClassification.classList.add("cls-controlled");
    else currentPhotoClassification.classList.add("cls-unclassified");
  }
}

function isPhotoIndividuallyTagged(p) {
  if (!p) return false;
  const hasArray = (arr) => Array.isArray(arr) && arr.length > 0;
  return (
    hasArray(p.engagement_type) ||
    hasArray(p.shot_type) ||
    hasArray(p.movement_action) ||
    hasArray(p.environment_lighting) ||
    hasArray(p.mood) ||
    hasArray(p.emotions) ||
    hasArray(p.custom_tags) ||
    Boolean(p.summary && p.summary.trim()) ||
    (hasArray(p.classification_level) && !p.classification_level.includes("Unclassified"))
  );
}

function updateHeaderStatusBadge(p) {
  const isTagged = isPhotoIndividuallyTagged(p);
  if (isTagged) {
    currentPhotoStatus.textContent = "Tagged";
    currentPhotoStatus.className = "pill pill-status status-tagged";
  } else {
    currentPhotoStatus.textContent = "Untagged";
    currentPhotoStatus.className = "pill pill-status status-untagged";
  }
}

function showToast(msg, type = "success") {
  const toast = document.createElement("div");
  toast.className = `app-toast ${type}`;
  toast.textContent = msg;
  const host = toastContainer || document.body;
  host.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3400);
}
