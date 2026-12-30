(() => {
  const config = window.TRANSIT_CONFIG;
  let client;
  async function db() {
    if (!config.supabaseUrl || !config.supabasePublishableKey) throw new Error("Supabase 연결 설정이 필요합니다.");
    if (!config.supabasePublishableKey.startsWith("sb_publishable_")) {
      let role;
      try {role=JSON.parse(atob(config.supabasePublishableKey.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role;} catch {}
      if(role!=="anon")throw new Error("Supabase publishable 키 또는 legacy anon 키가 필요합니다.");
    }
    client ??= import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm").then(({createClient}) =>
      createClient(config.supabaseUrl, config.supabasePublishableKey, {auth:{storageKey:"transit-user-auth"}}));
    return client;
  }
  const lines = [
    {id:"gangnam-2", name:"강남역 2호선", line:"2호선", station:"강남", external:true},
    {id:"yeouido-5", name:"여의도역 5호선", line:"5호선", station:"여의도", external:true},
    {id:"gangnam-sinbundang", name:"강남역 신분당선", line:"신분당선", station:"강남"},
    {id:"yeouido-9", name:"여의도역 9호선", line:"9호선", station:"여의도"}
  ];
  const date = (instant=new Date()) => new Date(instant.getTime()+9*3600000).toISOString().slice(0,10);
  const minute = stamp => {const local=new Date(new Date(stamp).getTime()+9*3600000); return local.getUTCHours()*60+local.getUTCMinutes();};
  async function rows(table, day, columns="*") {
    const c=await db();
    const start=new Date(day+"T00:00:00+09:00");
    const end=new Date(start.getTime()+86400000);
    let query=c.from(table).select(columns).gte("target_at",start.toISOString()).lt("target_at",end.toISOString()).order("target_at");
    if (table==="station_latest_prediction" || table==="station_actual") {
      query=query.in("station_line_id",lines.map(line=>line.id));
    }
    const {data,error}=await query;
    if(error)throw error;
    return data;
  }
  async function model(line, day, hour) {
    if(line.id==="yeouido-5"){
      const data=await yeouidoData(day);
      const value=data.slots.find(slot=>slot.hour===hour)?.line5_display_prediction;
      if(value)return value;
      throw new Error("해당 시간의 5호선 게시 예측이 없습니다.");
    }
    if(line.external)throw new Error("해당 노선의 게시 예측을 조회해 주세요.");
    const published = await rows("station_latest_prediction", day);
    const existing = published.find(item => item.station_line_id === line.id && minute(item.target_at) === hour * 60);
    if (existing && Number.isFinite(existing.boarding) && Number.isFinite(existing.alighting)) {
      return [existing.boarding, existing.alighting];
    }
    if (!config.modelApiUrl) throw new Error("해당 시간의 게시 예측이 없습니다.");
    const out=await Promise.all(["승차","하차"].map(async type=>{
      const response=await fetch(config.modelApiUrl.replace(/\/$/,"")+"/predict-plus",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({line:line.line,station:line.station,date:day,hour,type}),
        signal:AbortSignal.timeout(10000)
      });
      if(!response.ok) throw new Error("모델 API 요청 실패 ("+response.status+")");
      const {prediction}=await response.json();
      if(!Number.isFinite(prediction)||prediction<0)throw new Error("모델 API 예측값 오류");
      return prediction;
    }));
    return out;
  }
  // GitHub Pages에서도 공개 DB에 게시된 실측·예측을 직접 조회합니다.
  async function yeouidoData(day) {
    const [forecasts, actuals, estimates] = await Promise.all([
      rows("station_latest_prediction", day), Promise.resolve([]),
      rows("yeouido_line5_estimates", day, "station_line_id,target_at,generated_at,model_version,boarding,alighting,reference_anchor,reference_through,weather_source,temperature,feels_like")
    ]);
    const index = list => {
      const result = new Map();
      for (const row of list) {
        const key = row.station_line_id + ":" + minute(row.target_at);
        const old = result.get(key);
        const stamp = row.generated_at || row.collected_at || "";
        const previous = old?.generated_at || old?.collected_at || "";
        if (!old || stamp > previous) result.set(key, row);
      }
      return result;
    };
    const predictions = index(forecasts), observed = index(actuals), estimated = index(estimates);
    const pair = row => row && Number.isFinite(row.boarding) && Number.isFinite(row.alighting)
      ? [row.boarding, row.alighting] : null;
    const combine = (left, right) => left && right ? left.map((value, i) => value + right[i]) : null;
    const slots = Array.from({length: 19}, (_, i) => {
      const hour = i + 5, stamp = hour * 60;
      const five = pair(predictions.get("yeouido-5:" + stamp));
      const nine = pair(predictions.get("yeouido-9:" + stamp));
      const actualFive = pair(observed.get("yeouido-5:" + stamp));
      const actualNine = pair(observed.get("yeouido-9:" + stamp));
      const prediction = combine(five, nine), actual = combine(actualFive, actualNine);
      const fallback = pair(estimated.get("yeouido-5:" + stamp));
      const line5Display = five || fallback;
      const display = combine(line5Display, nine) || line5Display || nine;
      const source = prediction ? "prediction" : line5Display && !five ? "estimate" : display ? "partial" : "missing";
      return {hour, prediction, actual, display_prediction: display,
        line5_prediction: five, line5_display_prediction: line5Display, line9_prediction: nine,
        line5_reference: five ? null : estimated.get("yeouido-5:" + stamp) || null,
        line5_actual: actualFive, line9_actual: actualNine,
        line9_prediction_available: Boolean(nine), line9_actual_available: Boolean(actualNine),
        display_source: source,
        error: prediction && actual ? actual.map((value, i) => value - prediction[i]) : null};
    });
    return {date: day, slots, errors: []};
  }
  if (config.captchaSiteKey) {
    const form=document.querySelector("#contact-form, #bug-form, #bug-report-form");
    if(form){
      const box=document.createElement("div");
      box.className="cf-turnstile";
      box.dataset.sitekey=config.captchaSiteKey;
      form.prepend(box);
      const script=document.createElement("script");
      script.src="https://challenges.cloudflare.com/turnstile/v0/api.js";
      script.async=true;
      document.head.append(script);
    }
  }
  let anonymous;
  async function userClient() {
    const c=await db();
    anonymous ??= (async()=>{
      const {data,error}=await c.auth.getSession();
      if(error)throw error;
      if(!data.session){
        const captchaToken=document.querySelector('[name="cf-turnstile-response"]')?.value;
        const result=await c.auth.signInAnonymously({options:{captchaToken}});
        if(result.error){window.turnstile?.reset();throw result.error;}
      }
      return c;
    })().catch(error=>{anonymous=null;throw error;});
    return anonymous;
  }
  window.Transit={db,rows,date,minute,model,lines,userClient,yeouidoData};
})();
