"""把字型縮到只剩遊戲用到的字。改了介面文字後要重跑。

    pip install fonttools brotli
    python3 tools/subset-font.py ChironGoRoundTC[wght].ttf

原始字型：https://github.com/google/fonts/tree/main/ofl/chirongoroundtc
"""
import pathlib, subprocess, sys, tempfile
root = pathlib.Path(__file__).resolve().parent.parent
text = "".join(p.read_text() for p in [root / "index.html", root / "tools/og.html", *(root / "js").glob("*.js")])
chars = "".join(sorted(set(text) | set(map(chr, range(32, 127)))))
with tempfile.TemporaryDirectory() as d:
    small, words = f"{d}/small.ttf", pathlib.Path(d, "t.txt")
    words.write_text(chars)
    # 先抽字再限制字重，順序反過來會慢非常多
    subprocess.run(["pyftsubset", sys.argv[1], f"--text-file={words}", f"--output-file={small}"], check=True)
    subprocess.run(["fonttools", "varLib.instancer", small, "wght=400:900", "-o", f"{d}/f.ttf"], check=True)
    subprocess.run(["fonttools", "ttLib.woff2", "compress", "-o", f"{root}/assets/fonts/goround.woff2", f"{d}/f.ttf"], check=True)
