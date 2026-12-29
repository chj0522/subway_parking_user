import {serve,upstream} from "../_shared/http.ts";
import {parkingCA} from "./ca.ts";
const client=Deno.createHttpClient({caCerts:[parkingCA]});
serve(async()=>{
  const response=await fetch("https://www.ihangangpark.kr/parking/region/region8",{client,signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("Parking unavailable");
  const html=await response.text();
  const result: Record<string,{capacity:number,occupied:number}>={};
  for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(cell=>cell[1].replace(/<[^>]*>|[\s,]/g,""));
    const lot=cells[0]?.match(/^여의도([123])주차장$/);
    if(!lot||!/^\d+$/.test(cells[3]||"")||!/^\d+$/.test(cells[4]||""))continue;
    const available=Number(cells[3]),capacity=Number(cells[4]);
    if(capacity>0&&available<=capacity)result[lot[1]]={capacity,occupied:capacity-available};
  }
  if(!Object.keys(result).length)throw Error("Parking data unavailable");
  return result;
},60000);
