"""3주차장 최종 모델을 학습해 models/parking_lot3.joblib 로 저장한다

  python train.py                자료 폴더 기본값: ../Data
  python train.py --data 경로     자료 폴더 지정

평일 모델은 어제까지의 실측으로 배우므로 하루에 한 번, 0시가 지난 뒤 다시 학습한다
"""
import argparse, json, os, sys, warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from forecast import DATA, HERE, load_holidays, load_weather, read_observed
from parking_model import CFG, DAY, KIND_DAYS, LOT, day_10min, day_shape, day_type, daily_features, hourly_features, line_fit, minute_of, predict_level, shape_x

CAL = pd.date_range("2023-01-01", "2026-12-15")                  # 일별 이용 현황(구분·비고 정리본)의 기간
EVENTS = pd.to_datetime(["2023-06-17", "2023-10-07", "2024-10-05", "2025-09-27", "2026-09-05"])   # 주차장 통제일
WEA = ["기온_낮평균", "기온_최고", "강수량", "비온날", "풍속_낮평균", "습도_낮평균", "운량_낮평균", "일조합", "신적설"]
SEA = ["벚꽃기간", "봄꽃기간", "아까시기간", "단풍기간", "벚꽃가까움"]
FESTIVALS = {
    "봄꽃축제": [("2023-04-04", "2023-04-09"), ("2024-03-29", "2024-04-02"), ("2025-04-08", "2025-04-12"), ("2026-04-03", "2026-04-07")],
    "한강페스티벌여름": [("2023-08-04", "2023-08-20"), ("2024-07-26", "2024-08-11"), ("2025-07-26", "2025-08-24"), ("2026-07-25", "2026-08-23")],
    "책읽는한강공원": [("2023-04-08", "2023-05-27"), ("2023-09-09", "2023-10-28"), ("2024-04-13", "2024-05-25"), ("2024-09-07", "2024-10-26"),
                ("2025-04-12", "2025-05-24"), ("2025-09-06", "2025-10-25"), ("2026-04-11", "2026-05-23"), ("2026-09-12", "2026-10-31")],
    "종이비행기축제": [("2024-09-28", "2024-09-28"), ("2026-10-10", "2026-10-10")],
    "눈썰매장": [("2023-12-22", "2024-02-12"), ("2024-12-20", "2025-02-16"), ("2025-12-31", "2026-02-18")],
}
HOLIDAY_COLS = ["연휴길이", "연휴_몇째날", "연휴_마지막날", "다음날_쉬는날", "전날_쉬는날"]
WEATHER_COLS = ["쾌적기온", "기온_평년차", "전날_강수량", "비강도", "비_오후까지"]
BASE = ["sin1", "cos1", "sin2", "cos2", *[f"요일_{d}" for d in "월화수목금토일"], "공휴일", "행사일", "최근8주_같은요일", *WEA, *SEA]
WEEKEND_COLS = BASE + ["축제있음"] + WEATHER_COLS + HOLIDAY_COLS + ["PM10", "PM2.5"]
WEEKEND_DROP = ["아까시기간", "단풍기간", "전날_강수량"]             # 관계가 약해서 뺀 열
DAILY_MODELS = {
    "Ridge": (lambda s: make_pipeline(StandardScaler(), Ridge(alpha=1.0)), [0]),
    "RandomForest": (lambda s: RandomForestRegressor(300, min_samples_leaf=2, random_state=s, n_jobs=-1), [0, 1, 2]),
    "ExtraTrees": (lambda s: ExtraTreesRegressor(300, min_samples_leaf=2, random_state=s, n_jobs=-1), [0, 1, 2]),
    "GradientBoosting": (lambda s: GradientBoostingRegressor(n_estimators=300, max_depth=3, learning_rate=0.05, subsample=0.9, random_state=s), [0, 1, 2]),
}
wrong = lambda d: d["비고"].fillna("").str.contains("집계오류|침수")


def season_table(ssn):
    """계절관측 → 날짜별 벚꽃·봄꽃·아까시·단풍 기간"""
    def at(code, phase, year):
        r = ssn.loc[(ssn["계절관측코드"] == code) & (ssn["계절현상코드"] == phase) & (ssn["관측년도"] == year), "관측일"]
        return r.iloc[0] if len(r) else None
    S, bloom = pd.DataFrame(0, index=CAL, columns=SEA[:4]), {}
    for yr in range(2023, 2027):
        b, f = at("503", "501", yr) or at("205", "202", yr), at("503", "504", yr) or at("205", "203", yr)   # 윤중로 벚꽃 개화·만개 (없으면 서울)
        bloom[yr] = b
        S.loc[b:f + 7 * DAY, "벚꽃기간"] = 1
        S.loc[at("203", "202", yr):f + 7 * DAY, "봄꽃기간"] = 1
        S.loc[at("206", "202", yr):at("206", "203", yr) + 7 * DAY, "아까시기간"] = 1
        S.loc[at("302", "301", yr):at("302", "302", yr) + 7 * DAY, "단풍기간"] = 1
    k = (CAL - pd.DatetimeIndex(pd.Series(CAL.year, index=CAL).map(bloom))).days
    S["벚꽃가까움"] = np.exp(-(k - 5) ** 2 / (2 * 7 ** 2))
    return S


def usual_level(r):
    """최근 8주 평일 r → 요일별 하루 평균 주차대수 (같은 요일 중앙값에서 크게 벗어난 날은 제외)"""
    bad = wrong(r)
    for c in ("주차대수", "이용시간"):
        med = r.groupby(r.index.dayofweek)[c].transform("median")
        dev = (r[c] - med).abs()
        mad = dev.groupby(r.index.dayofweek).transform("median") * 1.4826
        bad |= dev > 2.5 * mad.clip(lower=0.05 * med)
    r = r[~bad]
    return r["이용시간"].groupby(r.index.dayofweek).mean() / 1440


def train_weekday(past, day, api, holidays):
    """past: 어제까지의 평일 주차대수(10분)"""
    wd = day[day["구분"] == "평일"]
    usual_dow = usual_level(wd[wd.index > day.index.max() - pd.Timedelta(weeks=8)])
    shape, usual = day_shape(past, usual_dow)
    lev = (wd["이용시간"] / 1440)[~wrong(wd)].asfreq("D")
    ratio = (lev / pd.concat([lev.shift(7 * k) for k in range(1, 9)], axis=1).median(axis=1)).dropna()
    m = {"shape": shape, "usual": usual, "line": line_fit(shape_x(shape, past.index), past.to_numpy(dtype=float)),
         "eve_ratio": {(a, b): float(ratio[(ratio.index.month == a) & (ratio.index.day == b)].mean()) for a, b in [(12, 24), (12, 31)]}}
    # 바닥값을 뺀 활동 (3시간 이상 뒤 도착, 72시간의 12시간 이내)
    active = past - past.groupby(past.index.normalize()).transform("min")
    s2, _ = day_shape(active, usual_dow)
    end = active[active.index.normalize() == active.index.max().normalize()]
    m["active"] = (s2, usual_dow * (end.sum() / s2[minute_of(end.index)].sum() / usual_dow[end.index[0].dayofweek]))
    # 최신 일별 자료의 요일 수준 (72시간의 13시간 뒤부터)
    new = api[(api.index > day.index.max()) & (api.index.dayofweek < 5) & ~api.index.isin(holidays)]
    daily = pd.concat([wd[["주차대수", "이용시간", "비고"]], new]).sort_index()
    last = past.index.max().normalize()
    real = pd.Series({d: v.sum() / shape[minute_of(v.index)].sum() for d, v in past.groupby(past.index.normalize())})
    k = (real / (daily.loc[:last, "이용시간"] / 1440).reindex(real.index)).median()
    m["daily"] = (shape, usual_level(daily[(daily.index <= last) & (daily.index > last - pd.Timedelta(weeks=8))]) * k)
    return m


def train_weekend(z, day, F, hist, cap, today, holidays):
    """z: 전체 주차대수(10분), F: 일별 변수"""
    free_open = day["비고"].eq("명절 무료개방").reindex(CAL, fill_value=False)
    rest = (CAL.dayofweek >= 5) | (hist["holiday"] == 1)
    need = WEEKEND_COLS
    T = F.loc[CAL[rest], need].assign(주차대수=hist["cars"]).dropna()             # 빈 값이 있는 날은 뺀다
    cols = [c for c in WEEKEND_COLS if c not in WEEKEND_DROP + ["행사일"] and T[c].nunique() > 1] + ["행사일"]
    level = (day["이용시간"] / 1440).reindex(T.index).dropna()
    # 명절 무료개방 중 앞뒤 4주 평소 주말의 0.5배 미만이거나 2배 넘는 날은 뺀다
    opened = free_open.reindex(level.index)
    normal = level[~opened & ~level.index.isin(EVENTS)]
    def vs_usual(d):
        near = normal[abs((normal.index - d).days) <= 28]
        if d.dayofweek >= 5: near = near[near.index.dayofweek == d.dayofweek]
        return level[d] / near.median()
    level = level.drop([d for d in level.index[opened] if not 0.5 <= vs_usual(d) <= 2])
    fitted = {n: [mk(s).fit(F.loc[level.index, cols], level) for s in seeds] for n, (mk, seeds) in DAILY_MODELS.items()}
    ok = F.index[F[cols].notna().all(axis=1) & (F.index > CAL.max())]
    hat = predict_level(fitted, F.loc[ok, cols])                 # 실측 주말의 총량 예측 (모양을 나눌 기준)
    for n in ("RandomForest", "ExtraTrees"):
        for x in fitted[n]: x.n_jobs = 1                         # 서버에서 예측할 때 CPU 를 모두 쓰지 않게

    def shape10(x):
        v = z.reindex(day_10min(x)).interpolate(limit_direction="both").rolling(3, center=True, min_periods=1).mean()
        return (v - v.min()).to_numpy() / hat[x]
    w = {"cols": cols, "level_model": fitted, "trained_days": len(level),
         "kind_shape": {(n, k): np.median([shape10(x) for x in days if day_type(x) == k], axis=0) for n, days in KIND_DAYS.items() for k in ("토", "일")}}
    # 72시간: 실측 주말의 시간별 모양
    zh = z[z.index.minute == 0]
    real = [d for d in zh.index.normalize().unique() if (d.dayofweek >= 5 or d in holidays) and (zh.index.normalize() == d).sum() >= 20 and d < today and d in hat.index]
    def shape24(d):
        v = zh[zh.index.normalize() == d]
        v = v.set_axis(v.index.hour).reindex(range(24)).interpolate(limit_direction="both")
        return (v - v.min()) / hat[d]
    pick = lambda k: pd.concat([shape24(d) for d in real if day_type(d) == k and (d.month, d.day) != (12, 25)], axis=1).median(axis=1).to_numpy()
    w["real_days"], w["hour_shape"] = real, {k: pick(k) for k in ("토", "일")}
    # 과거 주말을 모양 × 총량으로 되살려 시간대 모델 학습
    w["hour_model"] = {}
    for kind in ("토", "일", "공휴일"):
        past = [d for d in level.index if kind == "공휴일" or day_type(d) == kind]
        y = np.concatenate([np.clip(w["hour_shape"]["일" if day_type(d) == "일" else "토"] * level[d], 0, cap) for d in past])
        G = hourly_features(F, past, cols)
        use = [c for c in G.columns if G[c].nunique() > 1]
        w["hour_model"][kind] = (HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, max_leaf_nodes=15, random_state=0).fit(G[use], y), use)
    n = sum(day_type(d) == "토" for d in real)
    w["saturday_trust"] = n / (n + 1)                            # 배운 토요일이 적으면 활동을 덜 믿기
    return w


def train(data, wx, today=None):
    data, name = Path(data), CFG["name"]
    read = lambda f, **k: pd.read_csv(data / f, encoding="utf-8-sig", **k)
    day = pd.concat([read("여의도_1_3주차장_주말_공휴일_20230101_20261215.csv"), read("여의도_1_3주차장_평일_20230101_20261215.csv")])
    day["날짜"] = pd.to_datetime(day["날짜"])
    day = day[day["주차장명"] == name].set_index("날짜").sort_index()
    api = read("여의도_1_3주차장_일별_API.csv", parse_dates=["날짜"])
    api = api[api["주차장명"] == name].set_index("날짜")[["주차대수", "이용시간"]]
    weather = read("기상청_서울108_일별날씨_2023_2026.csv", parse_dates=["날짜"]).set_index("날짜")
    ssn = read("기상청_서울108_계절관측_2023_2026.csv", parse_dates=["관측일"], dtype={"계절관측코드": str, "계절현상코드": str})
    pm = read("서울대기_영등포구_일별미세먼지_2023_2026.csv", parse_dates=["날짜"]).set_index("날짜")
    free = read_observed(data)
    today = pd.Timestamp(today or free.index.max()).normalize()
    cap = int(free.max())                                        # 지금까지 관측된 최대 주차가능대수
    z = cap - free
    holidays = set(day.index[day["구분"] == "공휴일"]) | load_holidays()
    hist = {"cars": day["주차대수"].where(~wrong(day)).reindex(CAL), "holiday": (day["구분"] == "공휴일").reindex(CAL, fill_value=False).astype(int),
            "season": season_table(ssn), "weather": weather[[c for c in WEA if c != "비온날"]], "pm": pm[["PM10", "PM2.5"]], "events": EVENTS, "festivals": FESTIVALS}
    F = daily_features(hist, wx, holidays)
    past = z[(z.index < today) & (z.index.dayofweek < 5) & ~z.index.normalize().isin(holidays)]
    return {"lot": LOT, "name": name, "cap": cap, "full_line": cap - CFG["official"], "holidays": sorted(holidays), "history": hist,
            "weekday": train_weekday(past, day, api, holidays), "weekend": train_weekend(z, day, F, hist, cap, today, holidays),
            "info": {"학습일": str(pd.Timestamp.now().floor("s")), "평일_마지막날": str(past.index.max().date()), "평일_일수": int(past.index.normalize().nunique()),
                     "python": sys.version.split()[0], "scikit-learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__}}


if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    sys.stdout.reconfigure(encoding="utf-8")
    a = argparse.ArgumentParser()
    a.add_argument("--data", default=str(DATA)); a.add_argument("--offline", action="store_true")
    a = a.parse_args()
    wx = load_weather(a.offline)
    (HERE / "models").mkdir(exist_ok=True)
    m = train(a.data, wx)
    out = HERE / f"models/parking_lot{LOT}.joblib"
    joblib.dump(m, out.with_suffix(".tmp"), compress=3)
    os.replace(out.with_suffix(".tmp"), out)                 # 서비스가 읽는 도중 반쯤 쓴 파일을 보지 않게
    print(f"{m['name']} 저장: {out.name} {out.stat().st_size / 1e6:.1f}MB /", json.dumps(m["info"], ensure_ascii=False))
