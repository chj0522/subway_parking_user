import {serve,upstream} from "../_shared/http.ts";
serve(async()=>{
  const key=Deno.env.get("SEOUL_SUBWAY_API_KEY")?.trim();
  if(!key)throw Error("Missing subway key");
  const fields=["statnNm","subwayId","btrainNo","updnLine","trainLineNm","barvlDt","arvlCd","arvlMsg2","recptnDt"];
  const lists=await Promise.all(["강남","여의도"].map(async station=>{
    const url="http://swopenapi.seoul.go.kr/api/subway/"+encodeURIComponent(key)+"/json/realtimeStationArrival/0/40/"+encodeURIComponent(station);
    const data=await (await upstream(url)).json();
    if(!Array.isArray(data.realtimeArrivalList))throw Error("Subway data unavailable");
    return data.realtimeArrivalList.filter((r:Record<string,unknown>)=>["1002","1005","1009","1077"].includes(String(r.subwayId)))
      .map((r:Record<string,unknown>)=>Object.fromEntries(fields.map(f=>[f,r[f]])));
  }));
  return lists.flat();
},20000);
