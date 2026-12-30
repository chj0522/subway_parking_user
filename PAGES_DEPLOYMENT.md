<!--
작업일 - 2026년 12월 30일 수요일
작업자 - 양태건
설명 - 별도 Python 서버 없이 2호선 모델 결과를 GitHub Pages에 배포하는 방법입니다.
-->

# 2호선 GitHub Pages 정적 배포

GitHub Pages는 Python·joblib 서버를 실행하지 않습니다. 이 구성은 확정된 모델로 사전 계산한 JSON을 화면과 함께 배포합니다. 브라우저에서 2호선 예측을 조회할 때 로컬 PC나 Python API가 필요하지 않습니다.

## 구성

- `station_2line_subway/export_static.py`: 평일·주말공휴일 모델의 변환·보정을 그대로 실행합니다.
- `view/data/gangnam-2/manifest.json`: 모델 SHA-256, 생성 시각, 날짜별 모델 유형을 기록합니다.
- `view/data/gangnam-2/weekday/*.json`, `weekend/*.json`: 2025~2027년 1,095일의 19개 시간대 결과입니다.
- `view/connection.js`: 기본값 `gangnamSource: "static"`. API 주소는 비어 있습니다.
- `view/gangnam-api.js`: 정적 날짜 목록을 보고 적합한 파일을 읽습니다. 파일이 없으면 오류를 표시하며 로컬 서버로 우회하지 않습니다.

예측 파일에는 실제 승하차 target, 계정 정보, 비밀 키가 없습니다. 정적 모델 결과 자체는 공개 파일이며, 실측·게시 예측·사용자 기능은 기존 Supabase 로그인과 RLS 정책으로 조회합니다.

## GitHub 설정

1. 저장소 **Settings → Pages → Build and deployment**로 이동합니다.
2. Source는 **Deploy from a branch**, Branch는 배포할 브랜치, 폴더는 **`/ (root)`**로 설정합니다.
3. 이후 직접 만들 배포 브랜치를 선택하거나, 변경 내용을 병합한 뒤 `main`을 선택합니다. 이 문서는 특정 작업 브랜치를 배포 대상으로 고정하지 않습니다.
4. 선택된 배포 브랜치에 변경이 반영되어야 사이트가 갱신됩니다.

설정 후 주소:

`https://chj0522.github.io/subway_parking_user/view/station.html?target=0`

기존 사용자용 화면과 Supabase 접근 권한을 유지합니다. 정적 배포 경로는 상대 경로이므로 저장소 이름이 URL에 포함되어도 JSON을 올바르게 찾습니다.

## 모델이 바뀌었을 때 재생성

```bash
git lfs pull
cd staion_subway_parking
python -m pip install -r requirements_integrated.txt
python -m station_2line_subway.export_static
```

생성된 `view/data/gangnam-2/` 파일을 함께 커밋합니다. 이 과정에서만 모델 실행 환경이 필요하고 사이트 조회에는 필요하지 않습니다. 실제값에 따른 온라인 재학습을 수행하지 않습니다. 2028년 이후는 모델의 달력·추세 적용 범위를 검토하고 다시 내보내야 합니다.

## 배포 전 검사

저장소 루트에서:

```bash
python scripts/build_pages.py --check
```

별도 정적 호스팅용 묶음이 필요하면 기존 파일이 없는 출력 폴더를 지정합니다.

```bash
python scripts/build_pages.py --output _site
```

`_site`에는 화면과 정적 예측 결과만 들어갑니다. 모델·백엔드·`.env`는 포함되지 않습니다. GitHub Pages의 브랜치 루트 배포는 원본 `index.html`, `view/`, `.nojekyll`을 그대로 사용하므로 이 별도 묶음이 필수는 아닙니다.

5호선의 기존 정적 추정 결과와 Supabase 조회는 유지했습니다. 실시간 열차 도착 등 별도 서버가 필요한 기능은 배포된 HTTPS API 주소를 명시적으로 설정해야 합니다.
