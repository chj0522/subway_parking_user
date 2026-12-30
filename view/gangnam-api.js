// User-facing predictions are always read from published DB rows.
(() => {
  async function day(day) {
    const rows=await window.Transit.rows("station_latest_prediction",day);
    const index=new Map();
    for(const row of rows.filter(r=>r.station_line_id==="gangnam-2")){
      const minute=window.Transit.minute(row.target_at),old=index.get(minute);
      if(!old||Date.parse(row.generated_at)>Date.parse(old.generated_at))index.set(minute,row);
    }
    const valid=r=>r&&Number.isFinite(r.boarding)&&Number.isFinite(r.alighting);
    const early=Array.from({length:6},(_,h)=>index.get(h*60));
    const slots=[{time_slot:"06시이전",hour:null,prediction:early.every(valid)?
      ["boarding","alighting"].map(k=>early.reduce((sum,r)=>sum+r[k],0)):null}];
    for(let h=6;h<24;h++){
      const r=index.get(h*60);
      slots.push({time_slot:h+"시",hour:h,prediction:valid(r)?[r.boarding,r.alighting]:null});
    }
    return {date:day,station_line_id:"gangnam-2",source:"published_db",day_type:"DB 게시",slots};
  }
  window.Gangnam2API={day};
})();
