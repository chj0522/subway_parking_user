import {serve,upstream} from "../_shared/http.ts";
const axes: Record<string,number>={"서강대교":707,"마포대교":704,"원효대교":713,"여의동로":343,"여의서로":344,"의사당대로":389};
serve(async()=>{
  return Object.fromEntries(await Promise.all(Object.entries(axes).map(async([name,id])=>{
    const speeds=await Promise.all(["1","2"].map(async direction=>{
      try {
        const response=await upstream("https://topis.seoul.go.kr/map/trafficMap/selectRoadDetailList.do",
          {method:"POST",body:new URLSearchParams({axisCd:String(id),axisDirDivCd:direction})});
        const data=await response.json();
        const values=data.rows.filter((r:Record<string,unknown>)=>r.axisName===name && String(r.axisDirDivCd)===direction)
          .map((r:Record<string,unknown>)=>Number(r.speed)).filter((n:number)=>Number.isFinite(n)&&n>0&&n<=150);
        return values.length?Math.round(values.reduce((a:number,b:number)=>a+b,0)/values.length*10)/10:null;
      }catch{return null;}
    }));
    return [name,speeds];
  })));
},180000);
