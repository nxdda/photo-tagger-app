import os
import sys
import glob
import json
import csv
import io
import shutil
import hashlib
import random
import re
import socket
import struct
import tempfile
import threading
import webbrowser
from datetime import datetime
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape as xml_escape
from pathlib import Path
from typing import List, Optional, Dict, Any, Union, Tuple

from fastapi import FastAPI, HTTPException, Request, Query, Body
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ConfigDict
import cv2
from PIL import Image, ExifTags, ImageOps

# Optional piexif import for lossless pure-Python EXIF embedding
try:
    import piexif
    HAS_PIEXIF = True
except ImportError:
    HAS_PIEXIF = False

# Optional Gemini AI import
try:
    from google import genai
    from google.genai import types
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False

app = FastAPI(title="President Footage & Photo Tagger Studio", version="2.1.0")

# CORS middleware for local web app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Application paths (supports both normal Python and PyInstaller frozen .exe)
if getattr(sys, "frozen", False):
    BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    BASE_DIR = Path(sys.executable).resolve().parent
else:
    BUNDLE_DIR = Path(__file__).resolve().parent
    BASE_DIR = BUNDLE_DIR

CACHE_DIR = BASE_DIR / ".cache"
CACHE_DIR.mkdir(exist_ok=True)

STATIC_DIR = BUNDLE_DIR / "static"
STATIC_DIR.mkdir(exist_ok=True)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Supported photo / image extensions
SUPPORTED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp", ".tiff", ".tif", ".bmp", 
    ".heic", ".dng", ".raw", ".arw", ".cr2", ".cr3", ".nef"
}


# Models
class PhotoMetadata(BaseModel):
    photo_path: str
    photo_name: str
    video_path: Optional[str] = ""  # Backwards-compatibility alias
    video_name: Optional[str] = ""  # Backwards-compatibility alias
    resolution: str = ""
    megapixels: str = ""
    file_size_mb: float = 0.0
    exif_info: Dict[str, Any] = Field(default_factory=dict)
    classification_level: Any = Field(default_factory=list)
    event_date: Any = ""
    photographer_name: Any = ""
    event_name: Any = ""
    time_of_day: Any = Field(default_factory=list)
    engagement_type: Any = Field(default_factory=list)
    shot_type: Any = Field(default_factory=list)
    movement_action: Any = Field(default_factory=list)
    environment_lighting: Any = Field(default_factory=list)
    mood: Any = Field(default_factory=list)
    emotions: Any = Field(default_factory=list)
    location: Any = ""
    location_coords: Any = None
    custom_tags: Any = Field(default_factory=list)
    summary: Any = ""
    thumbnail_url: str = ""
    preview_url: str = ""
    snapshots: List[str] = Field(default_factory=list)  # Backwards-compatibility alias


class FolderScanRequest(BaseModel):
    folder_path: str
    snapshot_count: int = 1


class SaveTagsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    photo_path: Optional[str] = None
    video_path: Optional[str] = None  # Backwards-compatibility alias
    classification_level: Optional[Any] = Field(default_factory=list)
    event_date: Optional[Any] = ""
    photographer_name: Optional[Any] = ""
    event_name: Optional[Any] = ""
    time_of_day: Optional[Any] = Field(default_factory=list)
    engagement_type: Optional[Any] = Field(default_factory=list)
    shot_type: Optional[Any] = Field(default_factory=list)
    movement_action: Optional[Any] = Field(default_factory=list)
    environment_lighting: Optional[Any] = Field(default_factory=list)
    mood: Optional[Any] = Field(default_factory=list)
    emotions: Optional[Any] = Field(default_factory=list)
    location: Optional[Any] = ""
    location_coords: Optional[Any] = None
    custom_tags: Optional[Any] = Field(default_factory=list)
    summary: Optional[Any] = ""

    def get_path(self) -> str:
        return self.photo_path or self.video_path or ""


class RenamePhotosRequest(BaseModel):
    photo_paths: List[str] = Field(default_factory=list)
    photographer_name: str = ""
    event_name: str = ""


class BackupRequest(BaseModel):
    photo_paths: Optional[List[str]] = Field(default_factory=list)
    video_paths: Optional[List[str]] = Field(default_factory=list)  # Backwards-compatibility alias
    destination_path: str
    new_folder_name: str
    photographer_name: Optional[str] = ""
    event_name: Optional[str] = ""
    include_xmp: bool = True
    include_meta_files: bool = True
    embed_metadata: bool = True
    import_to_lightroom: bool = False
    lightroom_exe_path: Optional[str] = None
    lightroom_watched_folder: Optional[str] = None  # Lightroom Auto-Import watched folder

    def get_paths(self) -> List[str]:
        return self.photo_paths or self.video_paths or []


import subprocess

def find_lightroom_exe(custom_path: Optional[str] = None) -> Optional[str]:
    """Find installed Adobe Lightroom Classic / CC executable on system."""
    if custom_path and os.path.exists(custom_path.strip('"').strip("'")):
        return custom_path.strip('"').strip("'")
    
    # 1. Common Windows install locations & glob matches
    common_paths = [
        r"C:\Program Files\Adobe\Adobe Lightroom Classic\Lightroom.exe",
        r"C:\Program Files\Adobe\Adobe Lightroom CC\lightroom.exe",
        r"C:\Program Files\Adobe\Adobe Lightroom\lightroom.exe",
        r"C:\Program Files (x86)\Adobe\Adobe Lightroom Classic\Lightroom.exe",
    ]
    glob_matches = glob.glob(r"C:\Program Files\Adobe\*Lightroom*\Lightroom.exe")
    glob_matches_lower = glob.glob(r"C:\Program Files\Adobe\*Lightroom*\lightroom.exe")
    common_paths.extend(glob_matches)
    common_paths.extend(glob_matches_lower)

    for p in common_paths:
        if os.path.exists(p):
            return p

    # 2. Windows Registry App Paths
    if os.name == 'nt':
        try:
            import winreg
            reg_keys = [
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Lightroom.exe"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\lightroom.exe"),
                (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Lightroom.exe"),
            ]
            for hkey, subkey in reg_keys:
                try:
                    with winreg.OpenKey(hkey, subkey) as key:
                        val, _ = winreg.QueryValueEx(key, "")
                        if val and os.path.exists(val):
                            return val
                except Exception:
                    pass
        except Exception:
            pass

    # 3. System PATH fallback
    lr_in_path = shutil.which("Lightroom.exe") or shutil.which("lightroom")
    if lr_in_path:
        return lr_in_path

    return None


def trigger_lightroom_import(
    folder_path: Path,
    file_names: List[str],
    custom_exe: Optional[str] = None,
    watched_folder: Optional[str] = None
) -> Dict[str, Any]:
    """
    Launch Adobe Lightroom Classic after backup.

    Strategy:
    1. If a Lightroom Auto-Import "watched folder" is configured, copy all backed-up
       media files into it — Lightroom will pick them up automatically.
    2. Open Adobe Lightroom Classic (so the user sees it launch / come to front).
    3. Also open the backup folder in Windows Explorer as a convenience.

    NOTE: Adobe Lightroom Classic has NO command-line import flags (-import does not exist).
    The only reliable programmatic import path is the watched folder (Auto Import) feature.
    """
    lr_exe = find_lightroom_exe(custom_exe)
    abs_folder = str(folder_path.resolve())
    messages = []
    watched_copied = 0

    # ── Step 1: Copy files to Lightroom watched folder if configured ──────────
    if watched_folder and watched_folder.strip():
        wf_path = Path(watched_folder.strip().strip('"').strip("'"))
        if wf_path.exists() and wf_path.is_dir():
            for fname in file_names:
                src = folder_path / fname
                if src.exists() and src.suffix.lower() not in ('.xmp', '.json', '.csv'):
                    try:
                        shutil.copy2(src, wf_path / fname)
                        # Also copy XMP sidecar if present
                        for xmp_name in [fname + ".xmp", src.stem + ".xmp"]:
                            xmp_src = folder_path / xmp_name
                            if xmp_src.exists():
                                shutil.copy2(xmp_src, wf_path / xmp_name)
                        watched_copied += 1
                    except Exception as wf_err:
                        print(f"Warning: Could not copy {fname} to watched folder: {wf_err}")
            if watched_copied:
                messages.append(f"Copied {watched_copied} photo(s) to Lightroom Auto-Import folder — Lightroom will import them automatically.")
            else:
                messages.append("Warning: No photos were copied to the Lightroom watched folder (folder may be empty or files are missing).")
        else:
            messages.append(f"Warning: Lightroom watched folder '{wf_path}' does not exist — skipping Auto-Import copy.")
    else:
        messages.append("Lightroom Auto-Import watched folder not configured. Photos were not auto-imported.")

    # ── Step 2: Open Lightroom ─────────────────────────────────────────────────
    if lr_exe:
        try:
            if os.name == 'nt':
                cmd_str = f'cmd.exe /c start "" "{lr_exe}"'
                print(f"Launching Lightroom: {cmd_str}")
                subprocess.Popen(cmd_str, shell=True)
            else:
                subprocess.Popen([lr_exe])
            messages.append(f"Opened Adobe Lightroom Classic ({Path(lr_exe).name}).")
        except Exception as e:
            messages.append(f"Warning: Could not launch Lightroom: {e}")
    else:
        messages.append("Adobe Lightroom Classic executable not found — please set the path manually.")

    # ── Step 3: Open backup folder in Windows Explorer ─────────────────────────
    if os.name == 'nt':
        try:
            subprocess.Popen(['explorer.exe', abs_folder])
            messages.append(f"Opened backup folder in Windows Explorer: {abs_folder}")
        except Exception as e:
            print(f"Could not open Explorer: {e}")

    return {
        "success": True,
        "exe": lr_exe,
        "watched_copied": watched_copied,
        "message": " ".join(messages)
    }


class AISuggestRequest(BaseModel):
    photo_path: Optional[str] = None
    video_path: Optional[str] = None  # Backwards-compatibility alias
    api_key: Optional[str] = None

    def get_path(self) -> str:
        return self.photo_path or self.video_path or ""


# Helper: File hash
def get_file_hash(filepath: str) -> str:
    """Generate MD5 hash of filepath for cache indexing."""
    return hashlib.md5(filepath.encode("utf-8")).hexdigest()


# Helper: EXIF conversion
def _convert_ratio(val):
    """Convert tuple or IFDRational ratio to float."""
    try:
        if hasattr(val, 'numerator') and hasattr(val, 'denominator'):
            return float(val.numerator) / float(val.denominator) if val.denominator != 0 else 0.0
        if isinstance(val, (tuple, list)) and len(val) == 2:
            return float(val[0]) / float(val[1]) if val[1] != 0 else 0.0
        return float(val)
    except Exception:
        return 0.0


def _parse_gps_coords(gps_info: Any) -> Optional[Dict[str, float]]:
    """Parse EXIF GPSInfo tags to decimal lat/lng."""
    try:
        if not isinstance(gps_info, dict):
            return None

        lat_data = gps_info.get(2)  # GPSLatitude
        lat_ref = gps_info.get(1, 'N')  # GPSLatitudeRef
        lng_data = gps_info.get(4)  # GPSLongitude
        lng_ref = gps_info.get(3, 'E')  # GPSLongitudeRef

        if not lat_data or not lng_data:
            return None

        def dms_to_deg(dms):
            d = _convert_ratio(dms[0])
            m = _convert_ratio(dms[1])
            s = _convert_ratio(dms[2])
            return d + (m / 60.0) + (s / 3600.0)

        lat = dms_to_deg(lat_data)
        if str(lat_ref).upper() == 'S':
            lat = -lat

        lng = dms_to_deg(lng_data)
        if str(lng_ref).upper() == 'W':
            lng = -lng

        return {"lat": round(lat, 6), "lng": round(lng, 6)}
    except Exception as e:
        print(f"GPS parsing error: {e}")
        return None


def extract_embedded_jpeg_bytes(filepath: str) -> Optional[bytes]:
    """Extract embedded JPEG preview image bytes from RAW file (CR3, CR2, NEF, ARW, DNG)."""
    try:
        with open(filepath, "rb") as f:
            data = f.read()

        starts = []
        pos = 0
        while True:
            idx = data.find(b"\xff\xd8\xff", pos)
            if idx == -1:
                break
            starts.append(idx)
            pos = idx + 3

        if not starts:
            return None

        candidates = []
        for start_idx in starts:
            end_idx = data.rfind(b"\xff\xd9", start_idx + 1000)
            if end_idx != -1 and end_idx > start_idx:
                chunk = data[start_idx : end_idx + 2]
                if len(chunk) > 10000:  # at least 10KB
                    try:
                        with Image.open(io.BytesIO(chunk)) as img:
                            w, h = img.size
                            if w >= 200 and h >= 200:
                                candidates.append((w * h, chunk))
                    except Exception:
                        pass

        if candidates:
            candidates.sort(key=lambda x: x[0], reverse=True)
            return candidates[0][1]

    except Exception as e:
        print(f"RAW embedded JPEG extraction warning for {filepath}: {e}")

    return None


def extract_exif_metadata(image_path: str) -> Dict[str, Any]:
    """Extract EXIF metadata from image file or embedded RAW preview using Pillow."""
    result = {
        "camera_make": "",
        "camera_model": "",
        "lens": "",
        "iso": "",
        "aperture": "",
        "shutter_speed": "",
        "focal_length": "",
        "date_taken": "",
        "width": 0,
        "height": 0,
        "gps": None
    }

    try:
        img_obj = None
        try:
            img_obj = Image.open(image_path)
            result["width"], result["height"] = img_obj.size
        except Exception:
            raw_bytes = extract_embedded_jpeg_bytes(image_path)
            if raw_bytes:
                img_obj = Image.open(io.BytesIO(raw_bytes))
                result["width"], result["height"] = img_obj.size

        if not img_obj:
            return result

        exif_raw = None
        if hasattr(img_obj, "_getexif"):
            try:
                exif_raw = img_obj._getexif()
            except Exception:
                exif_raw = None
        
        if not exif_raw and hasattr(img_obj, "getexif"):
            try:
                exif_raw = img_obj.getexif()
            except Exception:
                exif_raw = None

        if not exif_raw:
            return result

        tag_map = {}
        if hasattr(exif_raw, "items"):
            tag_map = {ExifTags.TAGS.get(k, k): v for k, v in exif_raw.items()}

        # Camera info
        result["camera_make"] = str(tag_map.get("Make", "")).strip()
        result["camera_model"] = str(tag_map.get("Model", "")).strip()

        # Lens info
        result["lens"] = str(tag_map.get("LensModel", tag_map.get("LensSpecification", ""))).strip()

        # ISO
        iso = tag_map.get("ISOSpeedRatings", tag_map.get("PhotographicSensitivity"))
        if iso:
            if isinstance(iso, (list, tuple)):
                result["iso"] = str(iso[0])
            else:
                result["iso"] = str(iso)

        # Aperture (FNumber)
        fnum = tag_map.get("FNumber")
        if fnum:
            result["aperture"] = f"f/{_convert_ratio(fnum):.1f}"

        # Shutter Speed (ExposureTime)
        exp = tag_map.get("ExposureTime")
        if exp:
            val = _convert_ratio(exp)
            if val > 0:
                if val < 1.0:
                    result["shutter_speed"] = f"1/{int(round(1.0 / val))}s"
                else:
                    result["shutter_speed"] = f"{val:.1f}s"

        # Focal Length
        flen = tag_map.get("FocalLength")
        if flen:
            result["focal_length"] = f"{int(round(_convert_ratio(flen)))}mm"

        # Date Taken
        dt_str = tag_map.get("DateTimeOriginal", tag_map.get("DateTime"))
        if dt_str:
            dt_parts = str(dt_str).split(" ")
            if len(dt_parts) > 0:
                date_formatted = dt_parts[0].replace(":", "-")
                result["date_taken"] = date_formatted

        # GPS Coordinates
        gps_info = tag_map.get("GPSInfo")
        if gps_info:
            result["gps"] = _parse_gps_coords(gps_info)

    except Exception as e:
        print(f"EXIF extraction warning for {image_path}: {e}")

    return result


def extract_photo_previews(image_path: str) -> Dict[str, str]:
    """
    Generate web-optimized thumbnail (sidebar ~400px) and preview (~1920px) images.
    Returns relative API paths.
    """
    photo_hash = get_file_hash(image_path)
    photo_cache_dir = CACHE_DIR / photo_hash
    photo_cache_dir.mkdir(exist_ok=True)

    thumb_path = photo_cache_dir / "thumb.jpg"
    preview_path = photo_cache_dir / "preview.jpg"

    thumb_url = f"/api/thumbnail/{photo_hash}/thumb.jpg"
    preview_url = f"/api/thumbnail/{photo_hash}/preview.jpg"

    if thumb_path.exists() and preview_path.exists():
        return {"thumbnail_url": thumb_url, "preview_url": preview_url}

    img = None
    # 1. Try opening directly with Pillow
    try:
        img = Image.open(image_path)
        img = ImageOps.exif_transpose(img)
    except Exception:
        img = None

    # 2. Try extracting embedded JPEG from RAW file (CR3, CR2, NEF, ARW, DNG, etc.)
    if img is None:
        try:
            raw_bytes = extract_embedded_jpeg_bytes(image_path)
            if raw_bytes:
                img = Image.open(io.BytesIO(raw_bytes))
                img = ImageOps.exif_transpose(img)
        except Exception as raw_err:
            print(f"RAW embedded preview extraction failed for {image_path}: {raw_err}")
            img = None

    # 3. Fallback to OpenCV
    if img is None:
        try:
            mat = cv2.imread(image_path)
            if mat is not None:
                h, w = mat.shape[:2]
                mat_rgb = cv2.cvtColor(mat, cv2.COLOR_BGR2RGB)
                img = Image.fromarray(mat_rgb)
        except Exception as cv_err:
            print(f"OpenCV preview fallback error for {image_path}: {cv_err}")
            img = None

    # 4. If all decoders fail, create clean fallback SVG/JPEG thumbnail badge
    if img is None:
        print(f"Creating fallback placeholder for unrecognized format: {image_path}")
        img = Image.new("RGB", (800, 600), color=(17, 24, 39))

    try:
        # Convert RGBA/P/other to RGB for JPEG saving
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")

        # Generate Thumbnail (~400px)
        if not thumb_path.exists():
            thumb_img = img.copy()
            thumb_img.thumbnail((400, 400), Image.Resampling.LANCZOS)
            thumb_img.save(str(thumb_path), "JPEG", quality=80)

        # Generate Web Preview (~1920px)
        if not preview_path.exists():
            w, h = img.size
            if w > 1920 or h > 1920:
                preview_img = img.copy()
                preview_img.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
                preview_img.save(str(preview_path), "JPEG", quality=85)
            else:
                img.save(str(preview_path), "JPEG", quality=85)

    except Exception as save_err:
        print(f"Error saving previews for {image_path}: {save_err}")

    return {"thumbnail_url": thumb_url, "preview_url": preview_url}


def generate_xmp_sidecar_content(data: SaveTagsRequest, exif_info: Optional[Dict[str, Any]] = None) -> str:
    """
    Generate Adobe Lightroom, Photoshop & Capture One compliant XMP metadata XML string.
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
    shots = to_list(data.shot_type)
    movements = to_list(data.movement_action)
    lighting = to_list(data.environment_lighting)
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
    for s in shots:
        all_tags.append(f"ShotType:{s}")
    for m in movements:
        all_tags.append(f"Movement:{m}")
    for l in lighting:
        all_tags.append(f"Lighting:{l}")
    for md in moods:
        all_tags.append(f"Mood:{md}")
    for e in emotions:
        all_tags.append(f"Emotion:{e}")
    if data.location:
        all_tags.append(f"Location:{data.location}")
    if data.photographer_name:
        all_tags.append(f"Photographer:{data.photographer_name}")
    if data.event_name:
        all_tags.append(f"Event:{data.event_name}")
    for c in custom_tags:
        all_tags.append(c)

    tags_rdf = "\n        ".join([f"<rdf:li>{xml_escape(str(t))}</rdf:li>" for t in all_tags])
    
    hierarchical_tags = []
    for cls in classifications:
        hierarchical_tags.append(f"<rdf:li>Classification|{xml_escape(str(cls))}</rdf:li>")
    if data.event_date:
        hierarchical_tags.append(f"<rdf:li>Date|{xml_escape(str(data.event_date))}</rdf:li>")
    for tod in tods:
        hierarchical_tags.append(f"<rdf:li>TimeOfDay|{xml_escape(str(tod))}</rdf:li>")
    for eng in engagements:
        hierarchical_tags.append(f"<rdf:li>Engagement|{xml_escape(str(eng))}</rdf:li>")
    for s in shots:
        hierarchical_tags.append(f"<rdf:li>ShotType|{xml_escape(str(s))}</rdf:li>")
    for m in movements:
        hierarchical_tags.append(f"<rdf:li>Movement|{xml_escape(str(m))}</rdf:li>")
    for l in lighting:
        hierarchical_tags.append(f"<rdf:li>Lighting|{xml_escape(str(l))}</rdf:li>")
    for md in moods:
        hierarchical_tags.append(f"<rdf:li>Mood|{xml_escape(str(md))}</rdf:li>")
    for e in emotions:
        hierarchical_tags.append(f"<rdf:li>Emotion|{xml_escape(str(e))}</rdf:li>")
    if data.location:
        hierarchical_tags.append(f"<rdf:li>Location|{xml_escape(str(data.location))}</rdf:li>")
    if data.photographer_name:
        hierarchical_tags.append(f"<rdf:li>Photographer|{xml_escape(str(data.photographer_name))}</rdf:li>")
    if data.event_name:
        hierarchical_tags.append(f"<rdf:li>Event|{xml_escape(str(data.event_name))}</rdf:li>")
    for c in custom_tags:
        hierarchical_tags.append(f"<rdf:li>Custom|{xml_escape(str(c))}</rdf:li>")

    hierarchical_rdf = "\n        ".join(hierarchical_tags)
    event_date_xml = xml_escape(str(data.event_date)) if data.event_date else ""
    create_date_xml = f"<xmp:CreateDate>{event_date_xml}</xmp:CreateDate>\n   <photoshop:DateCreated>{event_date_xml}</photoshop:DateCreated>" if event_date_xml else ""
    summary_txt = xml_escape(str(data.summary or ""))
    location_txt = xml_escape(str(data.location or ""))
    photographer_txt = xml_escape(str(data.photographer_name or ""))
    event_txt = xml_escape(str(data.event_name or ""))

    xmp_template = f"""<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
    xmlns:lr="http://ns.adobe.com/lightroom/1.0/">
   <dc:title>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">{event_txt}</rdf:li>
    </rdf:Alt>
   </dc:title>
   <dc:creator>
    <rdf:Seq>
     <rdf:li>{photographer_txt}</rdf:li>
    </rdf:Seq>
   </dc:creator>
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
   <xmp:location>{location_txt}</xmp:location>
   <photoshop:Headline>{event_txt}</photoshop:Headline>
   <xmp:Event>{event_txt}</xmp:Event>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>"""
    return xmp_template


# ── Hybrid Metadata Embedding (ExifTool -> Pure-Python piexif + JPEG XMP) ─────

EXIFTOOL_WRITABLE_EXTS = {
    ".jpg", ".jpeg", ".tif", ".tiff", ".png", ".webp",
    ".heic", ".dng", ".cr2", ".cr3", ".nef", ".arw"
}
PIEXIF_JPEG_EXTS = {".jpg", ".jpeg"}


def find_exiftool_exe() -> Optional[str]:
    """Locate bundled or system ExifTool executable."""
    candidates = [
        BASE_DIR / "bin" / "exiftool.exe",
        BASE_DIR / "exiftool.exe",
        BASE_DIR / "exiftool(-k).exe",
        BUNDLE_DIR / "bin" / "exiftool.exe",
        Path(r"C:\Program Files\ExifTool\exiftool.exe"),
        Path(r"C:\exiftool\exiftool.exe"),
        Path(r"C:\Windows\exiftool.exe"),
    ]
    for p in candidates:
        if p.exists():
            return str(p)

    in_path = shutil.which("exiftool") or shutil.which("exiftool.exe")
    if in_path:
        return in_path
    return None


def _collect_metadata_tags(meta: Dict[str, Any]) -> Tuple[List[str], List[str]]:
    """Collect flat and hierarchical tag lists from a photo metadata dict."""
    def to_list(val):
        if isinstance(val, list):
            return [str(x).strip() for x in val if str(x).strip()]
        if isinstance(val, str) and val.strip():
            return [val.strip()]
        return []

    all_tags: List[str] = []
    hier_tags: List[str] = []

    field_prefixes = [
        ("classification_level", "Classification"),
        ("time_of_day", "TimeOfDay"),
        ("engagement_type", "Engagement"),
        ("shot_type", "ShotType"),
        ("movement_action", "Movement"),
        ("environment_lighting", "Lighting"),
        ("mood", "Mood"),
        ("emotions", "Emotion"),
    ]

    for key, prefix in field_prefixes:
        for val in to_list(meta.get(key)):
            all_tags.append(f"{prefix}:{val}")
            hier_tags.append(f"{prefix}|{val}")

    scalar_prefixes = [
        ("event_date", "Date"),
        ("location", "Location"),
        ("photographer_name", "Photographer"),
        ("event_name", "Event"),
    ]
    for key, prefix in scalar_prefixes:
        val = str(meta.get(key) or "").strip()
        if val:
            all_tags.append(f"{prefix}:{val}")
            hier_tags.append(f"{prefix}|{val}")

    for c in to_list(meta.get("custom_tags")):
        all_tags.append(c)
        hier_tags.append(f"Custom|{c}")

    return all_tags, hier_tags


def _deg_to_dms_rational(deg: float) -> Tuple[Tuple[int, int], Tuple[int, int], Tuple[int, int]]:
    """Convert decimal degrees to EXIF GPS rational (deg, min, sec) tuples."""
    abs_deg = abs(float(deg))
    d = int(abs_deg)
    m_float = (abs_deg - d) * 60.0
    m = int(m_float)
    s = int(round((m_float - m) * 60.0 * 10000))
    return ((d, 1), (m, 1), (s, 10000))


def _inject_xmp_into_jpeg(jpeg_path: Path, xmp_xml: str) -> bool:
    """
    Losslessly insert or replace an XMP APP1 segment in a JPEG file without re-encoding pixels.
    """
    XMP_HEADER = b"http://ns.adobe.com/xap/1.0/\x00"
    xmp_payload = XMP_HEADER + xmp_xml.encode("utf-8")
    if len(xmp_payload) + 2 > 0xFFFF:
        print(f"XMP payload too large for JPEG APP1 ({len(xmp_payload)} bytes), skipping XMP embed.")
        return False

    data = jpeg_path.read_bytes()
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        return False

    # Walk JPEG segments up to SOS (0xFFDA) and strip any existing XMP APP1 segment
    out = bytearray(b"\xff\xd8")
    new_xmp_segment = b"\xff\xe1" + struct.pack(">H", len(xmp_payload) + 2) + xmp_payload
    xmp_inserted = False

    pos = 2
    n = len(data)
    while pos < n:
        if data[pos] != 0xFF:
            # Unexpected data; append remainder safely
            if not xmp_inserted:
                out.extend(new_xmp_segment)
                xmp_inserted = True
            out.extend(data[pos:])
            break

        # Skip fill 0xFF bytes
        marker_start = pos
        while pos < n and data[pos] == 0xFF:
            pos += 1
        if pos >= n:
            out.extend(data[marker_start:])
            break

        marker = data[pos]
        pos += 1

        # SOS (0xDA) or EOI (0xD9): insert XMP before image scan data and copy the rest verbatim
        if marker in (0xDA, 0xD9):
            if not xmp_inserted:
                out.extend(new_xmp_segment)
                xmp_inserted = True
            out.extend(data[marker_start:])
            break

        # Standalone markers without length (RST0-RST7, TEM)
        if 0xD0 <= marker <= 0xD7 or marker == 0x01:
            out.extend(data[marker_start:pos])
            continue

        if pos + 2 > n:
            out.extend(data[marker_start:])
            break

        seg_len = struct.unpack(">H", data[pos:pos + 2])[0]
        seg_end = pos + seg_len
        if seg_len < 2 or seg_end > n:
            out.extend(data[marker_start:])
            break

        seg_body = data[pos + 2:seg_end]

        # Skip existing XMP APP1 segment so we replace it cleanly
        if marker == 0xE1 and seg_body.startswith(XMP_HEADER):
            pos = seg_end
            continue

        # Keep existing segment (e.g., JFIF APP0, EXIF APP1, ICC, etc.)
        out.extend(data[marker_start:seg_end])

        # Insert XMP right after EXIF APP1 or APP0 for best compatibility
        if not xmp_inserted and marker in (0xE0, 0xE1):
            out.extend(new_xmp_segment)
            xmp_inserted = True

        pos = seg_end

    if not xmp_inserted:
        out.extend(new_xmp_segment)

    jpeg_path.write_bytes(bytes(out))
    return True


def _embed_with_exiftool(
    dest_path: Path,
    meta: Dict[str, Any],
    all_tags: List[str],
    hier_tags: List[str],
    exiftool_exe: str,
) -> Tuple[bool, str]:
    """Embed EXIF (Windows XP*), IPTC, and XMP metadata directly into dest_path via ExifTool."""
    args: List[str] = [
        "-overwrite_original",
        "-charset", "utf8",
        "-charset", "iptc=utf8",
    ]

    title = str(meta.get("event_name") or "").strip()
    subject = str(meta.get("location") or title).strip()
    summary = str(meta.get("summary") or "").strip()
    author = str(meta.get("photographer_name") or "").strip()
    event_date = str(meta.get("event_date") or "").strip()

    if title:
        args.append(f"-XPTitle={title}")
        args.append(f"-XMP-dc:Title={title}")
    if subject:
        args.append(f"-XPSubject={subject}")
        args.append(f"-XMP-photoshop:Headline={subject}")
    if summary:
        args.append(f"-XPComment={summary}")
        args.append(f"-EXIF:ImageDescription={summary}")
        args.append(f"-XMP-dc:Description={summary}")
    if author:
        args.append(f"-XPAuthor={author}")
        args.append(f"-EXIF:Artist={author}")
        args.append(f"-XMP-dc:Creator={author}")
    if event_date:
        args.append(f"-XMP-xmp:CreateDate={event_date}")
        args.append(f"-XMP-photoshop:DateCreated={event_date}")

    if all_tags:
        args.append(f"-XPKeywords={';'.join(all_tags)}")
        args.append("-IPTC:Keywords=")
        args.append("-XMP-dc:Subject=")
        for t in all_tags:
            args.append(f"-IPTC:Keywords={t}")
            args.append(f"-XMP-dc:Subject={t}")

    if hier_tags:
        args.append("-XMP-lr:HierarchicalSubject=")
        for ht in hier_tags:
            args.append(f"-XMP-lr:HierarchicalSubject={ht}")

    coords = meta.get("location_coords")
    if isinstance(coords, dict) and coords.get("lat") is not None and coords.get("lng") is not None:
        try:
            lat = float(coords["lat"])
            lng = float(coords["lng"])
            args.append(f"-GPSLatitude={abs(lat)}")
            args.append(f"-GPSLatitudeRef={'N' if lat >= 0 else 'S'}")
            args.append(f"-GPSLongitude={abs(lng)}")
            args.append(f"-GPSLongitudeRef={'E' if lng >= 0 else 'W'}")
        except Exception:
            pass

    if len(args) <= 5:
        return False, "no-metadata"

    tmp_argfile = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".args", delete=False) as tf:
            tmp_argfile = tf.name
            for a in args:
                tf.write(a + "\n")

        proc = subprocess.run(
            [exiftool_exe, "-@", tmp_argfile, str(dest_path)],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if proc.returncode == 0:
            return True, "exiftool"
        print(f"ExifTool warning for {dest_path.name}: {proc.stderr.strip()}")
        return False, "exiftool-failed"
    except Exception as e:
        print(f"ExifTool execution error for {dest_path.name}: {e}")
        return False, "exiftool-error"
    finally:
        if tmp_argfile and os.path.exists(tmp_argfile):
            try:
                os.remove(tmp_argfile)
            except Exception:
                pass


def _embed_with_piexif_and_xmp(
    dest_path: Path,
    meta: Dict[str, Any],
    all_tags: List[str],
    xmp_xml: str,
) -> Tuple[bool, str]:
    """
    Pure-Python lossless fallback for JPEG files:
    1. Writes Windows XP* EXIF tags + standard EXIF + GPS via piexif.insert (no re-encoding).
    2. Injects the XMP XML packet directly into a JPEG APP1 segment.
    """
    ext = dest_path.suffix.lower()
    if ext not in PIEXIF_JPEG_EXTS:
        return False, f"unsupported-without-exiftool({ext})"

    exif_written = False
    xmp_written = False

    if HAS_PIEXIF:
        try:
            try:
                exif_dict = piexif.load(str(dest_path))
            except Exception:
                exif_dict = {"0th": {}, "Exif": {}, "GPS": {}, "1st": {}, "thumbnail": None}

            zeroth = exif_dict.setdefault("0th", {})
            exif_ifd = exif_dict.setdefault("Exif", {})
            gps_ifd = exif_dict.setdefault("GPS", {})

            def to_xp_bytes(text: str) -> bytes:
                return (text + "\x00").encode("utf-16le")

            title = str(meta.get("event_name") or "").strip()
            subject = str(meta.get("location") or title).strip()
            summary = str(meta.get("summary") or "").strip()
            author = str(meta.get("photographer_name") or "").strip()
            event_date = str(meta.get("event_date") or "").strip()

            if title:
                zeroth[piexif.ImageIFD.XPTitle] = to_xp_bytes(title)
            if subject:
                zeroth[piexif.ImageIFD.XPSubject] = to_xp_bytes(subject)
            if all_tags:
                zeroth[piexif.ImageIFD.XPKeywords] = to_xp_bytes(";".join(all_tags))
            if summary:
                zeroth[piexif.ImageIFD.XPComment] = to_xp_bytes(summary)
                zeroth[piexif.ImageIFD.ImageDescription] = summary.encode("utf-8", errors="ignore")
            if author:
                zeroth[piexif.ImageIFD.XPAuthor] = to_xp_bytes(author)
                zeroth[piexif.ImageIFD.Artist] = author.encode("utf-8", errors="ignore")

            # Set DateTimeOriginal only if not already present in the photo's camera EXIF
            if event_date and piexif.ExifIFD.DateTimeOriginal not in exif_ifd:
                clean_d = event_date.replace("-", ":").split(" ")[0].strip()
                if len(clean_d) == 10 and clean_d.count(":") == 2:
                    exif_ifd[piexif.ExifIFD.DateTimeOriginal] = f"{clean_d} 00:00:00".encode("ascii", errors="ignore")

            coords = meta.get("location_coords")
            if isinstance(coords, dict) and coords.get("lat") is not None and coords.get("lng") is not None:
                try:
                    lat = float(coords["lat"])
                    lng = float(coords["lng"])
                    gps_ifd[piexif.GPSIFD.GPSLatitudeRef] = b"N" if lat >= 0 else b"S"
                    gps_ifd[piexif.GPSIFD.GPSLatitude] = _deg_to_dms_rational(lat)
                    gps_ifd[piexif.GPSIFD.GPSLongitudeRef] = b"E" if lng >= 0 else b"W"
                    gps_ifd[piexif.GPSIFD.GPSLongitude] = _deg_to_dms_rational(lng)
                except Exception:
                    pass

            # Sanitize known problematic camera tags (e.g. SceneType int -> bytes) before dump
            if 41729 in exif_ifd and isinstance(exif_ifd[41729], int):
                exif_ifd[41729] = bytes([exif_ifd[41729]])

            try:
                exif_bytes = piexif.dump(exif_dict)
            except Exception:
                # Fallback: dump with only our clean 0th + GPS tags if an exotic MakerNote broke piexif
                clean_dict = {
                    "0th": {k: v for k, v in zeroth.items() if k in (
                        piexif.ImageIFD.XPTitle, piexif.ImageIFD.XPSubject,
                        piexif.ImageIFD.XPKeywords, piexif.ImageIFD.XPComment,
                        piexif.ImageIFD.XPAuthor, piexif.ImageIFD.ImageDescription,
                        piexif.ImageIFD.Artist, piexif.ImageIFD.Make,
                        piexif.ImageIFD.Model, piexif.ImageIFD.Orientation,
                    )},
                    "Exif": {},
                    "GPS": gps_ifd,
                    "1st": {},
                    "thumbnail": None,
                }
                exif_bytes = piexif.dump(clean_dict)

            piexif.insert(exif_bytes, str(dest_path))
            exif_written = True
        except Exception as e:
            print(f"piexif embed warning for {dest_path.name}: {e}")

    if xmp_xml:
        try:
            xmp_written = _inject_xmp_into_jpeg(dest_path, xmp_xml)
        except Exception as e:
            print(f"JPEG XMP embed warning for {dest_path.name}: {e}")

    if exif_written and xmp_written:
        return True, "piexif+xmp"
    if exif_written:
        return True, "piexif"
    if xmp_written:
        return True, "xmp-app1"
    return False, "embed-failed"


def embed_metadata_into_photo(
    dest_path: Path,
    meta: Dict[str, Any],
    xmp_xml: str = "",
) -> Tuple[bool, str]:
    """
    Hybrid metadata embedder for backed-up photo files:
    1. Uses ExifTool if available on the system (supports JPEG, TIFF, PNG, WebP, HEIC, DNG, RAW).
    2. Falls back to pure-Python lossless piexif (Windows XP* EXIF + GPS) + JPEG XMP APP1 injection.
    """
    ext = dest_path.suffix.lower()
    all_tags, hier_tags = _collect_metadata_tags(meta)

    has_any_data = bool(
        all_tags
        or str(meta.get("summary") or "").strip()
        or str(meta.get("event_name") or "").strip()
        or str(meta.get("photographer_name") or "").strip()
        or str(meta.get("location") or "").strip()
        or meta.get("location_coords")
    )
    if not has_any_data:
        return False, "no-metadata"

    exiftool_exe = find_exiftool_exe()
    if exiftool_exe and ext in EXIFTOOL_WRITABLE_EXTS:
        ok, method = _embed_with_exiftool(dest_path, meta, all_tags, hier_tags, exiftool_exe)
        if ok:
            return True, method

    return _embed_with_piexif_and_xmp(dest_path, meta, all_tags, xmp_xml)


def parse_xmp_sidecar(xmp_path: Path) -> Dict[str, Any]:
    """Parse Adobe Lightroom compliant XMP sidecar file."""
    meta = {
        "classification_level": [],
        "event_date": "",
        "photographer_name": "",
        "event_name": "",
        "time_of_day": [],
        "engagement_type": [],
        "shot_type": [],
        "movement_action": [],
        "environment_lighting": [],
        "mood": [],
        "emotions": [],
        "location": "",
        "location_coords": None,
        "custom_tags": [],
        "summary": ""
    }

    try:
        tree = ET.parse(xmp_path)
        root = tree.getroot()

        namespaces = {
            'rdf': 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
            'dc': 'http://purl.org/dc/elements/1.1/',
            'xmp': 'http://ns.adobe.com/xap/1.0/',
            'photoshop': 'http://ns.adobe.com/photoshop/1.0/'
        }

        # Summary / Description
        desc_el = root.find('.//dc:description/rdf:Alt/rdf:li', namespaces)
        if desc_el is not None and desc_el.text:
            meta["summary"] = desc_el.text.strip()

        # Creator / Photographer
        creator_el = root.find('.//dc:creator/rdf:Seq/rdf:li', namespaces)
        if creator_el is not None and creator_el.text:
            meta["photographer_name"] = creator_el.text.strip()

        # Event / Headline
        event_el = root.find('.//photoshop:Headline', namespaces)
        if event_el is None:
            event_el = root.find('.//xmp:Event', namespaces)
        if event_el is not None and event_el.text:
            meta["event_name"] = event_el.text.strip()

        # Create Date
        date_el = root.find('.//xmp:CreateDate', namespaces)
        if date_el is not None and date_el.text:
            meta["event_date"] = date_el.text.strip()

        # Location
        loc_el = root.find('.//xmp:location', namespaces)
        if loc_el is not None and loc_el.text:
            meta["location"] = loc_el.text.strip()

        # Tags in dc:subject / rdf:Bag
        subject_lis = root.findall('.//dc:subject/rdf:Bag/rdf:li', namespaces)
        for li in subject_lis:
            if li.text:
                val = li.text.strip()
                if val.startswith("Classification:"):
                    meta["classification_level"].append(val.split(":", 1)[1])
                elif val.startswith("Date:"):
                    meta["event_date"] = val.split(":", 1)[1]
                elif val.startswith("Photographer:"):
                    meta["photographer_name"] = val.split(":", 1)[1]
                elif val.startswith("Event:"):
                    meta["event_name"] = val.split(":", 1)[1]
                elif val.startswith("TimeOfDay:"):
                    meta["time_of_day"].append(val.split(":", 1)[1])
                elif val.startswith("Engagement:"):
                    meta["engagement_type"].append(val.split(":", 1)[1])
                elif val.startswith("ShotType:"):
                    meta["shot_type"].append(val.split(":", 1)[1])
                elif val.startswith("Movement:"):
                    meta["movement_action"].append(val.split(":", 1)[1])
                elif val.startswith("Lighting:"):
                    meta["environment_lighting"].append(val.split(":", 1)[1])
                elif val.startswith("Mood:"):
                    meta["mood"].append(val.split(":", 1)[1])
                elif val.startswith("Emotion:"):
                    meta["emotions"].append(val.split(":", 1)[1])
                elif val.startswith("Location:"):
                    meta["location"] = val.split(":", 1)[1]
                else:
                    meta["custom_tags"].append(val)

    except Exception as e:
        print(f"XMP sidecar parsing warning for {xmp_path}: {e}")

    return meta


def read_existing_metadata(photo_path: str) -> Dict[str, Any]:
    """Read metadata from sidecar .xmp or json file if available."""
    ppath = Path(photo_path)
    meta = {
        "classification_level": [],
        "event_date": "",
        "time_of_day": [],
        "engagement_type": [],
        "shot_type": [],
        "movement_action": [],
        "environment_lighting": [],
        "mood": [],
        "emotions": [],
        "location": "",
        "location_coords": None,
        "custom_tags": [],
        "summary": ""
    }

    # 1. Check for sidecar JSON in photo folder
    folder_json = ppath.parent / "metadata.json"
    if folder_json.exists():
        try:
            with open(folder_json, "r", encoding="utf-8") as f:
                jdata = json.load(f)
                if photo_path in jdata:
                    return jdata[photo_path]
                elif ppath.name in jdata:
                    return jdata[ppath.name]
        except Exception:
            pass

    # 2. Check for sidecar .xmp file in photo folder (e.g. photo.xmp or photo.jpg.xmp)
    xmp1 = ppath.with_suffix(".xmp")
    xmp2 = ppath.with_suffix(ppath.suffix + ".xmp")
    if xmp1.exists():
        return parse_xmp_sidecar(xmp1)
    elif xmp2.exists():
        return parse_xmp_sidecar(xmp2)

    # 3. Check for cache fallback JSON
    try:
        p_hash = get_file_hash(str(ppath.resolve()))
        cache_json = CACHE_DIR / p_hash / "metadata.json"
        if cache_json.exists():
            with open(cache_json, "r", encoding="utf-8") as f:
                jdata = json.load(f)
                if photo_path in jdata:
                    return jdata[photo_path]
                elif ppath.name in jdata:
                    return jdata[ppath.name]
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


@app.post("/api/browse-folder")
def browse_folder(payload: Dict[str, Any] = Body(default={})):
    """Open a native OS folder picker dialog and return the selected directory path."""
    title = str(payload.get("title") or "Select Folder").replace("'", "''")
    initial_dir = str(payload.get("initial_dir") or "").strip().strip('"').strip("'")

    if os.name == "nt":
        ps_lines = [
            "Add-Type -AssemblyName System.Windows.Forms",
            "$owner = New-Object System.Windows.Forms.Form",
            "$owner.TopMost = $true",
            "$owner.StartPosition = 'Manual'",
            "$owner.Location = New-Object System.Drawing.Point(-32000, -32000)",
            "$owner.ShowInTaskbar = $false",
            "$owner.Show()",
            "$owner.Activate()",
            "$dlg = New-Object System.Windows.Forms.FolderBrowserDialog",
            f"$dlg.Description = '{title}'",
            "$dlg.UseDescriptionForTitle = $true",
            "$dlg.ShowNewFolderButton = $true",
        ]
        if initial_dir and os.path.isdir(initial_dir):
            safe_dir = initial_dir.replace("'", "''")
            ps_lines.append(f"$dlg.SelectedPath = '{safe_dir}'")
        ps_lines.extend([
            "$result = $dlg.ShowDialog($owner)",
            "$owner.Close()",
            "$owner.Dispose()",
            "if ($result -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }",
        ])
        ps_cmd = "; ".join(ps_lines)
        try:
            proc = subprocess.run(
                ["powershell", "-NoProfile", "-STA", "-Command", ps_cmd],
                capture_output=True,
                text=True,
                timeout=120,
            )
            selected = proc.stdout.strip()
            if selected:
                return {"status": "selected", "path": selected}
            return {"status": "cancelled", "path": ""}
        except subprocess.TimeoutExpired:
            return {"status": "cancelled", "path": ""}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Folder dialog failed: {e}")

    raise HTTPException(status_code=501, detail="Native folder dialog is only supported on Windows.")


@app.post("/api/scan-folder")
def scan_folder(payload: FolderScanRequest):
    """Scan a local directory for photo/image files and extract EXIF & thumbnail previews."""
    folder = Path(payload.folder_path.strip('"').strip("'"))
    if not folder.exists() or not folder.is_dir():
        raise HTTPException(status_code=400, detail=f"Directory not found: {payload.folder_path}")

    photo_files = []
    for ext in SUPPORTED_EXTENSIONS:
        photo_files.extend(list(folder.glob(f"*{ext}")))
        photo_files.extend(list(folder.glob(f"*{ext.upper()}")))

    photo_files = sorted(list(set(photo_files)))

    result = []
    for pf in photo_files:
        p_str = str(pf.resolve())

        # EXIF metadata
        exif = extract_exif_metadata(p_str)
        w, h = exif.get("width", 0), exif.get("height", 0)
        resolution = f"{w}x{h}" if w > 0 and h > 0 else "Unknown"
        megapixels = f"{(w * h) / 1000000:.1f} MP" if w > 0 and h > 0 else ""

        # File size
        fsize_mb = round(pf.stat().st_size / (1024 * 1024), 2)

        # Thumbnail & Web Preview URLs
        previews = extract_photo_previews(p_str)

        # Existing saved tags
        existing_meta = read_existing_metadata(p_str)

        # If date_taken present in EXIF and no saved date, prefill event_date
        event_date = existing_meta.get("event_date") or exif.get("date_taken", "")

        # If GPS present in EXIF and no saved location_coords, prefill location_coords
        location_coords = existing_meta.get("location_coords") or exif.get("gps")

        pm = PhotoMetadata(
            photo_path=p_str,
            photo_name=pf.name,
            video_path=p_str,  # Alias
            video_name=pf.name,  # Alias
            resolution=resolution,
            megapixels=megapixels,
            file_size_mb=fsize_mb,
            exif_info=exif,
            classification_level=existing_meta.get("classification_level", []),
            event_date=event_date,
            time_of_day=existing_meta.get("time_of_day", []),
            engagement_type=existing_meta.get("engagement_type", []),
            shot_type=existing_meta.get("shot_type", []),
            movement_action=existing_meta.get("movement_action", []),
            environment_lighting=existing_meta.get("environment_lighting", []),
            mood=existing_meta.get("mood", []),
            emotions=existing_meta.get("emotions", []),
            location=existing_meta.get("location", ""),
            location_coords=location_coords,
            custom_tags=existing_meta.get("custom_tags", []),
            summary=existing_meta.get("summary", ""),
            thumbnail_url=previews["thumbnail_url"],
            preview_url=previews["preview_url"],
            snapshots=[previews["thumbnail_url"], previews["preview_url"]]  # Alias
        )
        result.append(pm)

    return {
        "status": "success", 
        "folder": str(folder), 
        "count": len(result), 
        "photos": result,
        "videos": result  # Alias for backward-compatibility
    }


@app.get("/api/thumbnail/{photo_hash}/{filename}")
def get_thumbnail(photo_hash: str, filename: str):
    """Serve cached thumbnail or preview image file."""
    img_path = CACHE_DIR / photo_hash / filename
    if not img_path.exists():
        # Fallback: search for any image in cache folder
        cache_files = glob.glob(str(CACHE_DIR / photo_hash / "*.jpg"))
        if cache_files:
            return FileResponse(cache_files[0], media_type="image/jpeg")
        raise HTTPException(status_code=404, detail="Thumbnail not found")
    return FileResponse(str(img_path), media_type="image/jpeg")


@app.get("/api/photo-file")
@app.get("/api/video-file")  # Backwards-compatibility alias
def get_photo_file(path: str):
    """Stream local photo image file or serve cached web preview for RAW files."""
    ppath = Path(path)
    if not ppath.exists():
        raise HTTPException(status_code=404, detail="Photo file not found")
    
    ext = ppath.suffix.lower()

    # For RAW camera files (CR3, CR2, NEF, ARW, DNG, etc.), serve generated preview JPEG
    if ext in (".cr3", ".cr2", ".nef", ".arw", ".dng", ".raw", ".heic", ".tiff", ".tif"):
        previews = extract_photo_previews(str(ppath))
        photo_hash = get_file_hash(str(ppath))
        preview_file = CACHE_DIR / photo_hash / "preview.jpg"
        if preview_file.exists():
            return FileResponse(str(preview_file), media_type="image/jpeg")

    media_type = "image/jpeg"
    if ext in (".png",):
        media_type = "image/png"
    elif ext in (".webp",):
        media_type = "image/webp"
    elif ext in (".gif",):
        media_type = "image/gif"
    elif ext in (".bmp",):
        media_type = "image/bmp"

    return FileResponse(str(ppath), media_type=media_type)


@app.post("/api/save-tags")
def save_tags(payload: SaveTagsRequest):
    """
    Save tags to:
    1. Local cache & memory DB
    2. Adobe/Lightroom/Capture One compliant .xmp sidecar file
    3. Master metadata.json & tags.csv
    """
    p_path_str = payload.get_path()
    if not p_path_str:
        raise HTTPException(status_code=400, detail="Photo path required")

    ppath = Path(p_path_str)
    folder = ppath.parent

    p_hash = get_file_hash(str(ppath))
    cache_folder = CACHE_DIR / p_hash
    try:
        cache_folder.mkdir(parents=True, exist_ok=True)
    except Exception:
        pass

    # 1. Write to app cache metadata.json
    cache_json_path = cache_folder / "metadata.json"
    cache_db = {}
    if cache_json_path.exists():
        try:
            with open(cache_json_path, "r", encoding="utf-8") as f:
                cache_db = json.load(f)
        except Exception:
            cache_db = {}
    cache_db[ppath.name] = payload.dict()
    cache_db[str(ppath)] = payload.dict()
    try:
        with open(cache_json_path, "w", encoding="utf-8") as f:
            json.dump(cache_db, f, indent=2)
    except Exception as e:
        print(f"Cache metadata write warning: {e}")

    exif_info = extract_exif_metadata(str(ppath))
    xmp_content = generate_xmp_sidecar_content(payload, exif_info=exif_info)

    # 2. Write XMP sidecar file
    xmp_file = ppath.with_suffix(".xmp")
    xmp_saved = False
    try:
        if folder.exists():
            with open(xmp_file, "w", encoding="utf-8") as f:
                f.write(xmp_content)
            xmp_saved = True
    except Exception as e:
        print(f"Primary XMP write skipped for {ppath.name}: {e}")

    if not xmp_saved:
        xmp_file = cache_folder / f"{ppath.name}.xmp"
        try:
            with open(xmp_file, "w", encoding="utf-8") as f:
                f.write(xmp_content)
            xmp_saved = True
        except Exception as e:
            print(f"Fallback XMP write error: {e}")

    # 3. Write metadata.json & tags.csv to primary photo folder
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
            meta_db[ppath.name] = payload.dict()
            with open(json_path, "w", encoding="utf-8") as f:
                json.dump(meta_db, f, indent=2)
    except Exception as e:
        print(f"Primary metadata.json write skipped: {e}")

    try:
        if folder.exists():
            csv_path = folder / "tags.csv"
            fieldnames = [
                "filename", "classification_level", "event_date", "time_of_day", "engagement_type", 
                "shot_type", "movement_action", "environment_lighting", "mood", 
                "emotions", "location", "location_coords", "custom_tags", "summary"
            ]
            rows = []
            if csv_path.exists():
                try:
                    with open(csv_path, "r", encoding="utf-8", newline="") as f:
                        reader = csv.DictReader(f)
                        rows = [r for r in reader if r.get("filename") != ppath.name]
                except Exception:
                    rows = []

            def to_str(val):
                if isinstance(val, list):
                    return ", ".join([str(x) for x in val if str(x).strip()])
                if val:
                    return str(val)
                return ""

            rows.append({
                "filename": ppath.name,
                "classification_level": to_str(payload.classification_level),
                "event_date": to_str(payload.event_date),
                "time_of_day": to_str(payload.time_of_day),
                "engagement_type": to_str(payload.engagement_type),
                "shot_type": to_str(payload.shot_type),
                "movement_action": to_str(payload.movement_action),
                "environment_lighting": to_str(payload.environment_lighting),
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
        "message": f"Tags saved for {ppath.name}",
        "xmp_file": str(xmp_file)
    }


@app.post("/api/ai-suggest")
def ai_suggest(payload: AISuggestRequest):
    """
    Use Gemini AI Vision (or intelligent heuristics) to auto-suggest tags based on the photo.
    """
    p_path_str = payload.get_path()
    if not p_path_str:
        raise HTTPException(status_code=400, detail="Photo path required")

    ppath = Path(p_path_str)
    if not ppath.exists():
        raise HTTPException(status_code=400, detail="Photo file not found")

    previews = extract_photo_previews(str(ppath))
    photo_hash = get_file_hash(str(ppath))
    preview_file = CACHE_DIR / photo_hash / "preview.jpg"

    api_key = payload.api_key or os.environ.get("GEMINI_API_KEY")

    if HAS_GENAI and api_key and preview_file.exists():
        try:
            client = genai.Client(api_key=api_key)
            
            with open(preview_file, "rb") as f:
                image_bytes = f.read()

            image_part = types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg")

            prompt = """
            Analyze this photo of the President of Sri Lanka.
            Provide estimated metadata tags in JSON format matching official Sri Lankan Presidential photo taxonomy:
            {
              "engagement_type": ["One or more of [Address to the Nation, Parliamentary Address, Cabinet Meeting, Bilateral Summit & Foreign Delegation, Diplomatic Credentials Ceremony, District Inspection Visit, State Banquet & Reception, Press Briefing, Religious / Cultural Ceremony, Airport Arrival / Departure]"],
              "shot_type": ["One or more of [Official Portrait, Close-Up, Medium Shot, Wide Angle, Group Photo, Candid Shot, Podium Speech, Handshake Photo, Ceremonial Action]"],
              "movement_action": ["List of physical actions e.g. Standing at podium, Walking with delegation, Seated at conference table, Lighting traditional oil lamp, Handshaking foreign dignitary, Saluting / Receiving Guard of Honour, Gesturing dynamically, Waving to public]"],
              "environment_lighting": ["One or more of [Indoor Lighting, Outdoor Daylight, Natural Light, Flash / Studio Light, Night / Evening Light, Sunny, Overcast]"],
              "mood": ["One or more of [Formal, Dignified, Diplomatic, Solemn, Energetic, Warm, Focused, Reassuring]"],
              "emotions": ["List of emotions e.g. Confident, Cheerful, Serious, Attentive, Determined, Grateful"],
              "location_description": "General setting if identifiable e.g. Presidential Secretariat, Colombo, President's House, Parliament (Kotte), Temple Trees, BIA Airport, Temple of the Tooth",
              "summary": "1-2 sentence description of what is taking place in the photo"
            }
            Return ONLY valid JSON.
            """

            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[image_part, prompt]
            )

            text = response.text.strip()
            if text.startswith("```json"):
                text = text[7:]
            if text.startswith("```"):
                text = text[3:]
            if text.endswith("```"):
                text = text[:-3]
            
            data = json.loads(text.strip())

            def ensure_list(v, fallback):
                if isinstance(v, list):
                    return v
                if isinstance(v, str) and v.strip():
                    return [v.strip()]
                return fallback

            return {
                "status": "success",
                "source": "gemini-ai",
                "engagement_type": ensure_list(data.get("engagement_type"), ["Public Engagement"]),
                "shot_type": ensure_list(data.get("shot_type"), ["Medium Shot"]),
                "movement_action": ensure_list(data.get("movement_action"), ["Standing at podium", "Gesturing dynamically"]),
                "environment_lighting": ensure_list(data.get("environment_lighting"), ["Indoor Lighting"]),
                "mood": ensure_list(data.get("mood"), ["Dignified"]),
                "emotions": ensure_list(data.get("emotions"), ["Confident", "Focused"]),
                "location": data.get("location_description", "Presidential Secretariat, Colombo 01"),
                "summary": data.get("summary", f"Presidential photo: {ppath.name}")
            }
        except Exception as e:
            print("Gemini API call warning, using smart fallback:", e)

    # Heuristic smart suggestion fallback if no API key is provided or API call fails
    fname = ppath.name.lower()
    engagement = ["Public Engagement"]
    shot = ["Medium Shot"]
    movement = ["Standing at podium", "Gesturing dynamically"]
    environment = ["Indoor Lighting"]
    
    if "parliament" in fname:
        engagement = ["Parliamentary Address"]
        shot = ["Wide Angle"]
    elif "cabinet" in fname:
        engagement = ["Cabinet Meeting"]
        shot = ["Group Photo"]
    elif "press" in fname or "briefing" in fname:
        engagement = ["Press Briefing"]
        shot = ["Close-Up"]
    elif "visit" in fname or "inspection" in fname:
        engagement = ["District Inspection Visit"]
        shot = ["Candid Shot"]
        environment = ["Outdoor Daylight"]
    elif "meet" in fname or "bilateral" in fname or "diplomat" in fname:
        engagement = ["Bilateral Summit & Foreign Delegation"]
        shot = ["Handshake Photo"]
    elif "ceremony" in fname or "temple" in fname:
        engagement = ["Religious / Cultural Ceremony"]
        shot = ["Ceremonial Action"]

    return {
        "status": "success",
        "source": "smart-heuristics",
        "engagement_type": engagement,
        "shot_type": shot,
        "movement_action": movement,
        "environment_lighting": environment,
        "mood": ["Dignified"],
        "emotions": ["Confident", "Attentive"],
        "location": "Presidential Secretariat, Colombo 01",
        "summary": f"President of Sri Lanka photo: {ppath.name}"
    }


def get_initials(event_name: str) -> str:
    """Generate uppercase initials from event name (e.g. 'Presidential Briefing 2026' -> 'PB2026')."""
    if not event_name or not event_name.strip():
        return "EVT"
    words = re.findall(r'[A-Za-z0-9]+', event_name)
    if not words:
        return "EVT"
    res = []
    for w in words:
        if w.isdigit():
            res.append(w)
        else:
            res.append(w[0].upper())
    initials = "".join(res)
    return initials if initials else "EVT"


def sanitize_name(name: str) -> str:
    """Sanitize string into clean camelcase/alphanumeric for filename (e.g. 'John Doe' -> 'JohnDoe')."""
    if not name:
        return ""
    words = re.findall(r'[A-Za-z0-9]+', name)
    return "".join([w.capitalize() for w in words])


@app.post("/api/rename-photos")
def rename_photos(payload: RenamePhotosRequest):
    """
    Rename photos to [Date]_[Photographer]_[EventNameInitials]_[SeqNum].ext format.
    Also renames associated sidecar files (.xmp, metadata.json references).
    """
    if not payload.photo_paths:
        raise HTTPException(status_code=400, detail="No photos specified for renaming")

    renamed_items = []
    photographer = sanitize_name(payload.photographer_name) or "Photographer"
    initials = get_initials(payload.event_name)

    seq = 1
    for p_path_str in payload.photo_paths:
        ppath = Path(p_path_str)
        if not ppath.exists():
            continue

        existing_meta = read_existing_metadata(str(ppath))
        date_str = existing_meta.get("event_date")
        if not date_str:
            exif = extract_exif_metadata(str(ppath))
            date_str = exif.get("date_taken")
        if not date_str:
            date_str = datetime.now().strftime("%Y-%m-%d")
        
        # Clean date string (convert YYYY:MM:DD or YYYY-MM-DD to YYYY-MM-DD)
        date_str = str(date_str).replace(":", "-").split(" ")[0].strip()

        seq_str = f"{seq:03d}"
        new_filename = f"{date_str}_{photographer}_{initials}_{seq_str}{ppath.suffix}"
        new_ppath = ppath.parent / new_filename

        # Avoid collision if destination file already exists
        if new_ppath.exists() and new_ppath != ppath:
            alt_seq = 1
            while new_ppath.exists():
                new_filename = f"{date_str}_{photographer}_{initials}_{seq_str}_{alt_seq:02d}{ppath.suffix}"
                new_ppath = ppath.parent / new_filename
                alt_seq += 1

        try:
            old_str = str(ppath)
            new_str = str(new_ppath)
            if old_str != new_str:
                os.rename(ppath, new_ppath)

                # Rename XMP sidecar files if present
                for old_xmp in [ppath.with_suffix(".xmp"), ppath.with_suffix(ppath.suffix + ".xmp")]:
                    if old_xmp.exists():
                        new_xmp = new_ppath.with_suffix(".xmp")
                        try:
                            os.rename(old_xmp, new_xmp)
                        except Exception as xe:
                            print(f"XMP rename warning: {xe}")

            renamed_items.append({
                "old_path": old_str,
                "new_path": new_str,
                "old_name": ppath.name,
                "new_name": new_ppath.name
            })
            seq += 1
        except Exception as e:
            print(f"File rename failed for {ppath.name}: {e}")

    return {
        "status": "success",
        "message": f"Successfully renamed {len(renamed_items)} photo(s) to [Date]_[Photographer]_[EventInitials]_[Seq] format",
        "renamed_items": renamed_items
    }


@app.post("/api/backup-photos")
@app.post("/api/backup-footage")  # Backwards-compatibility alias
def backup_photos(payload: BackupRequest):
    """
    Backup marked photo files and their corresponding XMP sidecars
    to an external drive / backup directory into a new named folder.
    Automatically renames marked photos to [Date]_[Photographer]_[EventInitials]_[Seq] before backup.
    """
    dest = payload.destination_path.strip().strip('"').strip("'")
    folder_name = payload.new_folder_name.strip().strip('"').strip("'")
    paths = payload.get_paths()

    if not dest:
        raise HTTPException(status_code=400, detail="Destination path cannot be empty")
    if not folder_name:
        raise HTTPException(status_code=400, detail="Backup folder name cannot be empty")
    if not paths:
        raise HTTPException(status_code=400, detail="No photos marked for backup")

    # Capture full metadata before auto-rename (so JSON-only fields like location_coords survive rename)
    pre_rename_meta: Dict[str, Dict[str, Any]] = {}
    for p in paths:
        try:
            pre_rename_meta[p] = read_existing_metadata(p)
        except Exception:
            pass

    # 1. Auto-rename marked photos on disk first using Session Metadata
    path_map: Dict[str, str] = {}
    try:
        rename_req = RenamePhotosRequest(
            photo_paths=paths,
            photographer_name=payload.photographer_name or "",
            event_name=payload.event_name or ""
        )
        rename_res = rename_photos(rename_req)
        renamed_items = rename_res.get("renamed_items", [])
        
        # Build mapping of old_path -> new_path
        path_map = {item["old_path"]: item["new_path"] for item in renamed_items}
        updated_paths = [path_map.get(p, p) for p in paths]
    except Exception as re_err:
        print(f"Auto-rename warning during backup: {re_err}")
        updated_paths = paths

    new_to_old_meta: Dict[str, Dict[str, Any]] = {}
    for old_p, m in pre_rename_meta.items():
        new_to_old_meta[path_map.get(old_p, old_p)] = m

    target_dir = Path(dest) / folder_name
    try:
        target_dir.mkdir(parents=True, exist_ok=True)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to create target directory: {e}")

    copied_files = []
    failed_files = []
    xmp_count = 0
    embedded_count = 0
    embed_methods = set()

    meta_db = {}
    csv_rows = []

    for p_path_str in updated_paths:
        ppath = Path(p_path_str)
        if not ppath.exists():
            failed_files.append({"path": p_path_str, "reason": "File not found"})
            continue

        # 2. Copy photo file
        dest_ppath = target_dir / ppath.name
        try:
            shutil.copy2(ppath, dest_ppath)
            copied_files.append(ppath.name)
        except Exception as e:
            failed_files.append({"path": p_path_str, "reason": str(e)})
            continue

        # Read existing saved metadata once (prefer pre-rename metadata if richer) and fill session fallbacks
        existing_meta = read_existing_metadata(str(ppath))
        old_meta = new_to_old_meta.get(p_path_str) or {}
        for k, v in old_meta.items():
            if v and not existing_meta.get(k):
                existing_meta[k] = v
        if not existing_meta.get("photographer_name") and payload.photographer_name:
            existing_meta["photographer_name"] = payload.photographer_name
        if not existing_meta.get("event_name") and payload.event_name:
            existing_meta["event_name"] = payload.event_name

        # Build XMP content helper for embedding or sidecar generation
        save_req_for_xmp = SaveTagsRequest(
            photo_path=str(ppath),
            classification_level=existing_meta.get("classification_level", []),
            event_date=existing_meta.get("event_date", ""),
            photographer_name=existing_meta.get("photographer_name", ""),
            event_name=existing_meta.get("event_name", ""),
            time_of_day=existing_meta.get("time_of_day", []),
            engagement_type=existing_meta.get("engagement_type", []),
            shot_type=existing_meta.get("shot_type", []),
            movement_action=existing_meta.get("movement_action", []),
            environment_lighting=existing_meta.get("environment_lighting", []),
            mood=existing_meta.get("mood", []),
            emotions=existing_meta.get("emotions", []),
            location=existing_meta.get("location", ""),
            location_coords=existing_meta.get("location_coords"),
            custom_tags=existing_meta.get("custom_tags", []),
            summary=existing_meta.get("summary", "")
        )

        # 2b. Embed metadata directly into the BACKED-UP photo copy (originals stay untouched)
        if payload.embed_metadata:
            try:
                xmp_xml_for_embed = generate_xmp_sidecar_content(save_req_for_xmp)
                ok, method = embed_metadata_into_photo(dest_ppath, existing_meta, xmp_xml=xmp_xml_for_embed)
                if ok:
                    embedded_count += 1
                    embed_methods.add(method)
            except Exception as emb_err:
                print(f"Warning embedding metadata into {dest_ppath.name}: {emb_err}")

        # 3. Copy or Generate XMP sidecar file
        if payload.include_xmp:
            xmp_file1 = ppath.with_suffix(ppath.suffix + ".xmp")
            xmp_file2 = ppath.with_suffix(".xmp")
            
            xmp_src = None
            if xmp_file1.exists():
                xmp_src = xmp_file1
            elif xmp_file2.exists():
                xmp_src = xmp_file2

            dest_xmp = target_dir / (ppath.name + ".xmp")

            if xmp_src:
                try:
                    shutil.copy2(xmp_src, dest_xmp)
                    xmp_count += 1
                except Exception as e:
                    print(f"Warning copying XMP for {ppath.name}: {e}")
            else:
                try:
                    exif_info = extract_exif_metadata(str(ppath))
                    xmp_content = generate_xmp_sidecar_content(save_req_for_xmp, exif_info=exif_info)
                    with open(dest_xmp, "w", encoding="utf-8") as f:
                        f.write(xmp_content)
                    xmp_count += 1
                except Exception as e:
                    print(f"Warning creating XMP for {ppath.name}: {e}")

        # 4. Collect metadata for target folder metadata.json & tags.csv
        if payload.include_meta_files:
            meta = existing_meta
            meta_db[ppath.name] = meta

            def to_str(val):
                if isinstance(val, list):
                    return ", ".join([str(x) for x in val if str(x).strip()])
                if val:
                    return str(val)
                return ""

            csv_rows.append({
                "filename": ppath.name,
                "classification_level": to_str(meta.get("classification_level")),
                "event_date": to_str(meta.get("event_date")),
                "time_of_day": to_str(meta.get("time_of_day")),
                "engagement_type": to_str(meta.get("engagement_type")),
                "shot_type": to_str(meta.get("shot_type")),
                "movement_action": to_str(meta.get("movement_action")),
                "environment_lighting": to_str(meta.get("environment_lighting")),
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
                "filename", "classification_level", "event_date", "time_of_day", "engagement_type", 
                "shot_type", "movement_action", "environment_lighting", "mood", 
                "emotions", "location", "location_coords", "custom_tags", "summary"
            ]
            with open(target_dir / "tags.csv", "w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(csv_rows)
        except Exception as e:
            print(f"Warning writing backup index files: {e}")

    # 5. Trigger Adobe Lightroom auto-import if requested
    lightroom_info = None
    if payload.import_to_lightroom:
        lightroom_info = trigger_lightroom_import(
            target_dir,
            copied_files,
            payload.lightroom_exe_path,
            payload.lightroom_watched_folder
        )

    embed_summary = ""
    if payload.embed_metadata:
        methods_str = ", ".join(sorted(embed_methods)) if embed_methods else "none"
        embed_summary = f", embedded metadata into {embedded_count} photo(s)" + (f" ({methods_str})" if embedded_count else "")

    msg = f"Successfully renamed & backed up {len(copied_files)} photo(s){embed_summary} and {xmp_count} XMP sidecar(s) to '{target_dir.name}'!"
    if lightroom_info:
        msg += f" {lightroom_info['message']}"

    return {
        "status": "success",
        "message": msg,
        "target_directory": str(target_dir),
        "copied_count": len(copied_files),
        "embedded_count": embedded_count,
        "embed_methods": sorted(list(embed_methods)),
        "xmp_count": xmp_count,
        "failed_count": len(failed_files),
        "failed_files": failed_files,
        "lightroom": lightroom_info
    }


def _find_available_port(preferred: int = 8000) -> int:
    """Return preferred port if free, otherwise find an available local port."""
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return preferred


if __name__ == "__main__":
    import uvicorn

    port = _find_available_port(8000)
    url = f"http://127.0.0.1:{port}"
    print("=" * 60)
    print("  PMD Photo Reviewer & Tagging Studio")
    print(f"  Running at: {url}")
    print("  Keep this window open while tagging photos.")
    print("  Close this window (or press Ctrl+C) to stop the app.")
    print("=" * 60)

    # Auto-open default browser unless disabled via env var (e.g. automated tests)
    if os.environ.get("NO_BROWSER") != "1":
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()

    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
