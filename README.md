# President Photo Reviewer & Tagging Studio 📸

A powerful local web application built with Python (FastAPI), Pillow, OpenCV, and Vanilla JS for scanning photo directories, parsing camera EXIF metadata, interactive photo review (zoom, pan, rotate, 1:1 view), tagging official presidential photography, generating Adobe Lightroom & Capture One compliant XMP sidecars, AI-powered image analysis via Google Gemini, and batch external backup.

---

## 🌟 Features

- 📁 **Local Photo Directory Scanning**: Scan local folders for image formats (`.jpg`, `.jpeg`, `.png`, `.webp`, `.tiff`, `.tif`, `.bmp`, `.heic`, `.dng`, `.raw`, `.arw`, `.cr2`, `.cr3`, `.nef`).
- 📷 **Automated EXIF Metadata Extraction**: Automatically parses embedded EXIF tags (Camera Make & Model, Lens, ISO, Aperture, Shutter Speed, Focal Length, Image Resolution, File Size, Date Taken, and EXIF GPS Coordinates).
- 🔍 **Interactive Image Viewer**: Smooth mouse wheel zoom, drag-to-pan canvas, 90° rotation, 1:1 actual size toggle, fit-to-screen reset, and fullscreen lightbox overlay.
- 🏷️ **Comprehensive Photo Taxonomy**: Tag security classification levels, event dates, time of day, engagement types, shot types & composition, movement/action poses, environment & lighting, mood/tone, displayed emotions, and custom tags.
- 📋 **Folder Session Metadata**: Set Photographer Name, Event Name, Event Date, and Location & Venue once per folder to apply across all photos seamlessly.
- ✏️ **Batch Sequential Photo Renaming**: Rename photos and matching `.xmp` sidecar files sequentially in `[Date]_[Photographer]_[EventInitials]_[SeqNum].ext` format.
- 🗺️ **Interactive Leaflet Map & EXIF GPS Auto-Pinning**: Click on map or choose Sri Lankan presidential venue presets (Presidential Secretariat, Parliament, Temple Trees, BIA, Temple of the Tooth). Automatically pins map coordinates if EXIF GPS metadata is embedded in the photo!
- 📄 **Adobe Lightroom & Capture One XMP Sidecars**: Automatically saves `.xmp`, `.json`, and `.csv` sidecars directly alongside source photo files for compatibility with Adobe Lightroom, Photoshop, Bridge, Capture One, Darktable, and Digikam.
- ⚡ **Lightroom Auto-Import Integration**: Support for Lightroom Classic Watched Folder auto-import to automatically transfer backed-up and renamed photos directly into Adobe Lightroom Classic.
- 🤖 **Gemini AI Vision Tagging**: Integrates with Google Gemini 2.5 Flash vision model to analyze photos and generate intelligent summaries, engagement types, shot types, lighting, mood, emotions, and locations.
- 📦 **External Backup Studio**: Select and back up tagged photos along with their XMP sidecars, `metadata.json`, and `tags.csv` to an external hard drive or archive folder.

---

## 🚀 Quick Start Guide

### Prerequisites

- Python 3.9+ installed on your system.

### 1. Install Dependencies

```bash
pip install -r requirements.txt
```

### 2. Run the Application

```bash
python app.py
```

Or run with Uvicorn directly:

```bash
uvicorn app:app --reload --port 8000
```

### 3. Open in Browser

Open your browser and navigate to:
```text
http://127.0.0.1:8000
```

---

## 🔑 Keyboard Shortcuts

- **`←` / `→`**: Navigate to Previous / Next photo (auto-saves current photo tags)
- **`S`**: Save tags & export XMP sidecar
- **`A`**: Trigger Gemini AI tag suggestions
- **`R`**: Rotate image 90° clockwise
- **`F`**: Open Fullscreen Lightbox
- **`Scroll Wheel`**: Zoom In / Zoom Out on photo canvas
- **`Double Click`**: Toggle between 1:1 view and fit-to-screen

---

## 📜 License

MIT License
