// 작업자 : 최현준
// 작업일 : 2026-12-30

import { serve, upstream } from "../_shared/http.ts";

serve(async () => {
  const params = new URLSearchParams({
    latitude: "37.5216",
    longitude: "126.9245",
    hourly: "temperature_2m,apparent_temperature",
    timezone: "Asia/Seoul",
    forecast_days: "8",
    past_days: "2",
  });
  const response = await upstream("https://api.open-meteo.com/v1/forecast?" + params);
  const data = await response.json();
  const hourly = data.hourly;
  if (!Array.isArray(hourly?.time) || !Array.isArray(hourly.temperature_2m) ||
      !Array.isArray(hourly.apparent_temperature) ||
      hourly.time.length !== hourly.temperature_2m.length ||
      hourly.time.length !== hourly.apparent_temperature.length) {
    throw Error("Invalid weather response");
  }
  const hours = hourly.time.flatMap((time: string, index: number) => {
    const temperature = hourly.temperature_2m[index];
    const feelsLike = hourly.apparent_temperature[index];
    return Number.isFinite(temperature) && Number.isFinite(feelsLike)
      ? [{time: time + ":00+09:00", temperature, feels_like: feelsLike}]
      : [];
  });
  if (!hours.length) throw Error("No weather values");
  return {
    source: "Open-Meteo hourly forecast",
    station: "여의도역",
    timezone: "Asia/Seoul",
    fetched_at: new Date().toISOString(),
    hours,
  };
}, 600000);
