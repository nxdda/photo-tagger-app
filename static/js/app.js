// Application State
let appState = {
  currentFolder: "",
  photos: [],
  currentPhotoIndex: -1,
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
const scanBtn = document.getElementById("scanBtn");
const filterInput = document.getElementById("filterInput");
const photoList = document.getElementById("photoList");
const taggedCount = document.getElementById("taggedCount");
const totalCount = document.getElementById("totalCount");

const selectAllBackup = document.getElementById("selectAllBackup");
const markedBackupBadge = document.getElementById("markedBackupBadge");
const backupSelectedCounter = document.getElementById("backupSelectedCounter");
const markBackupBtn = document.getElementById("markBackupBtn");
const startBackupBtn = document.getElementById("startBackupBtn");
const backupDestinationInput = document.getElementById("backupDestinationInput");
const backupFolderNameInput = document.getElementById("backupFolderNameInput");
const backupStatusBanner = document.getElementById("backupStatusBanner");

const emptyWorkspace = document.getElementById("emptyWorkspace");
const workspaceActive = document.getElementById("workspaceActive");

const currentPhotoTitle = document.getElementById("currentPhotoTitle");
const currentPhotoRes = document.getElementById("currentPhotoRes");
const currentPhotoMP = document.getElementById("currentPhotoMP");
const currentPhotoSize = document.getElementById("currentPhotoSize");
const currentPhotoClassification = document.getElementById("currentPhotoClassification");
const currentPhotoStatus = document.getElementById("currentPhotoStatus");

const photoViewport = document.getElementById("photoViewport");
const photoViewerImg = document.getElementById("photoViewerImg");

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
const saveTagsBtn = document.getElementById("saveTagsBtn");
const clearTagsBtn = document.getElementById("clearTagsBtn");
const clearTagsBtnBottom = document.getElementById("clearTagsBtnBottom");
const batchRenameBtn = document.getElementById("batchRenameBtn");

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

// Initialize Application
document.addEventListener("DOMContentLoaded", () => {
  setupEventListeners();
  setupImageViewerControls();
  initMap();
});

// Setup Event Listeners
function setupEventListeners() {
  scanBtn.addEventListener("click", scanFolder);
  filterInput.addEventListener("input", filterPhotoList);

  saveTagsBtn.addEventListener("click", saveCurrentTags);
  aiSuggestBtn.addEventListener("click", runAISuggestion);

  if (clearTagsBtn) clearTagsBtn.addEventListener("click", clearAllPostTags);
  if (clearTagsBtnBottom) clearTagsBtnBottom.addEventListener("click", clearAllPostTags);
  if (batchRenameBtn) batchRenameBtn.addEventListener("click", batchRenamePhotos);

  const saveTagsBtnBottom = document.getElementById("saveTagsBtnBottom");
  if (saveTagsBtnBottom) {
    saveTagsBtnBottom.addEventListener("click", saveCurrentTags);
  }

  const applyToBelowBtn = document.getElementById("applyToBelowBtn");
  if (applyToBelowBtn) {
    applyToBelowBtn.addEventListener("click", applyTagsToBelow);
  }
  const applyToBelowBtnBottom = document.getElementById("applyToBelowBtnBottom");
  if (applyToBelowBtnBottom) {
    applyToBelowBtnBottom.addEventListener("click", applyTagsToBelow);
  }

  if (selectAllBackup) {
    selectAllBackup.addEventListener("change", toggleSelectAllBackup);
  }
  if (markBackupBtn) {
    markBackupBtn.addEventListener("click", toggleCurrentPhotoBackupMark);
  }
  if (startBackupBtn) {
    startBackupBtn.addEventListener("click", executeBackup);
  }

  // Setup pill selectors: Single select for Security Classification, Multi-select for others
  setupPillGroup("classificationOptions", false);
  setupPillGroup("timeOfDayOptions", true);
  setupPillGroup("engagementOptions", true);
  setupPillGroup("shotTypeOptions", true);
  setupPillGroup("movementOptions", true);
  setupPillGroup("lightingOptions", true);
  setupPillGroup("moodOptions", true);
  setupPillGroup("emotionOptions", true);

  // Preset location buttons
  if (locationPresets) {
    locationPresets.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const locName = btn.dataset.name;
        const lat = parseFloat(btn.dataset.lat);
        const lng = parseFloat(btn.dataset.lng);
        locationInput.value = locName;
        updateMapMarker(lat, lng, locName);
      });
    });
  }

  // Setup category-level custom tag inputs & buttons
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

  const btnClassification = document.getElementById("addClassificationBtn");
  if (btnClassification) {
    btnClassification.addEventListener("click", () => addCategoryCustomTag("classificationOptions", "addClassificationInput", false));
  }
  const btnEngagement = document.getElementById("addEngagementBtn");
  if (btnEngagement) {
    btnEngagement.addEventListener("click", () => addCategoryCustomTag("engagementOptions", "addEngagementInput", true));
  }
  const btnShotType = document.getElementById("addShotTypeBtn");
  if (btnShotType) {
    btnShotType.addEventListener("click", () => addCategoryCustomTag("shotTypeOptions", "addShotTypeInput", true));
  }
  const btnMovement = document.getElementById("addMovementBtn");
  if (btnMovement) {
    btnMovement.addEventListener("click", () => addCategoryCustomTag("movementOptions", "addMovementInput", true));
  }
  const btnLighting = document.getElementById("addLightingBtn");
  if (btnLighting) {
    btnLighting.addEventListener("click", () => addCategoryCustomTag("lightingOptions", "addLightingInput", true));
  }
  const btnMood = document.getElementById("addMoodBtn");
  if (btnMood) {
    btnMood.addEventListener("click", () => addCategoryCustomTag("moodOptions", "addMoodInput", true));
  }
  const btnEmotion = document.getElementById("addEmotionBtn");
  if (btnEmotion) {
    btnEmotion.addEventListener("click", () => addCategoryCustomTag("emotionOptions", "addEmotionInput", true));
  }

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
    lightboxClose.addEventListener("click", () => {
      lightboxModal.classList.add("hidden");
    });
  }

  // Global Keyboard Shortcuts
  document.addEventListener("keydown", (e) => {
    if (appState.currentPhotoIndex === -1) return;
    if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;

    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      saveCurrentTags();
    } else if (e.key === "a" || e.key === "A") {
      e.preventDefault();
      runAISuggestion();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      rotateImage();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      openLightbox();
    } else if (e.key === "ArrowDown" || e.key === "j") {
      e.preventDefault();
      selectNextPhoto();
    } else if (e.key === "ArrowUp" || e.key === "k") {
      e.preventDefault();
      selectPrevPhoto();
    }
  });
}

// Interactive Image Viewer Controls (Pan, Zoom, Rotate)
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

  photoViewport.addEventListener("dblclick", resetZoom);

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
  newScale = Math.max(0.5, Math.min(newScale, 5.0));
  appState.zoomState.scale = newScale;
  updateImageTransform();
}

function setZoom100() {
  appState.zoomState.scale = 1.0;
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
}

function openLightbox() {
  lightboxImg.src = photoViewerImg.src;
  lightboxModal.classList.remove("hidden");
}

// Leaflet Interactive Location Map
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
  });

  appState.marker.on("dragend", () => {
    const pos = appState.marker.getLatLng();
    updateMapMarker(pos.lat, pos.lng, `Pinned: ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`);
  });
}

function updateMapMarker(lat, lng, title) {
  if (!appState.map || !appState.marker) return;
  appState.marker.setLatLng([lat, lng]);
  appState.map.panTo([lat, lng]);
  if (title) appState.marker.bindPopup(title).openPopup();
}

// Scan Directory
async function scanFolder() {
  const folderPath = folderInput.value.trim();
  if (!folderPath) {
    alert("Please enter a folder path.");
    return;
  }

  scanBtn.disabled = true;
  scanBtn.innerHTML = '<span>Scanning...</span>';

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

    // Auto-detect Photographer, Event Name, Location, and Event Date from existing folder tags
    if (appState.photos.length > 0) {
      const taggedPhotoWithPhotog = appState.photos.find((p) => p.photographer_name);
      if (taggedPhotoWithPhotog && photographerInput) {
        photographerInput.value = taggedPhotoWithPhotog.photographer_name;
      }
      const taggedPhotoWithEvent = appState.photos.find((p) => p.event_name);
      if (taggedPhotoWithEvent && eventNameInput) {
        eventNameInput.value = taggedPhotoWithEvent.event_name;
      }
      const taggedPhotoWithLoc = appState.photos.find((p) => p.location);
      if (taggedPhotoWithLoc && locationInput) {
        locationInput.value = taggedPhotoWithLoc.location;
      }
      const taggedPhotoWithDate = appState.photos.find((p) => p.event_date || (p.exif_info && p.exif_info.date_taken));
      if (taggedPhotoWithDate && eventDateInput) {
        eventDateInput.value = taggedPhotoWithDate.event_date || (taggedPhotoWithDate.exif_info ? taggedPhotoWithDate.exif_info.date_taken : "");
      }
    }

    renderPhotoList();

    if (appState.photos.length > 0) {
      emptyWorkspace.classList.add("hidden");
      workspaceActive.classList.remove("hidden");
      selectPhoto(0);
    } else {
      emptyWorkspace.classList.remove("hidden");
      workspaceActive.classList.add("hidden");
    }

    showToast(`Scanned ${data.count} photo(s) successfully.`);
  } catch (err) {
    alert("Error: " + err.message);
  } finally {
    scanBtn.disabled = false;
    scanBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg><span>Open Folder</span>';
  }
}

// Render Sidebar Photo List
function renderPhotoList() {
  const filterText = filterInput.value.toLowerCase().trim();

  let filtered = appState.photos.filter((p) => {
    const pName = p.photo_name || p.video_name || "";
    if (!filterText) return true;
    const matchName = pName.toLowerCase().includes(filterText);
    const matchCls = Array.isArray(p.classification_level)
      ? p.classification_level.some((c) => c.toLowerCase().includes(filterText))
      : String(p.classification_level).toLowerCase().includes(filterText);
    const matchEng = Array.isArray(p.engagement_type)
      ? p.engagement_type.some((e) => e.toLowerCase().includes(filterText))
      : String(p.engagement_type).toLowerCase().includes(filterText);
    return matchName || matchCls || matchEng;
  });

  photoList.innerHTML = "";

  if (filtered.length === 0) {
    photoList.innerHTML = '<div class="empty-state">No matching photos found.</div>';
    return;
  }

  let taggedNum = 0;

  filtered.forEach((p, idx) => {
    const originalIndex = appState.photos.indexOf(p);
    const pName = p.photo_name || p.video_name;
    const pPath = p.photo_path || p.video_path;

    const isTagged = isPhotoIndividuallyTagged(p);
    if (isTagged) taggedNum++;

    p.is_tagged = isTagged;
    p.is_marked_backup = appState.markedPhotoPaths.has(pPath);

    const item = document.createElement("div");
    const isMarkedBackup = p.is_marked_backup;
    item.className = `video-item ${originalIndex === appState.currentPhotoIndex ? "active" : ""} ${isMarkedBackup ? "marked" : ""}`;

    const isChecked = isMarkedBackup ? "checked" : "";

    item.innerHTML = `
      <label class="backup-mark-toggle" title="Mark for backup">
        <input type="checkbox" class="sidebar-backup-checkbox" data-index="${originalIndex}" ${isChecked} />
        <span class="backup-mark-icon">
          <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z" fill="currentColor"/>
          </svg>
        </span>
      </label>
      <img class="video-thumb" src="${p.thumbnail_url}" alt="thumb" loading="lazy" />
      <div class="video-item-info">
        <div class="video-item-title">${pName}</div>
        <div class="video-item-sub">
          <span>${p.resolution || ""} ${p.file_size_mb ? p.file_size_mb + " MB" : ""}</span>
          ${isTagged ? '<span class="badge-tagged">Tagged</span>' : ''}
        </div>
      </div>
    `;

    item.addEventListener("click", (e) => {
      // Don't select photo when clicking the backup mark toggle area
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

  taggedCount.textContent = taggedNum;
  totalCount.textContent = appState.photos.length;

  updateBackupMarkedBadges();
}

function filterPhotoList() {
  renderPhotoList();
}

// Photo Selection Logic
async function selectPhoto(index) {
  if (index < 0 || index >= appState.photos.length) return;

  if (appState.currentPhotoIndex !== -1 && appState.currentPhotoIndex !== index) {
    await saveCurrentTagsSilent();
  }

  appState.currentPhotoIndex = index;
  const p = appState.photos[index];
  const pName = p.photo_name || p.video_name;

  currentPhotoTitle.textContent = pName;
  currentPhotoRes.textContent = p.resolution || "Unknown";
  currentPhotoMP.textContent = p.megapixels || "";
  currentPhotoSize.textContent = p.file_size_mb ? `${p.file_size_mb} MB` : "";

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
  setPillValues("classificationOptions", p.classification_level || ["Unclassified"], true);

  if (photographerInput && p.photographer_name) photographerInput.value = p.photographer_name;
  if (eventNameInput && p.event_name) eventNameInput.value = p.event_name;
  if (locationInput && p.location) locationInput.value = p.location;

  if (eventDateInput) {
    if (p.event_date) eventDateInput.value = p.event_date;
    else if (p.exif_info && p.exif_info.date_taken && !eventDateInput.value) {
      eventDateInput.value = p.exif_info.date_taken;
    }
  }

  setPillValues("timeOfDayOptions", p.time_of_day, true);
  setPillValues("engagementOptions", p.engagement_type, true);
  setPillValues("shotTypeOptions", p.shot_type, true);
  setPillValues("movementOptions", p.movement_action, true);
  setPillValues("lightingOptions", p.environment_lighting, true);
  setPillValues("moodOptions", p.mood, true);
  setPillValues("emotionOptions", p.emotions, true);

  summaryInput.value = p.summary || "";

  // Custom Freeform Tags
  appState.customTags = Array.isArray(p.custom_tags) ? [...p.custom_tags] : [];
  renderCustomTags();

  if (p.location_coords && p.location_coords.lat && p.location_coords.lng) {
    updateMapMarker(p.location_coords.lat, p.location_coords.lng, p.location);
  } else if (!p.exif_info || !p.exif_info.gps) {
    updateMapMarker(6.9328, 79.8436, "Presidential Secretariat, Colombo 01");
  }

  renderPhotoList();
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

// Setup Pill Selector Helper
function setupPillGroup(containerId, isMulti = true) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".opt-btn");
    if (!btn) return;

    if (isMulti) {
      btn.classList.toggle("selected");
      btn.classList.toggle("active");
    } else {
      container.querySelectorAll(".opt-btn").forEach((b) => b.classList.remove("selected", "active"));
      btn.classList.add("selected", "active");
    }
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
    if (normalizedVals.includes(btnVal)) {
      btn.classList.add("selected", "active");
      matchedNorms.add(btnVal);
    } else {
      btn.classList.remove("selected", "active");
    }
  });

  if (appendIfMissing) {
    valArray.forEach((v) => {
      const vStr = String(v).trim();
      const norm = vStr.toLowerCase();
      if (norm && !matchedNorms.has(norm)) {
        let exists = false;
        container.querySelectorAll(".opt-btn").forEach((b) => {
          if (String(b.dataset.val || "").trim().toLowerCase() === norm) exists = true;
        });

        if (!exists) {
          const newBtn = document.createElement("button");
          newBtn.type = "button";
          newBtn.className = "opt-btn selected active custom-added-pill";
          newBtn.dataset.val = vStr;
          newBtn.textContent = vStr;
          container.appendChild(newBtn);
        }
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
    container.querySelectorAll(".opt-btn").forEach((b) => b.classList.remove("selected", "active"));
  }

  if (existing) {
    existing.classList.add("selected", "active");
  } else {
    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "opt-btn selected active custom-added-pill";
    newBtn.dataset.val = val;
    newBtn.textContent = val;
    container.appendChild(newBtn);
  }

  input.value = "";
}

// Custom Freeform Tags Handler
function renderCustomTags() {
  customTagsContainer.innerHTML = "";
  appState.customTags.forEach((tag, idx) => {
    const tagEl = document.createElement("span");
    tagEl.className = "custom-tag-pill";
    tagEl.innerHTML = `
      ${tag}
      <span class="custom-pill-remove" data-index="${idx}">&times;</span>
    `;
    tagEl.querySelector(".custom-pill-remove").addEventListener("click", () => {
      removeCustomTag(idx);
    });
    customTagsContainer.appendChild(tagEl);
  });
}

function addCustomTag(tag) {
  if (!tag) return;
  if (!appState.customTags.includes(tag)) {
    appState.customTags.push(tag);
    renderCustomTags();
  }
}

function removeCustomTag(idx) {
  appState.customTags.splice(idx, 1);
  renderCustomTags();
}

// Save Current Photo Tags
async function saveCurrentTags() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pPath = p.photo_path || p.video_path;

  const latLng = appState.marker ? appState.marker.getLatLng() : null;

  const payload = {
    photo_path: pPath,
    video_path: pPath,
    classification_level: getPillValues("classificationOptions"),
    event_date: eventDateInput.value,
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
    custom_tags: appState.customTags,
    summary: summaryInput.value.trim()
  };

  saveTagsBtn.disabled = true;
  saveTagsBtn.innerHTML = '<span>Saving...</span>';

  try {
    const resp = await fetch("/api/save-tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Failed to save tags");

    Object.assign(p, payload);
    renderPhotoList();
    updateHeaderClassificationBadge(p.classification_level);
    updateHeaderStatusBadge(p);

    showToast("Tags saved and XMP sidecar exported successfully.");
  } catch (err) {
    alert("Error saving tags: " + err.message);
  } finally {
    saveTagsBtn.disabled = false;
    saveTagsBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3s3 1.34 3 3s-1.34 3-3 3zm3-10H5V5h10v4z"/></svg><span>Save & Export XMP</span>';
  }
}

async function saveCurrentTagsSilent() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pPath = p.photo_path || p.video_path;
  const latLng = appState.marker ? appState.marker.getLatLng() : null;

  const payload = {
    photo_path: pPath,
    video_path: pPath,
    classification_level: getPillValues("classificationOptions"),
    event_date: eventDateInput.value,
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
    custom_tags: appState.customTags,
    summary: summaryInput.value.trim()
  };

  try {
    await fetch("/api/save-tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    Object.assign(p, payload);
  } catch (e) {
    console.log("Silent auto-save warning:", e);
  }
}

// Clear All Post-Added Tags
async function clearAllPostTags() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pName = p.photo_name || p.video_name;

  const confirmClear = confirm(`Are you sure you want to remove all post-added tags for "${pName}"?\n\nCamera EXIF metadata (camera, lens, exposure, date taken) will be preserved.`);
  if (!confirmClear) return;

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
  showToast("All post-added tags cleared.");
}

// Batch Rename Photos
async function batchRenamePhotos() {
  const markedPhotos = appState.photos.filter((p) => p.is_marked_backup);
  const photosToRename = markedPhotos.length > 0
    ? markedPhotos
    : (appState.currentPhotoIndex !== -1 ? [appState.photos[appState.currentPhotoIndex]] : appState.photos);

  if (photosToRename.length === 0) {
    alert("No photos loaded to rename.");
    return;
  }

  const photog = photographerInput ? photographerInput.value.trim() : "";
  const evt = eventNameInput ? eventNameInput.value.trim() : "";

  const confirmRename = confirm(
    `Batch rename ${photosToRename.length} photo(s) using format:\n` +
    `[Date]_[Photographer]_[EventNameInitials]_[SeqNum].ext\n\n` +
    `Photographer: ${photog || "Photographer"}\n` +
    `Event Name: ${evt || "EVT"}\n\n` +
    `Proceed with renaming files on disk?`
  );
  if (!confirmRename) return;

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
    alert("Batch Rename Error: " + err.message);
  }
}

// AI Tag Suggestion (Gemini AI Vision)
async function runAISuggestion() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pPath = p.photo_path || p.video_path;

  const apiKeyInput = document.getElementById("geminiApiKeyInput");
  const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";

  aiSuggestBtn.disabled = true;
  aiSuggestBtn.innerHTML = '<span>Analyzing...</span>';

  try {
    const resp = await fetch("/api/ai-suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        photo_path: pPath,
        video_path: pPath,
        api_key: apiKey
      }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "AI Suggestion failed");

    if (data.engagement_type) setPillValues("engagementOptions", data.engagement_type, true);
    if (data.shot_type) setPillValues("shotTypeOptions", data.shot_type, true);
    if (data.movement_action) setPillValues("movementOptions", data.movement_action, true);
    if (data.environment_lighting) setPillValues("lightingOptions", data.environment_lighting, true);
    if (data.mood) setPillValues("moodOptions", data.mood, true);
    if (data.emotions) setPillValues("emotionOptions", data.emotions, true);
    if (data.location && locationInput && !locationInput.value.trim()) locationInput.value = data.location;
    if (data.summary) summaryInput.value = data.summary;

    await saveCurrentTagsSilent();
    renderPhotoList();
    updateHeaderStatusBadge(p);

    showToast(`AI Tag Suggestions applied! (${data.source})`);
  } catch (err) {
    alert("AI Suggestion Error: " + err.message);
  } finally {
    aiSuggestBtn.disabled = false;
    aiSuggestBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2L9.5 7.5L4 10l5.5 2.5L12 18l2.5-5.5L20 10l-5.5-2.5L12 2zm-7 14l-1.25 2.75L1 20l2.75 1.25L5 24l1.25-2.75L9 20l-2.75-1.25L5 16z"/></svg><span>AI Suggest Tags</span>';
  }
}

// Copy Current Tags to Photos Below
async function applyTagsToBelow() {
  if (appState.currentPhotoIndex === -1) return;
  const currentP = appState.photos[appState.currentPhotoIndex];
  const targetPhotos = appState.photos.slice(appState.currentPhotoIndex + 1);

  if (targetPhotos.length === 0) {
    alert("No photos below the current selection.");
    return;
  }

  const confirmCopy = confirm(`Copy current photo's tags to ${targetPhotos.length} photo(s) below?`);
  if (!confirmCopy) return;

  const sourceTags = {
    classification_level: getPillValues("classificationOptions"),
    event_date: eventDateInput.value,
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
    custom_tags: appState.customTags,
    summary: summaryInput.value.trim()
  };

  let successCount = 0;
  for (const targetP of targetPhotos) {
    const pPath = targetP.photo_path || targetP.video_path;
    const payload = {
      ...sourceTags,
      photo_path: pPath,
      video_path: pPath
    };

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

// Sidebar Backup Marking & External Drive Backup Studio
function togglePhotoBackupMark(index, isMarked) {
  const p = appState.photos[index];
  const pPath = p.photo_path || p.video_path;
  if (isMarked) {
    appState.markedPhotoPaths.add(pPath);
  } else {
    appState.markedPhotoPaths.delete(pPath);
  }
  p.is_marked_backup = isMarked;
  updateBackupMarkedBadges();
  updateMarkBackupButtonState(pPath);
}

function toggleCurrentPhotoBackupMark() {
  if (appState.currentPhotoIndex === -1) return;
  const p = appState.photos[appState.currentPhotoIndex];
  const pPath = p.photo_path || p.video_path;
  const isMarked = appState.markedPhotoPaths.has(pPath);
  togglePhotoBackupMark(appState.currentPhotoIndex, !isMarked);
  renderPhotoList();
}

function toggleSelectAllBackup() {
  const isAllChecked = selectAllBackup.checked;
  appState.photos.forEach((p) => {
    const pPath = p.photo_path || p.video_path;
    p.is_marked_backup = isAllChecked;
    if (isAllChecked) {
      appState.markedPhotoPaths.add(pPath);
    } else {
      appState.markedPhotoPaths.clear();
    }
  });
  renderPhotoList();
}

function updateBackupMarkedBadges() {
  const count = appState.markedPhotoPaths.size;
  markedBackupBadge.textContent = `${count} Marked`;
  backupSelectedCounter.textContent = count;
}

function updateMarkBackupButtonState(pPath) {
  const isMarked = appState.markedPhotoPaths.has(pPath);
  if (isMarked) {
    markBackupBtn.className = "btn btn-secondary btn-mark marked";
    markBackupBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3l7 3V5c0-1.1-.9-2-2-2z"/></svg><span>Marked for Backup</span>';
  } else {
    markBackupBtn.className = "btn btn-secondary btn-mark";
    markBackupBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3l7 3V5c0-1.1-.9-2-2-2z"/></svg><span>Mark Backup</span>';
  }
}

// Execute External Hard Drive Backup
async function executeBackup() {
  const destPath = backupDestinationInput.value.trim();
  const folderName = backupFolderNameInput.value.trim();
  const markedPaths = Array.from(appState.markedPhotoPaths);

  if (!destPath) {
    alert("Please enter an external hard drive destination path.");
    return;
  }
  if (!folderName) {
    alert("Please enter a new folder name for the backup.");
    return;
  }
  if (markedPaths.length === 0) {
    alert("No photos marked for backup. Use the checkboxes in the sidebar to mark photos.");
    return;
  }

  const includeXmp = document.getElementById("backupIncludeXmp").checked;
  const includeMeta = document.getElementById("backupIncludeMeta").checked;
  const importLightroom = document.getElementById("backupImportLightroom").checked;
  const lrExePath = document.getElementById("backupLightroomExeInput").value.trim();
  const lrWatchedFolder = document.getElementById("backupLightroomWatchedFolder")
    ? document.getElementById("backupLightroomWatchedFolder").value.trim()
    : "";

  const photog = photographerInput ? photographerInput.value.trim() : "";
  const evt = eventNameInput ? eventNameInput.value.trim() : "";

  startBackupBtn.disabled = true;
  startBackupBtn.innerHTML = "<span>Renaming &amp; Backing up...</span>";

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
    backupStatusBanner.innerHTML = `Backup complete: ${data.message}`;
    backupStatusBanner.classList.remove("hidden");
    showToast("Backup & Auto-Rename complete!" + (importLightroom ? " Lightroom launched." : ""));


    // Refresh folder list to show newly renamed photos
    await scanFolder();
  } catch (err) {
    backupStatusBanner.className = "backup-status-banner error";
    backupStatusBanner.innerHTML = `Backup Error: ${err.message}`;
    backupStatusBanner.classList.remove("hidden");
  } finally {
    startBackupBtn.disabled = false;
    startBackupBtn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3s3 1.34 3 3s-1.34 3-3 3zm3-10H5V5h10v4z"/></svg><span>Backup Marked Photos & XMP Sidecars</span>';
  }
}

// UI Badges Helper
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
  
  const hasEng = hasArray(p.engagement_type);
  const hasShot = hasArray(p.shot_type);
  const hasMove = hasArray(p.movement_action);
  const hasLight = hasArray(p.environment_lighting);
  const hasMood = hasArray(p.mood);
  const hasEmo = hasArray(p.emotions);
  const hasCustom = hasArray(p.custom_tags);
  const hasSummary = Boolean(p.summary && p.summary.trim());
  const hasCls = hasArray(p.classification_level) && !p.classification_level.includes("Unclassified");

  return hasEng || hasShot || hasMove || hasLight || hasMood || hasEmo || hasCustom || hasSummary || hasCls;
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

// Simple Toast Notification
function showToast(msg) {
  const toast = document.createElement("div");
  toast.className = "app-toast";
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
