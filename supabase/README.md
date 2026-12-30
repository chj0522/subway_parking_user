# Supabase deployment

The three map feeds run as public read-only Edge Functions. The frontend calls the project configured in view/connection.js. No Seoul API secret is included in browser files.

Deploy from the repository root after signing into Supabase CLI.

~~~powershell
npx supabase login
npx supabase secrets set --project-ref hbvzouvjissprfzsiqtw --env-file backend/.env
npx supabase functions deploy road-traffic --project-ref hbvzouvjissprfzsiqtw
npx supabase functions deploy parked-cars --project-ref hbvzouvjissprfzsiqtw
npx supabase functions deploy subway-arrivals --project-ref hbvzouvjissprfzsiqtw
~~~

Before uploading secrets, ensure backend/.env contains only secrets intended for this Supabase project. SEOUL_SUBWAY_API_KEY is required for subway arrivals. You can also set this secret in the Supabase dashboard under Edge Functions / Secrets.

GitHub Pages can serve the frontend after deployment. Road speeds refresh every 180 seconds, parking every 60 seconds, subway every 20 seconds. Functions cache successful responses in memory for the same durations. Separate function instances may each fetch upstream independently. These public endpoints consume upstream quotas, so monitor function traffic and Seoul API usage.

TOPIS and parking responses depend on the upstream website formats. Seoul API key permissions and connectivity from the deployed Supabase region must be verified after deployment.

The local FastAPI server remains available for forecasts and development, but the map feeds now use Supabase Edge Functions.

## 여의도역 기상 예보

`yeouido-weather`는 Open-Meteo의 여의도역 인근(37.5216, 126.9245) 시간별 기온과 체감온도 예보를 조회한다. 한국 시간 기준 과거 2일 및 향후 8일의 값을 반환하고 성공한 응답을 10분간 캐시한다. 별도의 API 인증키가 필요하지 않은 공개 예보 엔드포인트를 사용한다.

```bash
npx supabase functions deploy yeouido-weather --remote=hbvzouvjissprfzsiqtw --no-verify-jwt --use-api --yes
```

User와 Admin의 5호선 정적 예측 생성기는 이 함수를 호출하여 주말·공휴일 승차 모델의 직전 시간 기온·체감온도 특성을 반영한다. 예보 수신 시각 및 입력값은 예측 JSON에 포함되며 실시간 관측값을 의미하지 않는다.
