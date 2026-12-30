# 작업자 : 신현진
# 작업일 : 2026-12-30

"""여의도한강공원 1·3주차장 예측 조회 (읽기 전용).

예측은 GitHub Actions가 10분마다 parking_prediction 표에 저장합니다. 여기서는 모델을 실행하지 않고 표만 읽습니다.
"""
from datetime import date as Date, datetime, time, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query
from backend.support_db import data_rows

router = APIRouter(prefix="/api/parking", tags=["한강공원 주차장"])

# 서버가 어느 나라 시간대에 있어도 같은 결과가 나오도록 한국 시간을 고정합니다.
KST = timezone(timedelta(hours=9))
STEP = timedelta(minutes=10)
# 마지막 예측이 이보다 오래되면 갱신이 멈춘 것으로 표시합니다.
STALE = timedelta(minutes=30)
# official: 정식 주차면, maybe_full: "만차 가능성" 폭. 예측 모델(parking_model.py)의 LOTS와 같은 값입니다.
LOTS = {
    "parking-1": {"name": "여의도한강공원 제1주차장", "official": 462, "maybe_full": 15},
    "parking-3": {"name": "여의도한강공원 제3주차장", "official": 785, "maybe_full": 35},
}
FIELDS = "parking_id,target_at,generated_at,capacity,available,model_version"
# 재학습 모델의 버전은 "parking1-날짜"입니다. "parking-1-..."은 옛 모델이 저장한 예측이라 제외합니다.
OLD_MODEL = "not.like.parking-*"


def now_kst():
    """현재 한국 시각. 시험할 때 시각을 바꿀 수 있도록 함수로 둡니다."""
    return datetime.now(KST)


def to_kst(value):
    """표의 시각(UTC 문자열)을 한국 시각으로 바꿉니다."""
    return datetime.fromisoformat(value).astimezone(KST)


def slot_of(moment):
    """예측이 10분 간격이므로 시각을 10분 단위로 내립니다. (18:07 → 18:00)"""
    return moment.replace(minute=moment.minute // 10 * 10, second=0, microsecond=0)


def find_lot(parking_id):
    """주차장 정보를 찾고, 없는 주차장이면 404로 알립니다."""
    if parking_id not in LOTS:
        raise HTTPException(404, "없는 주차장입니다. parking-1 또는 parking-3을 입력해 주세요.")
    return LOTS[parking_id]


def prediction_rows(parking_id, start, end):
    """start 이상 end 미만의 예측을 읽고, 같은 시각이 여러 개면 가장 최근에 만든 것만 남깁니다."""
    rows = data_rows("parking_prediction", query=[
        ("select", FIELDS), ("parking_id", "eq." + parking_id), ("model_version", OLD_MODEL),
        ("target_at", "gte." + start.isoformat()), ("target_at", "lt." + end.isoformat()),
        # 오래된 예측부터 읽어 뒤에 나온 최신 예측이 앞의 값을 덮어쓰게 합니다.
        ("order", "target_at.asc,generated_at.asc"),
    ])
    return list({row["target_at"]: row for row in rows}.values())


def last_generated(parking_id):
    """이 주차장의 예측을 마지막으로 만든 시각. 저장된 예측이 없으면 None입니다."""
    rows = data_rows("parking_prediction", query=[
        ("select", "generated_at"), ("parking_id", "eq." + parking_id), ("model_version", OLD_MODEL),
        ("order", "generated_at.desc"), ("limit", 1),
    ])
    return to_kst(rows[0]["generated_at"]) if rows else None


def lot_info(parking_id):
    """주차장 이름과 갱신 상태. 지난 시각의 예측은 원래 오래된 것이므로 갱신 여부는 주차장 전체의 마지막 예측으로 판단합니다."""
    lot, last = find_lot(parking_id), last_generated(parking_id)
    return {"parking_id": parking_id, "name": lot["name"], "official_capacity": lot["official"],
            "last_generated_at": last.isoformat() if last else None,
            "stale": last is None or now_kst() - last > STALE}


def forecast_view(row):
    """표의 한 행에 상태와 정식 면 남은 대수를 더합니다. 기준은 예측 모델(forecast.py)과 같습니다."""
    lot = LOTS[row["parking_id"]]
    # capacity에는 이중주차·갓길이 포함되므로, 정식 면이 다 찼을 때 남는 자리 수가 만차 기준이 됩니다.
    full = row["capacity"] - lot["official"]
    available = row["available"]
    status = "만차" if available <= full else "만차 가능성" if available <= full + lot["maybe_full"] else "여유"
    return {"target_at": to_kst(row["target_at"]).isoformat(), "available": available,
            "official_available": max(available - full, 0), "status": status, "capacity": row["capacity"],
            "generated_at": to_kst(row["generated_at"]).isoformat(), "model_version": row["model_version"]}


@router.get("")
def summary():
    """두 주차장의 현재 시각 예측 요약. 한 곳에 예측이 없어도 다른 곳은 보이도록 오류 대신 null을 돌려줍니다."""
    slot = slot_of(now_kst())
    result = []
    for parking_id in LOTS:
        rows = prediction_rows(parking_id, slot, slot + STEP)
        result.append({**lot_info(parking_id), "prediction": forecast_view(rows[0]) if rows else None,
                       "message": None if rows else "예측 준비 중"})
    return result


@router.get("/{parking_id}")
def day(parking_id: str, date: Date | None = Query(None, description="한국 날짜 (예: 2026-12-30). 비우면 오늘")):
    """고른 날짜의 10분 단위 예측."""
    find_lot(parking_id)
    selected = date or now_kst().date()
    try:
        start = datetime.combine(selected, time(), KST)
        rows = prediction_rows(parking_id, start, start + timedelta(days=1))
    except OverflowError:
        # 9999-12-31처럼 다음 날을 계산할 수 없는 날짜입니다.
        raise HTTPException(422, "날짜가 올바르지 않습니다.") from None
    if not rows:
        raise HTTPException(404, "해당 날짜의 예측이 없습니다.")
    return {**lot_info(parking_id), "date": selected.isoformat(), "predictions": [forecast_view(row) for row in rows]}


@router.get("/{parking_id}/arrival")
def arrival(parking_id: str, at: datetime = Query(description="도착 시각, 한국 시간 (예: 2026-12-30T18:00)")):
    """도착 시각의 예상 빈자리와 상태."""
    find_lot(parking_id)
    try:
        # 시간대를 적지 않으면 한국 시각으로 보고, 적었으면 한국 시각으로 바꿉니다.
        moment = at.replace(tzinfo=KST) if at.tzinfo is None else at.astimezone(KST)
        slot = slot_of(moment)
        rows = prediction_rows(parking_id, slot, slot + STEP)
    except OverflowError:
        raise HTTPException(422, "도착 시각이 올바르지 않습니다.") from None
    if not rows:
        raise HTTPException(404, "해당 시각의 예측이 없습니다.")
    return {**lot_info(parking_id), "arrival_at": moment.isoformat(), "prediction": forecast_view(rows[0])}
