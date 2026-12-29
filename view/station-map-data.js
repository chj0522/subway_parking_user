// 작업자 : 최현준
// 작업일 : 2026-12-29

const theme = document.querySelector("#theme-toggle");
function setMapTheme(value) {
  document.body.dataset.theme = value;
  theme.checked = value === "dark";
  try { localStorage.setItem("station-theme",value); } catch {}
}
try { setMapTheme(localStorage.getItem("station-theme") === "light" ? "light" : "dark"); } catch { setMapTheme("dark"); }
theme.addEventListener("change",()=>setMapTheme(theme.checked?"dark":"light"));
const routes = [
  {name:"2호선",color:"#009b62",station:0,line:0,points:[[490,78],[790,78],[850,138],[850,385],[790,445],[550,445],[490,385],[490,78]],target:[690,445]},
  {name:"신분당선",color:"#ae263d",station:0,line:1,points:[[690,275],[690,570]],target:[690,445]},
  {name:"9호선",color:"#aa8a45",station:1,line:1,points:[[45,300],[225,300],[290,235],[390,235],[520,365],[920,365]],target:[290,235]}
];
const grayLines = [
  ["1호선","M90 40 L390 340 L390 560",210,143],["3호선","M550 35 L550 240 L800 490 L900 490",558,105],
  ["4호선","M390 35 L390 100 L620 330 L620 565",415,125],["6호선","M40 105 H220 L330 215 L460 215",85,95],
  ["7호선","M940 48 L940 265 L790 415 H460",948,260],["8호선","M920 50 V320 L970 370 V550",923,65],
  ["기타 노선","M40 410 H210 L340 540 H950",85,400]
];
