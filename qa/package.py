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
assert "## Interface: 16001" in toc and "## Version: 1.1.0" in toc
for line in toc.splitlines():
    if line.endswith(".lua"):
        assert (root / line).is_file(), line
maps = list((root / "Maps").glob("*.tga")) + list((root / "Maps").glob("*.blp"))
assert len(maps) >= 1
assert (root / "Maps" / "LICENSE-DATA.md").is_file()
for path in maps:
    b = path.read_bytes()
    if path.suffix == ".blp":
        assert b[:4] == b"BLP2", path
        width, height = struct.unpack_from("<II", b, 12)
        offset, length = struct.unpack_from("<I", b, 20)[0], struct.unpack_from("<I", b, 84)[0]
        assert width and not width & (width-1) and height and not height & (height-1), path
        assert offset >= 148 and length > 0 and offset+length <= len(b), path
        continue
    header = struct.unpack("<BBB5sHHHHBB", b[:18])
    n, color_map, kind, _, _, _, width, height, depth, _ = header
    assert not color_map and kind in (2,10) and depth in (24,32), path
    assert width and not width & (width - 1) and height and not height & (height - 1), path
    if kind == 2:
        assert len(b) >= 18+n+width*height*(depth//8), path
print(f"PASS: installation ZIP, TOC load order, {len(maps)} WoW textures. SHA256 {hashlib.sha256(archive.read_bytes()).hexdigest()}")
