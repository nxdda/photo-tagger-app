# President Footage Video Tagger 🎬

A powerful local web application built with Python (FastAPI), OpenCV, and Vanilla JS for scanning, tagging, generating XMP sidecar metadata, creating keyframe snapshots, and leveraging Google Gemini AI for automatic video analysis.

---

## 🌟 Features

- 📁 **Local Folder Scanning**: Easily scan local directories for video files (`.mp4`, `.mov`, `.mkv`, `.avi`, etc.).
- 🎞️ **Automated Keyframe Extraction**: Generates video thumbnail snapshots evenly spaced across the video using OpenCV.
- 🏷️ **Comprehensive Video Tagging**: Tag classification levels, dates, locations (with interactive Leaflet map), engagement types, movement/actions, mood, emotions, and custom tags.
- 📄 **XMP & JSON Metadata Sidecars**: Automatically saves `.xmp` and `.json` sidecar files directly alongside your source video files for compatibility with video editing software (Adobe Premiere, DaVinci Resolve, Final Cut).
- 🤖 **AI-Powered Tagging**: Integrates with Google Gemini API to analyze keyframes and generate intelligent summaries, tags, and locations.
- 📁 **Batch File Backup**: Select and back up tagged video files along with their XMP sidecars to a new directory.

---

## 🚀 Quick Start Guide

### Prerequisites

- Python 3.9+ installed on your system.

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/video-tagger-app.git
cd video-tagger-app
```

### 2. Install Dependencies

```bash
pip install -r requirements.txt
```

### 3. Run the Application

```bash
python app.py
```

Or run with Uvicorn directly:

```bash
uvicorn app:app --reload --port 8000
```

### 4. Open in Browser

Open your browser and navigate to:
```text
http://127.0.0.1:8000/static/index.html
```

---

## 🔑 Optional: Gemini AI API Key

To enable automated AI video analysis:
1. Obtain an API key from [Google AI Studio](https://aistudio.google.com/).
2. Enter your API key in the application's AI settings panel, or set it as an environment variable:
   ```bash
   export GEMINI_API_KEY="your-api-key-here"
   ```

---

## 📂 Project Structure

```text
video_tagger_app/
├── app.py              # FastAPI server backend & OpenCV video processing logic
├── requirements.txt    # Python dependencies
├── .gitignore          # Excludes cache, thumbnails, and virtual environments
├── README.md           # Documentation
└── static/             # Frontend web assets
    ├── index.html      # UI layout
    ├── css/
    │   └── styles.css  # App styling
    └── js/
        └── app.js      # Frontend interactive logic
```

---

## 📜 License

MIT License
