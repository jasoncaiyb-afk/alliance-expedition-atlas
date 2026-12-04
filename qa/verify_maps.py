"""Verify every map in the player ZIP against the independently decoded 1.1.0 artwork."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import struct
from zipfile import ZipFile


def decoded_pixels(data, path):
    header = struct.unpack_from("<BBB5sHHHHBB", data)
    if header != (0, 0, 2, bytes(5), 0, 0, 1024, 512, 24, 0):
        raise ValueError(f"{path}: expected uncompressed 24-bit, 1024x512 bottom-left TGA")
    pixels = memoryview(data)[18:]
    width, height = header[6:8]
    stride = width * 3
    if len(pixels) != stride * height:
        raise ValueError(f"{path}: truncated image or unexpected trailing data")
    # Decode bottom-up BGR into top-down RGB before comparing the reference pixels.
    digest = sha256()
    row = bytearray(stride)
    for y in reversed(range(height)):
        bgr = pixels[y * stride:(y + 1) * stride]
        row[0::3], row[1::3], row[2::3] = bgr[2::3], bgr[1::3], bgr[0::3]
        digest.update(row)
    return digest.hexdigest()


def verify(archive):
    expected = json.loads(Path(__file__).with_name("maps_rgb_sha256.json").read_text("utf-8"))
    folder = "ForeverDungeonQuests/Maps/TGA/"
    with ZipFile(archive) as package:
        assets = {name for name in package.namelist() if name.lower().endswith((".tga", ".blp"))}
        expected_paths = {folder + name for name in expected}
        if assets != expected_paths:
            raise ValueError(f"Map inventory mismatch: {sorted(assets ^ expected_paths)}")
        references = set()
        for name in package.namelist():
            if not name.endswith(".lua"):
                continue
            for path in re.findall(r'"(Interface[^"\r\n]+)"', package.read(name).decode("utf-8-sig")):
                normalized = path.replace(r"\\", "/")
                if normalized.startswith("Interface/AddOns/ForeverDungeonQuests/Maps/"):
                    references.add(normalized.removeprefix("Interface/AddOns/"))
        if references != assets:
            raise ValueError(f"Missing or unused map path: {sorted(references ^ assets)}")
        for name, digest in expected.items():
            if decoded_pixels(package.read(folder + name), name) != digest:
                raise ValueError(f"Decoded pixels differ from original artwork: {name}")
    print(f"PASS: {len(expected)} explicit map paths, TGA headers, full images, orientation and original RGB pixels")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Player installation ZIP")
    verify(parser.parse_args().archive)
