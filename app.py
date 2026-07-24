import os
import sys
import glob
import json
import csv
import shutil
import hashlib
import random
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import List, Optional, Dict, Any, Union

from fastapi import FastAPI, HTTPException, Request, Query, Body
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import cv2

# Optional Gemini AI import
try:
    from google import genai
    from google.genai import types
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False

app = FastAPI(title="President Footage Video Tagger", version="1.0.0")

# CORS middleware for local web app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Application paths
BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = BASE_DIR / ".cache"
CACHE_DIR.mkdir(exist_ok=True)

STATIC_DIR = BASE_DIR / "static"
STATIC_DIR.mkdir(exist_ok=True)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Video extension list
SUPPORTED_EXTENSIONS = {".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"}


# Models
class VideoMetadata(BaseModel):
    video_path: str
    video_name: str
    duration_seconds: float = 0.0
    resolution: str = ""
    classification_level: Any = Field(default_factory=list)
    event_date: Any = ""
    time_of_day: Any = Field(default_factory=list)
    engagement_type: Any = Field(default_factory=list)
    movement_action: Any = Field(default_factory=list)
    mood: Any = Field(default_factory=list)
    emotions: Any = Field(default_factory=list)
    location: Any = ""
    location_coords: Any = None
    custom_tags: Any = Field(default_factory=list)
    summary: Any = ""
    snapshots: List[str] = Field(default_factory=list)


class FolderScanRequest(BaseModel):
    folder_path: str
    snapshot_count: int = 6


from pydantic import BaseModel, Field, ConfigDict

class SaveTagsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    video_path: str
    classification_level: Optional[Any] = Field(default_factory=list)
    event_date: Optional[Any] = ""
    time_of_day: Optional[Any] = Field(default_factory=list)
    engagement_type: Optional[Any] = Field(default_factory=list)
    movement_action: Optional[Any] = Field(default_factory=list)
    mood: Optional[Any] = Field(default_factory=list)
    emotions: Optional[Any] = Field(default_factory=list)
    location: Optional[Any] = ""
    location_coords: Optional[Any] = None
    custom_tags: Optional[Any] = Field(default_factory=list)
    summary: Optional[Any] = ""




class BackupRequest(BaseModel):
    video_paths: List[str]
    destination_path: str
    new_folder_name: str
    include_xmp: bool = True
    include_meta_files: bool = True


class AISuggestRequest(BaseModel):
    video_path: str
    api_key: Optional[str] = None


# Utility functions
def get_video_hash(filepath: str) -> str:
    """Generate MD5 hash of video filepath for cache indexing."""
    return hashlib.md5(filepath.encode("utf-8")).hexdigest()


def extract_snapshots(video_path: str, count: int = 10) -> List[str]:
    """Extract N keyframe snapshots from video using OpenCV."""
    video_hash = get_video_hash(video_path)
    video_cache_dir = CACHE_DIR / video_hash
    video_cache_dir.mkdir(exist_ok=True)

    # Check if snapshots already exist
    existing = sorted(glob.glob(str(video_cache_dir / "snap_*.jpg")))
    if len(existing) >= count:
        return [f"/api/snapshot/{video_hash}/{Path(f).name}" for f in existing[:count]]

    snapshots_rel_paths = []
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return []

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
    
    if total_frames <= 0:
        cap.release()
        return []

    # Calculate frame positions spread evenly across the video
    step = max(1, total_frames // (count + 1))
    frame_indices = [step * (i + 1) for i in range(count)]

    for idx, frame_no in enumerate(frame_indices):
        cap.set(cv2.CAP_PROP_POS_FRAMES, min(frame_no, total_frames - 1))
        ret, frame = cap.read()
        if ret and frame is not None:
            # Resize thumbnail for fast browser loading (e.g. 720p max)
            h, w = frame.shape[:2]
            if w > 1280:
                scale = 1280 / w
                frame = cv2.resize(frame, (1280, int(h * scale)))
            
            snap_name = f"snap_{idx:02d}.jpg"
            snap_path = video_cache_dir / snap_name
            cv2.imwrite(str(snap_path), frame, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
            snapshots_rel_paths.append(f"/api/snapshot/{video_hash}/{snap_name}")

    cap.release()
    return snapshots_rel_paths


def get_video_info(video_path: str):
    """Retrieve video duration and resolution using OpenCV."""
    cap = cv2.VideoCapture(video_path)
    duration = 0.0
    resolution = "Unknown"
    if cap.isOpened():
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if total_frames > 0 and fps > 0:
            duration = round(total_frames / fps, 1)
        if width > 0 and height > 0:
            resolution = f"{width}x{height}"
        cap.release()
    return duration, resolution


def generate_xmp_sidecar_content(data: SaveTagsRequest) -> str:
    """
    Generate Adobe Premiere Pro & DaVinci Resolve compliant XMP metadata XML string.
    """
    def to_list(val):
        if isinstance(val, list):
            return val
        if isinstance(val, str) and val.strip():
            return [val.strip()]
        return []

    classifications = to_list(data.classification_level)
    tods = to_list(data.time_of_day)
    engagements = to_list(data.engagement_type)
    movements = to_list(data.movement_action)
    moods = to_list(data.mood)
    emotions = to_list(data.emotions)
    custom_tags = to_list(data.custom_tags)

    all_tags = []
    for cls in classifications:
        all_tags.append(f"Classification:{cls}")
    if data.event_date:
        all_tags.append(f"Date:{data.event_date}")
    for tod in tods:
        all_tags.append(f"TimeOfDay:{tod}")
    for eng in engagements:
        all_tags.append(f"Engagement:{eng}")
    for m in movements:
        all_tags.append(f"Movement:{m}")
    for md in moods:
        all_tags.append(f"Mood:{md}")
    for e in emotions:
        all_tags.append(f"Emotion:{e}")
    if data.location:
        all_tags.append(f"Location:{data.location}")
    for c in custom_tags:
        all_tags.append(c)

    tags_rdf = "\n        ".join([f"<rdf:li>{t}</rdf:li>" for t in all_tags])
    
    hierarchical_tags = []
    for cls in classifications:
        hierarchical_tags.append(f"<rdf:li>Classification|{cls}</rdf:li>")
    if data.event_date:
        hierarchical_tags.append(f"<rdf:li>Date|{data.event_date}</rdf:li>")
    for tod in tods:
        hierarchical_tags.append(f"<rdf:li>TimeOfDay|{tod}</rdf:li>")
    for eng in engagements:
        hierarchical_tags.append(f"<rdf:li>Engagement|{eng}</rdf:li>")
    for m in movements:
        hierarchical_tags.append(f"<rdf:li>Movement|{m}</rdf:li>")
    for md in moods:
        hierarchical_tags.append(f"<rdf:li>Mood|{md}</rdf:li>")
    for e in emotions:
        hierarchical_tags.append(f"<rdf:li>Emotion|{e}</rdf:li>")
    if data.location:
        hierarchical_tags.append(f"<rdf:li>Location|{data.location}</rdf:li>")
    for c in custom_tags:
        hierarchical_tags.append(f"<rdf:li>Custom|{c}</rdf:li>")

    hierarchical_rdf = "\n        ".join(hierarchical_tags)
    create_date_xml = f"<xmp:CreateDate>{data.event_date}</xmp:CreateDate>" if data.event_date else ""
    summary_txt = data.summary or ""
    location_txt = data.location or ""

    xmp_template = f"""<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:xmpDM="http://ns.adobe.com/xmp/1.0/DynamicMedia/"
    xmlns:lr="http://ns.adobe.com/lightroom/1.0/">
   <dc:description>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">{summary_txt}</rdf:li>
    </rdf:Alt>
   </dc:description>
   <dc:subject>
    <rdf:Bag>
        {tags_rdf}
    </rdf:Bag>
   </dc:subject>
   <lr:hierarchicalSubject>
    <rdf:Bag>
        {hierarchical_rdf}
    </rdf:Bag>
   </lr:hierarchicalSubject>
   {create_date_xml}
   <xmpDM:logComment>{summary_txt}</xmpDM:logComment>
   <xmp:location>{location_txt}</xmp:location>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>"""
    return xmp_template


def read_existing_metadata(video_path: str) -> Dict[str, Any]:
    """Read metadata from sidecar .xmp or json file if available."""
    vpath = Path(video_path)
    meta = {
        "classification_level": [],
        "event_date": "",
        "time_of_day": [],
        "engagement_type": [],
        "movement_action": [],
        "mood": [],
        "emotions": [],
        "location": "",
        "location_coords": None,
        "custom_tags": [],
        "summary": ""
    }

    # 1. Check for sidecar JSON in video folder
    folder_json = vpath.parent / "metadata.json"
    if folder_json.exists():
        try:
            with open(folder_json, "r", encoding="utf-8") as f:
                jdata = json.load(f)
                if video_path in jdata:
                    return jdata[video_path]
                elif vpath.name in jdata:
                    return jdata[vpath.name]
        except Exception:
            pass

    # 2. Check for cache fallback JSON
    try:
        v_hash = hashlib.md5(str(vpath.resolve()).encode("utf-8")).hexdigest()
        cache_json = CACHE_DIR / v_hash / "metadata.json"
        if cache_json.exists():
            with open(cache_json, "r", encoding="utf-8") as f:
                jdata = json.load(f)
                if video_path in jdata:
                    return jdata[video_path]
                elif vpath.name in jdata:
                    return jdata[vpath.name]
    except Exception:
        pass

    return meta


# API Routes

@app.get("/")
def get_index():
    """Serve SPA index page."""
    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        return JSONResponse({"status": "App ready", "message": "Frontend building..."})
    return FileResponse(str(index_path))


@app.post("/api/scan-folder")
def scan_folder(payload: FolderScanRequest):
    """Scan a local directory for video files and extract snapshot keyframes."""
    folder = Path(payload.folder_path.strip('"').strip("'"))
    if not folder.exists() or not folder.is_dir():
        raise HTTPException(status_code=400, detail=f"Directory not found: {payload.folder_path}")

    video_files = []
    for ext in SUPPORTED_EXTENSIONS:
        video_files.extend(list(folder.glob(f"*{ext}")))
        video_files.extend(list(folder.glob(f"*{ext.upper()}")))

    video_files = sorted(list(set(video_files)))

    result = []
    for vf in video_files:
        v_str = str(vf.resolve())
        duration, res = get_video_info(v_str)
        snapshots = extract_snapshots(v_str, count=payload.snapshot_count)
        existing_meta = read_existing_metadata(v_str)

        vm = VideoMetadata(
            video_path=v_str,
            video_name=vf.name,
            duration_seconds=duration,
            resolution=res,
            classification_level=existing_meta.get("classification_level", []),
            event_date=existing_meta.get("event_date", ""),
            time_of_day=existing_meta.get("time_of_day", []),
            engagement_type=existing_meta.get("engagement_type", []),
            movement_action=existing_meta.get("movement_action", []),
            mood=existing_meta.get("mood", []),
            emotions=existing_meta.get("emotions", []),
            location=existing_meta.get("location", ""),
            location_coords=existing_meta.get("location_coords"),
            custom_tags=existing_meta.get("custom_tags", []),
            summary=existing_meta.get("summary", ""),
            snapshots=snapshots
        )
        result.append(vm)

    return {"status": "success", "folder": str(folder), "count": len(result), "videos": result}


@app.get("/api/snapshot/{video_hash}/{filename}")
def get_snapshot(video_hash: str, filename: str):
    """Serve snapshot image file."""
    snap_path = CACHE_DIR / video_hash / filename
    if not snap_path.exists():
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return FileResponse(str(snap_path), media_type="image/jpeg")


@app.get("/api/video-file")
def get_video_stream(path: str):
    """Stream local video file for browser HTML5 video playback."""
    vpath = Path(path)
    if not vpath.exists():
        raise HTTPException(status_code=404, detail="Video file not found")
    return FileResponse(str(vpath), media_type="video/mp4")


@app.post("/api/save-tags")
def save_tags(payload: SaveTagsRequest):
    """
    Save tags to:
    1. Local cache & memory DB (guarantees persistence even if drive is read-only)
    2. Adobe/Resolve compliant .xmp sidecar file (video folder or cache fallback)
    3. Master metadata.json & tags.csv (video folder or cache fallback)
    """
    vpath = Path(payload.video_path)
    folder = vpath.parent

    # Calculate cache folder for local fallback storage
    v_hash = hashlib.md5(str(vpath).encode("utf-8")).hexdigest()
    cache_folder = CACHE_DIR / v_hash
    try:
        cache_folder.mkdir(parents=True, exist_ok=True)
    except Exception:
        pass

    # 1. Always write to app cache metadata.json (Guarantees local persistence!)
    cache_json_path = cache_folder / "metadata.json"
    cache_db = {}
    if cache_json_path.exists():
        try:
            with open(cache_json_path, "r", encoding="utf-8") as f:
                cache_db = json.load(f)
        except Exception:
            cache_db = {}
    cache_db[vpath.name] = payload.dict()
    cache_db[str(vpath)] = payload.dict()
    try:
        with open(cache_json_path, "w", encoding="utf-8") as f:
            json.dump(cache_db, f, indent=2)
    except Exception as e:
        print(f"Cache metadata write warning: {e}")

    # Generate XMP content
    xmp_content = generate_xmp_sidecar_content(payload)

    # 2. Try writing XMP sidecar file to video folder (with fallback to cache folder)
    xmp_file = vpath.with_suffix(".xmp")
    xmp_saved = False
    try:
        if folder.exists():
            with open(xmp_file, "w", encoding="utf-8") as f:
                f.write(xmp_content)
            xmp_saved = True
    except Exception as e:
        print(f"Primary XMP write skipped for {vpath.name}: {e}")

    if not xmp_saved:
        xmp_file = cache_folder / f"{vpath.name}.xmp"
        try:
            with open(xmp_file, "w", encoding="utf-8") as f:
                f.write(xmp_content)
            xmp_saved = True
        except Exception as e:
            print(f"Fallback XMP write error: {e}")

    # 3. Try writing metadata.json & tags.csv to primary video folder
    try:
        if folder.exists():
            json_path = folder / "metadata.json"
            meta_db = {}
            if json_path.exists():
                try:
                    with open(json_path, "r", encoding="utf-8") as f:
                        meta_db = json.load(f)
                except Exception:
                    meta_db = {}
            meta_db[vpath.name] = payload.dict()
            with open(json_path, "w", encoding="utf-8") as f:
                json.dump(meta_db, f, indent=2)
    except Exception as e:
        print(f"Primary metadata.json write skipped: {e}")

    try:
        if folder.exists():
            csv_path = folder / "tags.csv"
            fieldnames = [
                "filename", "classification_level", "event_date", "time_of_day", "engagement_type", "movement_action", "mood", 
                "emotions", "location", "location_coords", "custom_tags", "summary"
            ]
            rows = []
            if csv_path.exists():
                try:
                    with open(csv_path, "r", encoding="utf-8", newline="") as f:
                        reader = csv.DictReader(f)
                        rows = [r for r in reader if r.get("filename") != vpath.name]
                except Exception:
                    rows = []

            def to_str(val):
                if isinstance(val, list):
                    return ", ".join([str(x) for x in val if str(x).strip()])
                if val:
                    return str(val)
                return ""

            rows.append({
                "filename": vpath.name,
                "classification_level": to_str(payload.classification_level),
                "event_date": to_str(payload.event_date),
                "time_of_day": to_str(payload.time_of_day),
                "engagement_type": to_str(payload.engagement_type),
                "movement_action": to_str(payload.movement_action),
                "mood": to_str(payload.mood),
                "emotions": to_str(payload.emotions),
                "location": to_str(payload.location),
                "location_coords": json.dumps(payload.location_coords) if payload.location_coords else "",
                "custom_tags": to_str(payload.custom_tags),
                "summary": to_str(payload.summary)
            })

            with open(csv_path, "w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(rows)
    except Exception as e:
        print(f"Primary tags.csv write skipped: {e}")

    return {
        "status": "success",
        "message": f"Tags saved for {vpath.name}",
        "xmp_file": str(xmp_file)
    }


@app.post("/api/ai-suggest")
def ai_suggest(payload: AISuggestRequest):
    """
    Use Gemini AI (or intelligent heuristics) to auto-suggest tags based on video snapshots.
    """
    vpath = Path(payload.video_path)
    if not vpath.exists():
        raise HTTPException(status_code=400, detail="Video file not found")

    video_hash = get_video_hash(str(vpath))
    snaps = sorted(glob.glob(str(CACHE_DIR / video_hash / "*.jpg")))

    api_key = payload.api_key or os.environ.get("GEMINI_API_KEY")

    if HAS_GENAI and api_key and snaps:
        try:
            client = genai.Client(api_key=api_key)
            
            # Prepare first 3 snapshots for AI prompt
            image_files = []
            for s in snaps[:3]:
                with open(s, "rb") as f:
                    image_files.append(types.Part.from_bytes(data=f.read(), mime_type="image/jpeg"))

            prompt = """
            Analyze these video snapshot frames of the President of Sri Lanka.
            Provide estimated metadata tags in JSON format matching official Sri Lankan Presidential taxonomy:
            {
              "engagement_type": "One of [Address to the Nation, Parliamentary Address, Cabinet Meeting, Bilateral Summit & Foreign Delegation, Diplomatic Credentials Ceremony, District Inspection Visit, State Banquet & Reception, Press Briefing, Religious / Cultural Ceremony, Airport Arrival / Departure]",
              "movement_action": ["List of physical movements e.g. Standing at podium, Walking with delegation, Seated at conference table, Lighting traditional oil lamp, Handshaking foreign dignitary, Unveiling plaque / Ribbon cutting, Saluting / Receiving Guard of Honour, Gesturing dynamically, Waving to public"],
              "mood": "One of [Formal, Dignified, Diplomatic, Solemn, Energetic, Warm, Focused, Reassuring]",
              "emotions": ["List of emotions e.g. Confident, Cheerful, Serious, Attentive, Determined, Grateful"],
              "location_description": "General setting if identifiable e.g. Presidential Secretariat, Colombo, President's House, Parliament (Kotte), Temple Trees, BIA Airport, Temple of the Tooth",
              "summary": "1-2 sentence description of what is taking place"
            }
            Return ONLY valid JSON.
            """

            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[*image_files, prompt]
            )

            # Parse response
            text = response.text.strip()
            if text.startswith("```json"):
                text = text[7:]
            if text.endswith("```"):
                text = text[:-3]
            
            data = json.loads(text.strip())
            return {
                "status": "success",
                "source": "gemini-ai",
                "engagement_type": data.get("engagement_type", "Address to the Nation"),
                "movement_action": data.get("movement_action", ["Standing at podium", "Gesturing dynamically"]),
                "mood": data.get("mood", "Dignified"),
                "emotions": data.get("emotions", ["Confident", "Focused"]),
                "location": data.get("location_description", "Presidential Secretariat, Colombo 01"),
                "summary": data.get("summary", "Presidential address footage.")
            }
        except Exception as e:
            print("Gemini API call failed, falling back to smart defaults:", e)

    # Heuristic smart suggestion fallback if no API key is provided
    fname = vpath.name.lower()
    engagement = "Address to the Nation"
    if "parliament" in fname:
        engagement = "Parliamentary Address"
    elif "cabinet" in fname:
        engagement = "Cabinet Meeting"
    elif "press" in fname or "briefing" in fname:
        engagement = "Press Briefing"
    elif "visit" in fname or "inspection" in fname:
        engagement = "District Inspection Visit"
    elif "meet" in fname or "bilateral" in fname or "diplomat" in fname:
        engagement = "Bilateral Summit & Foreign Delegation"
    elif "ceremony" in fname or "temple" in fname:
        engagement = "Religious / Cultural Ceremony"

    return {
        "status": "success",
        "source": "smart-heuristics",
        "engagement_type": engagement,
        "movement_action": ["Standing at podium", "Gesturing dynamically"],
        "mood": "Dignified",
        "emotions": ["Confident", "Attentive"],
        "location": "Presidential Secretariat, Colombo 01",
        "summary": f"President of Sri Lanka footage: {vpath.name}"
    }


@app.post("/api/backup-footage")
def backup_footage(payload: BackupRequest):
    """
    Backup marked footage files and their corresponding XMP sidecars
    to an external drive / backup directory into a new named folder.
    """
    dest = payload.destination_path.strip().strip('"').strip("'")
    folder_name = payload.new_folder_name.strip().strip('"').strip("'")

    if not dest:
        raise HTTPException(status_code=400, detail="Destination path cannot be empty")
    if not folder_name:
        raise HTTPException(status_code=400, detail="Backup folder name cannot be empty")
    if not payload.video_paths:
        raise HTTPException(status_code=400, detail="No videos marked for backup")

    target_dir = Path(dest) / folder_name
    try:
        target_dir.mkdir(parents=True, exist_ok=True)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to create target directory: {e}")

    copied_files = []
    failed_files = []
    xmp_count = 0

    meta_db = {}
    csv_rows = []

    for v_path_str in payload.video_paths:
        vpath = Path(v_path_str)
        if not vpath.exists():
            failed_files.append({"path": v_path_str, "reason": "File not found"})
            continue

        # 1. Copy video file
        dest_vpath = target_dir / vpath.name
        try:
            shutil.copy2(vpath, dest_vpath)
            copied_files.append(vpath.name)
        except Exception as e:
            failed_files.append({"path": v_path_str, "reason": str(e)})
            continue

        # 2. Copy or Generate XMP sidecar file
        if payload.include_xmp:
            xmp_file1 = vpath.with_suffix(vpath.suffix + ".xmp")
            xmp_file2 = vpath.with_suffix(".xmp")
            
            xmp_src = None
            if xmp_file1.exists():
                xmp_src = xmp_file1
            elif xmp_file2.exists():
                xmp_src = xmp_file2

            dest_xmp = target_dir / (vpath.name + ".xmp")

            if xmp_src:
                try:
                    shutil.copy2(xmp_src, dest_xmp)
                    xmp_count += 1
                except Exception as e:
                    print(f"Warning copying XMP for {vpath.name}: {e}")
            else:
                try:
                    existing_meta = read_existing_metadata(str(vpath))
                    save_req = SaveTagsRequest(
                        video_path=str(vpath),
                        classification_level=existing_meta.get("classification_level", []),
                        event_date=existing_meta.get("event_date", ""),
                        time_of_day=existing_meta.get("time_of_day", []),
                        engagement_type=existing_meta.get("engagement_type", []),
                        movement_action=existing_meta.get("movement_action", []),
                        mood=existing_meta.get("mood", []),
                        emotions=existing_meta.get("emotions", []),
                        location=existing_meta.get("location", ""),
                        location_coords=existing_meta.get("location_coords"),
                        custom_tags=existing_meta.get("custom_tags", []),
                        summary=existing_meta.get("summary", "")
                    )
                    xmp_content = generate_xmp_sidecar_content(save_req)
                    with open(dest_xmp, "w", encoding="utf-8") as f:
                        f.write(xmp_content)
                    xmp_count += 1
                except Exception as e:
                    print(f"Warning creating XMP for {vpath.name}: {e}")

        # 3. Collect metadata for target folder metadata.json & tags.csv
        if payload.include_meta_files:
            meta = read_existing_metadata(str(vpath))
            meta_db[vpath.name] = meta

            def to_str(val):
                if isinstance(val, list):
                    return ", ".join([str(x) for x in val if str(x).strip()])
                if val:
                    return str(val)
                return ""

            csv_rows.append({
                "filename": vpath.name,
                "classification_level": to_str(meta.get("classification_level")),
                "event_date": to_str(meta.get("event_date")),
                "time_of_day": to_str(meta.get("time_of_day")),
                "engagement_type": to_str(meta.get("engagement_type")),
                "movement_action": to_str(meta.get("movement_action")),
                "mood": to_str(meta.get("mood")),
                "emotions": to_str(meta.get("emotions")),
                "location": to_str(meta.get("location")),
                "location_coords": json.dumps(meta.get("location_coords")) if meta.get("location_coords") else "",
                "custom_tags": to_str(meta.get("custom_tags")),
                "summary": to_str(meta.get("summary"))
            })

    # Write target directory metadata.json and tags.csv
    if payload.include_meta_files and meta_db:
        try:
            with open(target_dir / "metadata.json", "w", encoding="utf-8") as f:
                json.dump(meta_db, f, indent=2)

            fieldnames = [
                "filename", "classification_level", "event_date", "time_of_day", "engagement_type", "movement_action", "mood", 
                "emotions", "location", "location_coords", "custom_tags", "summary"
            ]
            with open(target_dir / "tags.csv", "w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(csv_rows)
        except Exception as e:
            print(f"Warning writing backup index files: {e}")

    return {
        "status": "success",
        "message": f"Successfully backed up {len(copied_files)} video(s) and {xmp_count} XMP sidecar(s) to '{target_dir.name}'!",
        "target_directory": str(target_dir),
        "copied_count": len(copied_files),
        "xmp_count": xmp_count,
        "failed_count": len(failed_files),
        "failed_files": failed_files
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
