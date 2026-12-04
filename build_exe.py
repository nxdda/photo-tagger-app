"""
Build standalone Windows executable for PMD Photo Reviewer & Tagging Studio.
Includes an in-memory workaround for CPython 3.10.0's dis._unpack_opargs bug
(bpo-45947) so PyInstaller succeeds cleanly on Python 3.10.0.
"""
import dis
import shutil
import sys
from pathlib import Path


def _patch_cpython_3100_dis():
    """Apply the official Python 3.10.1 fix to dis._unpack_opargs in memory."""
    if sys.version_info[:3] != (3, 10, 0):
        return

    HAVE_ARGUMENT = dis.HAVE_ARGUMENT
    EXTENDED_ARG = dis.EXTENDED_ARG

    def _fixed_unpack_opargs(code):
        extended_arg = 0
        for i in range(0, len(code), 2):
            op = code[i]
            if op >= HAVE_ARGUMENT:
                arg = code[i + 1] | extended_arg
                extended_arg = (arg << 8) if op == EXTENDED_ARG else 0
            else:
                arg = None
                extended_arg = 0  # Official 3.10.1 fix (missing in 3.10.0)
            yield (i, op, arg)

    dis._unpack_opargs = _fixed_unpack_opargs


def main():
    _patch_cpython_3100_dis()

    import PyInstaller.__main__

    args = [
        "--noconfirm",
        "--clean",
        "--onedir",
        "--name", "PMD_Photo_Tagger",
        "--add-data", "static;static",
        "--exclude-module", "rich",
        "--exclude-module", "typer",
        "--exclude-module", "fastapi_cli",
        "--hidden-import", "uvicorn.logging",
        "--hidden-import", "uvicorn.loops",
        "--hidden-import", "uvicorn.loops.auto",
        "--hidden-import", "uvicorn.protocols",
        "--hidden-import", "uvicorn.protocols.http",
        "--hidden-import", "uvicorn.protocols.http.auto",
        "--hidden-import", "uvicorn.protocols.websockets",
        "--hidden-import", "uvicorn.protocols.websockets.auto",
        "--hidden-import", "uvicorn.lifespan",
        "--hidden-import", "uvicorn.lifespan.on",
        "--hidden-import", "piexif",
        "app.py",
    ]

    print("Running PyInstaller...")
    PyInstaller.__main__.run(args)

    dist_folder = Path("dist") / "PMD_Photo_Tagger"
    if not (dist_folder / "PMD_Photo_Tagger.exe").exists():
        raise RuntimeError("Build finished but PMD_Photo_Tagger.exe was not found!")

    # Bundle ExifTool (exiftool.exe + exiftool_files) if present in bin/
    local_bin = Path("bin")
    exiftool_bundled = False
    if (local_bin / "exiftool.exe").exists():
        dist_bin = dist_folder / "bin"
        if dist_bin.exists():
            shutil.rmtree(dist_bin)
        shutil.copytree(local_bin, dist_bin)
        exiftool_bundled = True
        print("Bundled ExifTool into:", dist_bin)

    # Create a quick README inside the distributed folder for colleagues
    exif_note = (
        "ExifTool is already included (bin\\exiftool.exe) for full EXIF/IPTC/XMP embedding\n"
        "across JPEG, TIFF, PNG, WebP, HEIC, DNG, and RAW files during Backup.\n"
        if exiftool_bundled
        else "Optional: Place exiftool.exe next to PMD_Photo_Tagger.exe for RAW/PNG/HEIC embedding.\n"
    )
    (dist_folder / "HOW_TO_RUN.txt").write_text(
        "PMD Photo Reviewer & Tagging Studio\n"
        "===================================\n\n"
        "1. Double-click PMD_Photo_Tagger.exe\n"
        "   (If Windows Defender SmartScreen appears on first run, click 'More info' -> 'Run anyway'.)\n"
        "2. Your web browser will open automatically to the app.\n"
        "3. Keep the black console window open while using the app; close it when finished.\n\n"
        + exif_note,
        encoding="utf-8",
    )

    zip_base = Path("dist") / "PMD_Photo_Tagger_Windows"
    zip_path = zip_base.with_suffix(".zip")
    if zip_path.exists():
        zip_path.unlink()

    print("Creating shareable ZIP archive...")
    shutil.make_archive(str(zip_base), "zip", root_dir="dist", base_dir="PMD_Photo_Tagger")

    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"\nBuild complete!")
    print(f"  Executable: {dist_folder / 'PMD_Photo_Tagger.exe'}")
    print(f"  Share ZIP:  {zip_path} ({size_mb:.1f} MB)")


if __name__ == "__main__":
    main()
