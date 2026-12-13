# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.69.1"]
# ///
"""Regenerate the first-screen UI fonts with uv run scripts/subset_ui_fonts.py."""

from pathlib import Path
from tempfile import TemporaryDirectory

from fontTools.merge import Merger
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

WEB = Path(__file__).resolve().parents[1] / "apps/web"
DEST = WEB / "src/shared/theme/ui"
SANS = "每日挑战自由练习排行榜登录宝可梦猜猜看谁在草丛里？剩余次机会得分输入名字拼音或编号提示确认答案正在进入原野加载图鉴…、，·"


def build(style: str, text: str, weights: tuple[int, ...]) -> None:
    source = WEB / "node_modules/@fontsource-variable" / f"noto-{style}-sc"
    remaining = set(map(ord, text))
    slices = []
    for path in sorted((source / "files").glob("*.woff2")):
        font = TTFont(path, recalcTimestamp=False)
        wanted = remaining.intersection(font.getBestCmap())
        if not wanted:
            continue
        remaining -= wanted
        options = Options()
        options.layout_features = []
        options.drop_tables += ["BASE", "GDEF", "GSUB", "GPOS", "vhea", "vmtx"]
        subset = Subsetter(options=options)
        subset.populate(unicodes=wanted)
        subset.subset(font)
        slices.append(font)
    if remaining:
        raise ValueError(remaining)
    for weight in weights:
        with TemporaryDirectory() as tmp:
            files = []
            for i, font in enumerate(slices):
                fixed = instantiateVariableFont(font, {"wght": weight})
                fixed.flavor = None
                files.append(str(Path(tmp) / f"{i}.ttf"))
                fixed.save(files[-1])
            merged = Merger().merge(files)
            merged.recalcTimestamp = False
            merged.flavor = "woff2"
            output = DEST / f"ui-{style}-{weight}.woff2"
            merged.save(output)
            assert set(map(ord, text)) <= TTFont(output).getBestCmap().keys()
            print(output.name, output.stat().st_size)


if __name__ == "__main__":
    DEST.mkdir(exist_ok=True)
    build("sans", SANS, (450, 750, 900))
