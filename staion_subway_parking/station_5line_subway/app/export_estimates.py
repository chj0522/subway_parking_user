# 작업자 : 최현준
# 작업일 : 2026-12-29

"""Export calendar-based 5호선 estimates for static frontend deployment."""
import argparse
from datetime import datetime, timedelta
import json
from pathlib import Path

from .main import SEOUL, estimate_without_history


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, default=7)
    args = parser.parse_args()
    if args.days < 1:
        parser.error("--days must be positive")
    generated = datetime.now(SEOUL)
    start = generated.replace(hour=0, minute=0, second=0, microsecond=0)
    rows = []
    for day in range(args.days):
        for hour in range(6, 24):
            target = start + timedelta(days=day, hours=hour)
            prediction = estimate_without_history(target)
            if prediction is not None:
                rows.append({"station_line_id": "yeouido-5", "target_at": target.isoformat(), **prediction})
    output = Path(__file__).resolve().parents[3] / "view" / "line5-estimates.json"
    output.write_text(json.dumps({"generated_at": generated.isoformat(), "source": "trained_model_missing_inputs", "rows": rows}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(rows)} estimates exported to {output}")


if __name__ == "__main__":
    main()
