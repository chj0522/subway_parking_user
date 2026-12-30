// 작업자 : 최현준
// 작업일 : 2026-12-30

(() => {
  const stations = [
    {name:"강남", lines:[{id:"1002", name:"2호선", color:"#009b62", directions:["내선","외선"]},
      {id:"1077", name:"신분당선", color:"#ad2437", directions:["상행","하행"]}]},
    {name:"여의도", lines:[{id:"1005", name:"5호선", color:"#8854a8", directions:["상행","하행"]},
      {id:"1009", name:"9호선", color:"#967b3e", directions:["상행","하행"]}]}
  ];
  const clock = new Intl.DateTimeFormat("ko-KR", {
    timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
  });

  async function load() {
    const config = window.TRANSIT_CONFIG;
    const base = (config.supabaseUrl || "").replace(/\/$/, "");
    if (!base || !config.supabasePublishableKey) throw Error("실시간 도착정보 연결 설정이 필요합니다.");
    const response = await fetch(base + "/functions/v1/subway-arrivals", {
      headers:{apikey:config.supabasePublishableKey}, signal:AbortSignal.timeout(13000)
    });
    const rows = await response.json();
    if (!response.ok || !Array.isArray(rows)) throw Error(rows.detail || "실시간 도착정보 조회 실패");
    return rows;
  }

  function receivedAt(value) {
    const stamp = String(value || "").trim().replace(" ", "T");
    return Date.parse(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(stamp) ? stamp + "+09:00" : stamp);
  }

  function arrival(row, now) {
    const code = String(row.arvlCd);
    const seconds = Number(row.barvlDt);
    const received = receivedAt(row.recptnDt);
    const age = Number.isFinite(received) ? Math.floor((now - received) / 1000) : null;
    const elapsed = age === null ? null : Math.max(0, age);
    const remaining = Number.isFinite(seconds) && seconds > 0 && elapsed !== null ? seconds - elapsed : null;
    const fresh = age !== null && age >= -15 && age <= 120;
    const label = code === "1" && fresh ? "도착" : code === "0" && fresh ? "진입" :
      remaining !== null && remaining > 0 && fresh ? (remaining >= 60 ? Math.floor(remaining / 60) + "분 " : "") + remaining % 60 + "초 후" :
      row.arvlMsg2 || "도착 예정 시간 확인 중";
    const estimatedAt = remaining !== null && remaining > 0 && fresh ? now + remaining * 1000 : null;
    return {row, label, estimatedAt, received, fresh, rank:code === "1" || code === "0" ? 0 : fresh && remaining !== null ? Math.max(0, remaining) : seconds > 0 ? seconds : Infinity};
  }

  function element(tag, value, className) {
    const el=document.createElement(tag);
    if (value != null) el.textContent=value;
    if (className) el.className=className;
    return el;
  }

  function render(panel, stationIndex, rows, status) {
    const station=stations[stationIndex];
    const now=Date.now();
    const board=element("section",null,"arrival-board");
    const header=element("div",null,"arrival-heading");
    header.append(element("h4","현재 기준 다음 열차"),element("span",status));
    board.append(header);
    const grid=element("div",null,"arrival-grid");
    for (const line of station.lines) {
      const group=element("div",null,"arrival-line");
      const badge=element("span",line.name,"line");
      badge.style.background=line.color;
      group.append(badge);
      for (const direction of line.directions) {
        const trains=rows.filter(row=>String(row.statnNm).replace(/역$/, "")===station.name &&
          String(row.subwayId)===line.id && row.updnLine===direction && String(row.arvlCd)!=="2")
          .map(row=>arrival(row,now)).sort((a,b)=>a.rank-b.rank);
        const lineRow=element("div",null,"arrival-row");
        const result=element("div",null,"arrival-result");
        const next=trains[0];
        lineRow.append(element("span",direction));
        if (next) {
          result.append(element("strong",next.label));
          if (next.estimatedAt !== null) result.append(element("time",clock.format(next.estimatedAt)+" 예정"));
          if (next.row.trainLineNm) result.append(element("small",next.row.trainLineNm));
          if (next.row.arvlMsg2 && next.row.arvlMsg2 !== next.label) result.append(element("small",next.row.arvlMsg2));
          if (Number.isFinite(next.received)) {
            result.append(element("small",(next.fresh?"수신 ":"수신 시각 확인 필요 ")+clock.format(next.received)));
          }
        } else {
          result.append(element("strong","도착정보 없음"));
        }
        lineRow.append(result);
        group.append(lineRow);
      }
      grid.append(group);
    }
    board.append(grid);
    panel.replaceChildren(board);
  }

  window.LiveArrivals={load,render};
})();
