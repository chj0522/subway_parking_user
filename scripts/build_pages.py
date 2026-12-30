"""Build the DB-reading user frontend without executing prediction models."""
import argparse
from pathlib import Path
import shutil

ROOT=Path(__file__).resolve().parents[1]

def validate_static(root=ROOT):
    view=Path(root)/"view"
    for name in ("connection.js","transit.js","map-api.js","station.html","parking.html"):
        if not (view/name).is_file():raise ValueError("Missing frontend asset: "+name)
    for name in ("transit.js","gangnam-api.js"):
        text=(view/name).read_text(encoding="utf-8-sig")
        if 'line5-estimates.json' in text or '/predict-plus' in text:
            raise ValueError("User frontend must use published database predictions")
    return {"pages":len(list(view.glob("*.html")))}

def build(output):
    result=validate_static()
    output=output.resolve()
    if output in (ROOT,ROOT/"view") or ROOT not in output.parents:
        raise ValueError("Build destination must be a separate directory within this repository")
    output.mkdir(parents=True,exist_ok=True)
    shutil.copytree(ROOT/"view",output/"view",dirs_exist_ok=True)
    shutil.copy2(ROOT/"index.html",output/"index.html")
    (output/".nojekyll").touch()
    return result

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true")
    parser.add_argument("--output",type=Path,default=ROOT/"_site")
    args=parser.parse_args()
    print(validate_static() if args.check else build(args.output))
