// Application State
let appState = {
  currentFolder: "",
  videos: [],
  currentVideoIndex: -1,
  map: null,
  marker: null,
  customTags: [],
  markedVideoPaths: new Set(),
};

// DOM Element References
const folderInput = document.getElementById("folderInput");
const scanBtn = document.getElementById("scanBtn");
const filterInput = document.getElementById("filterInput");
const videoList = document.getElementById("videoList");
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

const currentVideoTitle = document.getElementById("currentVideoTitle");
const currentVideoRes = document.getElementById("currentVideoRes");
const currentVideoDuration = document.getElementById("currentVideoDuration");
const currentVideoClassification = document.getElementById("currentVideoClassification");
const currentVideoStatus = document.getElementById("currentVideoStatus");

const snapshotGrid = document.getElementById("snapshotGrid");
const toggleVideoBtn = document.getElementById("toggleVideoBtn");
const videoPlayerContainer = document.getElementById("videoPlayerContainer");
const videoPlayer = document.getElementById("videoPlayer");

const aiSuggestBtn = document.getElementById("aiSuggestBtn");
const saveTagsBtn = document.getElementById("saveTagsBtn");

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
  initMap();
});

// Setup Event Listeners
function setupEventListeners() {
  scanBtn.addEventListener("click", scanFolder);
  filterInput.addEventListener("input", filterVideoList);

  toggleVideoBtn.addEventListener("click", toggleVideoPlayer);
  saveTagsBtn.addEventListener("click", saveCurrentTags);
  aiSuggestBtn.addEventListener("click", runAISuggestion);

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
    markBackupBtn.addEventListener("click", toggleCurrentVideoBackupMark);
  }
  if (startBackupBtn) {
    startBackupBtn.addEventListener("click", executeBackup);
  }

  // Setup pill selectors (All multi-select)
  setupPillGroup("classificationOptions", true);
  setupPillGroup("timeOfDayOptions", true);
  setupPillGroup("engagementOptions", true);
  setupPillGroup("movementOptions", true);
  setupPillGroup("moodOptions", true);
  setupPillGroup("emotionOptions", true);

  // Preset location buttons
  locationPresets.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const locName = btn.dataset.name;
      const lat = parseFloat(btn.dataset.lat);
      const lng = parseFloat(btn.dataset.lng);
      locationInput.value = locName;
      updateMapMarker(lat, lng, locName);
    });
  });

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
    btnClassification.addEventListener("click", () => addCategoryCustomTag("classificationOptions", "addClassificationInput", true));
  }
  const btnEngagement = document.getElementById("addEngagementBtn");
  if (btnEngagement) {
    btnEngagement.addEventListener("click", () => addCategoryCustomTag("engagementOptions", "addEngagementInput", true));
  }
  const btnMovement = document.getElementById("addMovementBtn");
  if (btnMovement) {
    btnMovement.addEventListener("click", () => addCategoryCustomTag("movementOptions", "addMovementInput", true));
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
  customTagInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && customTagInput.value.trim() !== "") {
      e.preventDefault();
      addCustomTag(customTagInput.value.trim());
      customTagInput.value = "";
    }
  });

  // Lightbox close
  lightboxClose.addEventListener("click", () => {
    lightboxModal.classList.add("hidden");
  });

  // Global Keyboard Shortcuts
  document.addEventListener("keydown", (e) => {
    if (appState.currentVideoIndex === -1) return;
    if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;

    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      saveCurrentTags();
    } else if (e.key === "a" || e.key === "A") {
      e.preventDefault();
      runAISuggestion();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (appState.currentVideoIndex > 0) {
        selectVideo(appState.currentVideoIndex - 1);
      }
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (appState.currentVideoIndex < appState.videos.length - 1) {
        selectVideo(appState.currentVideoIndex + 1);
      }
    }
  });
}

// Map Initialization (Leaflet)
function initMap() {
  const defaultLat = 6.9328;
  const defaultLng = 79.8436; // Presidential Secretariat, Colombo, Sri Lanka
  appState.map = L.map("mapContainer").setView([defaultLat, defaultLng], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "© OpenStreetMap contributors",
  }).addTo(appState.map);

  appState.marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(appState.map);

  appState.map.on("click", (e) => {
    const { lat, lng } = e.latlng;
    updateMapMarker(lat, lng, `Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
  });

  appState.marker.on("dragend", () => {
    const pos = appState.marker.getLatLng();
    updateMapMarker(pos.lat, pos.lng, `Location (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`);
  });
}

function updateMapMarker(lat, lng, label) {
  if (!appState.map || !appState.marker) return;
  appState.marker.setLatLng([lat, lng]);
  appState.map.panTo([lat, lng]);
  if (label && !locationInput.value) {
    locationInput.value = label;
  }
}

// Folder Scan Logic
async function scanFolder() {
  const path = folderInput.value.trim();
  if (!path) {
    alert("Please enter a valid folder path!");
    return;
  }

  scanBtn.disabled = true;
  scanBtn.innerHTML = "<span>⏳</span> Scanning...";

  try {
    const resp = await fetch("/api/scan-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_path: path, snapshot_count: 10 }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Failed to scan directory");

    appState.currentFolder = data.folder;
    appState.videos = data.videos;
    renderVideoList();

    if (appState.videos.length > 0) {
      selectVideo(0);
    }
  } catch (err) {
    alert("Error scanning folder: " + err.message);
  } finally {
    scanBtn.disabled = false;
    scanBtn.innerHTML = "<span>📁</span> Open Folder";
  }
}

// Render Video Sidebar
function renderVideoList() {
  videoList.innerHTML = "";
  let tagged = 0;

  appState.videos.forEach((v, idx) => {
    const hasEng = Array.isArray(v.engagement_type) ? v.engagement_type.length > 0 : Boolean(v.engagement_type);
    const hasMove = Array.isArray(v.movement_action) ? v.movement_action.length > 0 : Boolean(v.movement_action);
    const hasMood = Array.isArray(v.mood) ? v.mood.length > 0 : Boolean(v.mood);
    const hasEmo = Array.isArray(v.emotions) ? v.emotions.length > 0 : Boolean(v.emotions);
    const isTagged = hasEng || hasMove || hasMood || hasEmo || Boolean(v.location);
    if (isTagged) tagged++;

    const isMarked = appState.markedVideoPaths.has(v.video_path);

    const item = document.createElement("div");
    item.className = `video-item ${idx === appState.currentVideoIndex ? "active" : ""} ${isMarked ? "marked" : ""}`;
    item.onclick = () => selectVideo(idx);

    const thumbSrc = v.snapshots.length > 0 ? v.snapshots[0] : "";
    const safePath = v.video_path.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

    item.innerHTML = `
      <input type="checkbox" class="video-backup-chk" ${isMarked ? "checked" : ""} title="Mark for external backup" onclick="toggleVideoBackupMark('${safePath}', event)" />
      <img src="${thumbSrc}" class="video-thumb" alt="thumb" />
      <div class="video-item-info">
        <div class="video-item-title">${v.video_name}</div>
        <div class="video-item-sub">
          <span>${formatDuration(v.duration_seconds)}</span>
          ${isTagged ? '<span class="badge-tagged">Tagged</span>' : ""}
        </div>
      </div>
    `;
    videoList.appendChild(item);
  });

  totalCount.textContent = appState.videos.length;
  taggedCount.textContent = tagged;
  updateBackupCounters();
}

// Filter Video List
function filterVideoList() {
  const query = filterInput.value.toLowerCase();
  const items = videoList.querySelectorAll(".video-item");
  appState.videos.forEach((v, idx) => {
    const engStr = (Array.isArray(v.engagement_type) ? v.engagement_type.join(" ") : v.engagement_type || "").toLowerCase();
    const moodStr = (Array.isArray(v.mood) ? v.mood.join(" ") : v.mood || "").toLowerCase();
    const moveStr = (Array.isArray(v.movement_action) ? v.movement_action.join(" ") : v.movement_action || "").toLowerCase();
    const emoStr = (Array.isArray(v.emotions) ? v.emotions.join(" ") : v.emotions || "").toLowerCase();
    const locStr = (v.location || "").toLowerCase();

    const match =
      v.video_name.toLowerCase().includes(query) ||
      engStr.includes(query) ||
      moodStr.includes(query) ||
      moveStr.includes(query) ||
      emoStr.includes(query) ||
      locStr.includes(query);

    if (items[idx]) {
      items[idx].style.display = match ? "flex" : "none";
    }
  });
}

// Select Video
function selectVideo(index) {
  if (index < 0 || index >= appState.videos.length) return;

  // Auto-save tags on current footage before switching to another video
  if (appState.currentVideoIndex !== -1 && appState.currentVideoIndex !== index) {
    saveCurrentTags({ isSilent: true });
  }

  appState.currentVideoIndex = index;
  const video = appState.videos[index];

  // Highlight sidebar item
  document.querySelectorAll(".video-item").forEach((el, idx) => {
    el.classList.toggle("active", idx === index);
  });

  emptyWorkspace.classList.add("hidden");
  workspaceActive.classList.remove("hidden");

  currentVideoTitle.textContent = video.video_name;
  currentVideoRes.textContent = video.resolution || "Unknown Res";
  currentVideoDuration.textContent = formatDuration(video.duration_seconds);

  const isTagged =
    video.engagement_type ||
    video.movement_action.length > 0 ||
    video.mood ||
    video.emotions.length > 0 ||
    video.location;
  currentVideoStatus.textContent = isTagged ? "Tagged (XMP Saved)" : "Untagged";
  currentVideoStatus.classList.toggle("tagged", isTagged);

  updateBackupCounters();

  // Video Player Setup
  videoPlayerContainer.classList.add("hidden");
  videoPlayer.src = `/api/video-file?path=${encodeURIComponent(video.video_path)}`;

  // Render Snapshots
  renderSnapshots(video.snapshots);

  // Load Form Data
  const clsVal = Array.isArray(video.classification_level) ? video.classification_level : (video.classification_level ? [video.classification_level] : []);
  const todVal = Array.isArray(video.time_of_day) ? video.time_of_day : (video.time_of_day ? [video.time_of_day] : []);
  const engVal = Array.isArray(video.engagement_type) ? video.engagement_type : (video.engagement_type ? [video.engagement_type] : []);
  const moodVal = Array.isArray(video.mood) ? video.mood : (video.mood ? [video.mood] : []);

  setPillValues("classificationOptions", clsVal, true);
  if (eventDateInput) eventDateInput.value = video.event_date || "";
  setPillValues("timeOfDayOptions", todVal, true);
  setPillValues("engagementOptions", engVal, true);
  setPillValues("movementOptions", video.movement_action || [], true);
  setPillValues("moodOptions", moodVal, true);
  setPillValues("emotionOptions", video.emotions || [], true);

  if (currentVideoClassification) {
    currentVideoClassification.textContent = clsVal.length > 0 ? clsVal.join(", ") : "Unclassified";
  }

  locationInput.value = video.location || "";
  if (video.location_coords) {
    updateMapMarker(video.location_coords.lat, video.location_coords.lng, video.location);
  }

  appState.customTags = [...(video.custom_tags || [])];
  renderCustomTags();

  summaryInput.value = video.summary || "";

  // Resize Leaflet Map correctly after DOM view
  setTimeout(() => {
    if (appState.map) appState.map.invalidateSize();
  }, 100);
}

// Render Snapshots Grid
function renderSnapshots(snapshots) {
  snapshotGrid.innerHTML = "";
  snapshots.forEach((snapUrl, idx) => {
    const card = document.createElement("div");
    card.className = "snap-card";
    card.innerHTML = `
      <img src="${snapUrl}" alt="Snapshot ${idx + 1}" />
      <span class="snap-num">Keyframe #${idx + 1}</span>
    `;
    card.onclick = () => {
      lightboxImg.src = snapUrl;
      lightboxModal.classList.remove("hidden");
    };
    snapshotGrid.appendChild(card);
  });
}

// Pill Selection Handling
function setupPillGroup(groupId, isMulti) {
  const container = document.getElementById(groupId);
  if (!container) return;

  container.querySelectorAll(".opt-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!isMulti) {
        container.querySelectorAll(".opt-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      } else {
        btn.classList.toggle("active");
      }
    });
  });
}

function getPillValues(groupId) {
  const container = document.getElementById(groupId);
  if (!container) return [];
  const activeBtns = container.querySelectorAll(".opt-btn.active");
  return Array.from(activeBtns).map((btn) => btn.dataset.val);
}

function addCategoryCustomTag(groupId, inputId, isMulti) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;

  const container = document.getElementById(groupId);
  if (!container) return;

  let btn = Array.from(container.querySelectorAll(".opt-btn")).find(
    (b) => b.dataset.val.toLowerCase() === val.toLowerCase()
  );

  if (!btn) {
    btn = createPillButton(groupId, val, isMulti);
  }

  if (!isMulti) {
    container.querySelectorAll(".opt-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  } else {
    btn.classList.add("active");
  }

  input.value = "";
}

function createPillButton(groupId, val, isMulti) {
  const container = document.getElementById(groupId);
  if (!container) return null;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "opt-btn custom-added-pill";
  btn.dataset.val = val;
  btn.innerHTML = `<span>${val}</span><span class="custom-pill-remove" title="Remove custom option">&times;</span>`;

  btn.addEventListener("click", (e) => {
    if (e.target.classList.contains("custom-pill-remove")) {
      e.stopPropagation();
      btn.remove();
      return;
    }
    if (!isMulti) {
      container.querySelectorAll(".opt-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    } else {
      btn.classList.toggle("active");
    }
  });

  container.appendChild(btn);
  return btn;
}

function setPillValues(groupId, values, isMulti = false) {
  const container = document.getElementById(groupId);
  if (!container) return;
  if (!Array.isArray(values)) values = values ? [values] : [];

  values.forEach((val) => {
    if (!val) return;
    let existingBtn = Array.from(container.querySelectorAll(".opt-btn")).find(
      (b) => b.dataset.val.toLowerCase() === val.toLowerCase()
    );
    if (!existingBtn) {
      createPillButton(groupId, val, isMulti);
    }
  });

  container.querySelectorAll(".opt-btn").forEach((btn) => {
    btn.classList.toggle(
      "active",
      values.some((v) => v.toLowerCase() === btn.dataset.val.toLowerCase())
    );
  });
}

// Custom Tags Management
function addCustomTag(tag) {
  if (!appState.customTags.includes(tag)) {
    appState.customTags.push(tag);
    renderCustomTags();
  }
}

function removeCustomTag(tag) {
  appState.customTags = appState.customTags.filter((t) => t !== tag);
  renderCustomTags();
}

function renderCustomTags() {
  customTagsContainer.innerHTML = "";
  appState.customTags.forEach((tag) => {
    const pill = document.createElement("div");
    pill.className = "tag-pill";
    pill.innerHTML = `<span>${tag}</span><span class="remove-tag">&times;</span>`;
    pill.querySelector(".remove-tag").onclick = () => removeCustomTag(tag);
    customTagsContainer.appendChild(pill);
  });
}

// Video Player Toggle
function toggleVideoPlayer() {
  const isHidden = videoPlayerContainer.classList.contains("hidden");
  if (isHidden) {
    videoPlayerContainer.classList.remove("hidden");
    videoPlayer.play();
  } else {
    videoPlayerContainer.classList.add("hidden");
    videoPlayer.pause();
  }
}

// AI Auto Suggestion
async function runAISuggestion() {
  if (appState.currentVideoIndex === -1) return;
  const currentVideo = appState.videos[appState.currentVideoIndex];

  aiSuggestBtn.disabled = true;
  aiSuggestBtn.innerHTML = "<span class='ai-sparkle'>✨</span> Analyzing...";

  try {
    const resp = await fetch("/api/ai-suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ video_path: currentVideo.video_path }),
    });

    const data = await resp.json();
    if (resp.ok) {
      if (data.engagement_type) {
        setPillValues("engagementOptions", [data.engagement_type]);
      }
      if (data.movement_action) {
        setPillValues("movementOptions", data.movement_action);
      }
      if (data.mood) {
        setPillValues("moodOptions", [data.mood]);
      }
      if (data.emotions) {
        setPillValues("emotionOptions", data.emotions);
      }
      if (data.location && !locationInput.value) {
        locationInput.value = data.location;
      }
      if (data.summary) {
        summaryInput.value = data.summary;
      }
    }
  } catch (err) {
    console.error("AI Suggestion error:", err);
  } finally {
    aiSuggestBtn.disabled = false;
    aiSuggestBtn.innerHTML = "<span class='ai-sparkle'>✨</span> AI Suggest Tags";
  }
}

// Save Current Tags & Export Sidecar XMP
async function saveCurrentTags(options = {}) {
  if (appState.currentVideoIndex === -1) return;
  const currentVideo = appState.videos[appState.currentVideoIndex];
  const isSilent = Boolean(options && typeof options === "object" && options.isSilent === true);
  const saveTagsBtnBottom = document.getElementById("saveTagsBtnBottom");

  const classifications = getPillValues("classificationOptions");
  const eventDate = eventDateInput ? eventDateInput.value.trim() : "";
  const timeOfDay = getPillValues("timeOfDayOptions");
  const engagements = getPillValues("engagementOptions");
  const movements = getPillValues("movementOptions");
  const moods = getPillValues("moodOptions");
  const emotions = getPillValues("emotionOptions");
  const location = locationInput.value.trim();
  const summary = summaryInput.value.trim();

  let coords = null;
  if (appState.marker) {
    const pos = appState.marker.getLatLng();
    coords = { lat: pos.lat, lng: pos.lng };
  }

  const payload = {
    video_path: currentVideo.video_path,
    classification_level: classifications,
    event_date: eventDate,
    time_of_day: timeOfDay,
    engagement_type: engagements,
    movement_action: movements,
    mood: moods,
    emotions: emotions,
    location: location,
    location_coords: coords,
    custom_tags: appState.customTags,
    summary: summary,
  };

  if (!isSilent) {
    saveTagsBtn.disabled = true;
    saveTagsBtn.innerHTML = "<span>💾</span> Saving XMP...";
    if (saveTagsBtnBottom) {
      saveTagsBtnBottom.disabled = true;
      saveTagsBtnBottom.innerHTML = "<span>💾</span> Saving XMP Sidecar...";
    }
  }

  try {
    const resp = await fetch("/api/save-tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    let data = {};
    try {
      data = await resp.json();
    } catch (parseErr) {
      const rawText = await resp.text().catch(() => "");
      throw new Error(`Server error (${resp.status}): ${rawText || resp.statusText}`);
    }

    if (!resp.ok) {
      let errMsg = "Save failed";
      if (typeof data.detail === "string") {
        errMsg = data.detail;
      } else if (Array.isArray(data.detail)) {
        errMsg = data.detail.map((e) => `${e.loc ? e.loc.join(".") : "field"}: ${e.msg}`).join("; ");
      } else if (data.detail) {
        errMsg = JSON.stringify(data.detail);
      }
      throw new Error(errMsg);
    }

    // Update local state
    currentVideo.classification_level = payload.classification_level;
    currentVideo.event_date = payload.event_date;
    currentVideo.time_of_day = payload.time_of_day;
    currentVideo.engagement_type = payload.engagement_type;
    currentVideo.movement_action = payload.movement_action;
    currentVideo.mood = payload.mood;
    currentVideo.emotions = payload.emotions;
    currentVideo.location = payload.location;
    currentVideo.location_coords = payload.location_coords;
    currentVideo.custom_tags = payload.custom_tags;
    currentVideo.summary = payload.summary;

    if (currentVideoClassification) {
      currentVideoClassification.textContent = classifications.length > 0 ? classifications.join(", ") : "Unclassified";
    }

    currentVideoStatus.textContent = "Tagged (XMP Saved)";
    currentVideoStatus.classList.add("tagged");

    renderVideoList();
  } catch (err) {
    if (!isSilent) {
      alert("Error saving tags: " + err.message);
    }
  } finally {
    saveTagsBtn.disabled = false;
    saveTagsBtn.innerHTML = "<span>💾</span> Save & Export XMP";
    if (saveTagsBtnBottom) {
      saveTagsBtnBottom.disabled = false;
      saveTagsBtnBottom.innerHTML = "<span>💾</span> Save Video Tags & Export XMP Sidecar";
    }
  }
}

// Utility: Format Seconds to MM:SS
function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

// External Drive Backup Logic
function toggleVideoBackupMark(path, event) {
  if (event) event.stopPropagation();
  if (appState.markedVideoPaths.has(path)) {
    appState.markedVideoPaths.delete(path);
  } else {
    appState.markedVideoPaths.add(path);
  }
  updateBackupCounters();
  renderVideoList();
}

function toggleCurrentVideoBackupMark() {
  if (appState.currentVideoIndex === -1) return;
  const currentVideo = appState.videos[appState.currentVideoIndex];
  toggleVideoBackupMark(currentVideo.video_path);
}

function toggleSelectAllBackup() {
  if (!selectAllBackup) return;
  const isChecked = selectAllBackup.checked;
  if (isChecked) {
    appState.videos.forEach((v) => appState.markedVideoPaths.add(v.video_path));
  } else {
    appState.markedVideoPaths.clear();
  }
  updateBackupCounters();
  renderVideoList();
}

function updateBackupCounters() {
  const count = appState.markedVideoPaths.size;
  if (markedBackupBadge) markedBackupBadge.textContent = `${count} Marked`;
  if (backupSelectedCounter) backupSelectedCounter.textContent = count;

  if (selectAllBackup && appState.videos.length > 0) {
    selectAllBackup.checked = count === appState.videos.length;
  }

  if (markBackupBtn && appState.currentVideoIndex !== -1) {
    const currentVideo = appState.videos[appState.currentVideoIndex];
    const isMarked = appState.markedVideoPaths.has(currentVideo.video_path);
    markBackupBtn.classList.toggle("marked", isMarked);
    markBackupBtn.innerHTML = isMarked
      ? `<span>🔖</span> Marked for Backup`
      : `<span>🔖</span> Mark for Backup`;
  }
}

async function executeBackup() {
  const markedPaths = Array.from(appState.markedVideoPaths);
  if (markedPaths.length === 0) {
    alert("Please mark at least one video for backup using the sidebar checkboxes or 'Mark for Backup' button!");
    return;
  }

  const destPath = backupDestinationInput.value.trim();
  const folderName = backupFolderNameInput.value.trim();

  if (!destPath) {
    alert("Please enter your External Hard Drive destination path (e.g. E:\\President_Archive or F:\\Backup)!");
    backupDestinationInput.focus();
    return;
  }

  if (!folderName) {
    alert("Please enter a new folder name for the backup (e.g. 2026-07-20_Kandy_Speech_Selection)!");
    backupFolderNameInput.focus();
    return;
  }

  const includeXmp = document.getElementById("backupIncludeXmp").checked;
  const includeMeta = document.getElementById("backupIncludeMeta").checked;

  startBackupBtn.disabled = true;
  startBackupBtn.innerHTML = "<span>⏳</span> Copying Footage & XMP Files...";

  backupStatusBanner.classList.remove("hidden");
  backupStatusBanner.className = "backup-status-banner info";
  backupStatusBanner.textContent = `Copying ${markedPaths.length} marked footage file(s) and sidecar XMP files to ${destPath}...`;

  try {
    const resp = await fetch("/api/backup-footage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        video_paths: markedPaths,
        destination_path: destPath,
        new_folder_name: folderName,
        include_xmp: includeXmp,
        include_meta_files: includeMeta
      }),
    });

    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Backup failed");

    backupStatusBanner.className = "backup-status-banner success";
    backupStatusBanner.innerHTML = `<strong>✅ ${data.message}</strong><br><small>Target Path: ${data.target_directory}</small>`;
  } catch (err) {
    backupStatusBanner.className = "backup-status-banner error";
    backupStatusBanner.textContent = "Error performing backup: " + err.message;
  } finally {
    startBackupBtn.disabled = false;
    startBackupBtn.innerHTML = "<span>💾</span> Backup Marked Footages & XMP";
  }
}

// Copy tags & details from current active video to all footages below it
async function applyTagsToBelow() {
  if (appState.currentVideoIndex === -1) {
    alert("Please select a video first.");
    return;
  }

  const currentIndex = appState.currentVideoIndex;
  const currentVideo = appState.videos[currentIndex];
  const targetCount = appState.videos.length - (currentIndex + 1);

  if (targetCount <= 0) {
    alert("This is the last video in the list. There are no footages below it.");
    return;
  }

  const confirmMsg = `Copy tags & details from "${currentVideo.video_name}" to the remaining ${targetCount} footage(s) below it?`;
  if (!confirm(confirmMsg)) return;

  // 1. Ensure current video's tags are saved to local state first
  const classifications = getPillValues("classificationOptions");
  const eventDate = eventDateInput ? eventDateInput.value.trim() : "";
  const timeOfDay = getPillValues("timeOfDayOptions");
  const engagements = getPillValues("engagementOptions");
  const movements = getPillValues("movementOptions");
  const moods = getPillValues("moodOptions");
  const emotions = getPillValues("emotionOptions");
  const location = locationInput.value.trim();
  const summary = summaryInput.value.trim();

  let coords = null;
  if (appState.marker) {
    const pos = appState.marker.getLatLng();
    coords = { lat: pos.lat, lng: pos.lng };
  }

  // First save current video
  await saveCurrentTags();

  // 2. Loop through all videos below the current index
  const applyBtnTop = document.getElementById("applyToBelowBtn");
  const applyBtnBottom = document.getElementById("applyToBelowBtnBottom");

  if (applyBtnTop) {
    applyBtnTop.disabled = true;
    applyBtnTop.innerHTML = "<span>⏳</span> Applying...";
  }
  if (applyBtnBottom) {
    applyBtnBottom.disabled = true;
    applyBtnBottom.innerHTML = "<span>⏳</span> Applying to Footages Below...";
  }

  let successCount = 0;
  for (let i = currentIndex + 1; i < appState.videos.length; i++) {
    const targetVideo = appState.videos[i];

    // Copy tag properties
    targetVideo.classification_level = [...classifications];
    targetVideo.event_date = eventDate;
    targetVideo.time_of_day = [...timeOfDay];
    targetVideo.engagement_type = [...engagements];
    targetVideo.movement_action = [...movements];
    targetVideo.mood = [...moods];
    targetVideo.emotions = [...emotions];
    targetVideo.location = location;
    targetVideo.location_coords = coords ? { ...coords } : null;
    targetVideo.custom_tags = [...appState.customTags];
    targetVideo.summary = summary;

    const payload = {
      video_path: targetVideo.video_path,
      classification_level: targetVideo.classification_level,
      event_date: targetVideo.event_date,
      time_of_day: targetVideo.time_of_day,
      engagement_type: targetVideo.engagement_type,
      movement_action: targetVideo.movement_action,
      mood: targetVideo.mood,
      emotions: targetVideo.emotions,
      location: targetVideo.location,
      location_coords: targetVideo.location_coords,
      custom_tags: targetVideo.custom_tags,
      summary: targetVideo.summary,
    };

    try {
      const resp = await fetch("/api/save-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (resp.ok) successCount++;
    } catch (e) {
      console.error("Batch save error for video:", targetVideo.video_name, e);
    }
  }

  if (applyBtnTop) {
    applyBtnTop.disabled = false;
    applyBtnTop.innerHTML = "<span>⬇️</span> Copy Tags to Footages Below";
  }
  if (applyBtnBottom) {
    applyBtnBottom.disabled = false;
    applyBtnBottom.innerHTML = "<span>⬇️</span> Copy Tags to All Footages Below";
  }

  renderVideoList();
  alert(`Successfully applied tags and exported XMP sidecars for ${successCount} footage(s) below!`);
}
