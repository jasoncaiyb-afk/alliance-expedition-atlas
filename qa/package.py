"""Validate and extract precisely the package that players install."""
import hashlib
import struct
import sys
from pathlib import Path
from zipfile import ZipFile

archive, destination = map(Path, sys.argv[1:])
with ZipFile(archive) as z:
    assert z.testzip() is None
    assert len(z.namelist()) == len(set(z.namelist()))
    for info in z.infolist():
        assert info.filename.startswith("ForeverDungeonQuests/") and ".." not in info.filename and "\\" not in info.filename
    z.extractall(destination)
root = destination / "ForeverDungeonQuests"
toc = (root / "ForeverDungeonQuests.toc").read_text("utf-8-sig")
assert "## Interface: 16001" in toc and "## Version: 1.1.1" in toc
for line in toc.splitlines():
    if line.endswith(".lua"):
        assert (root / line).is_file(), line
maps = sorted((root / "Maps" / "TGA").glob("*.tga"))
assert len(maps) == 63 and not list((root / "Maps").rglob("*.blp"))
assert (root / "Maps" / "LICENSE-DATA.md").is_file()
for path in maps:
    b = path.read_bytes()
    header = struct.unpack("<BBB5sHHHHBB", b[:18])
    n, color_map, kind, _, _, _, width, height, depth, _ = header
    assert not color_map and kind == 2 and depth == 24 and (width,height)==(1024,512), path
    assert len(b) >= 18+n+width*height*3, path
print(f"PASS: installation ZIP, TOC load order, {len(maps)} WoW textures. SHA256 {hashlib.sha256(archive.read_bytes()).hexdigest()}")
