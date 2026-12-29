// 작업자 : 최현준
// 작업일 : 2026-12-29

const toggle = document.querySelector("#theme-toggle");
function applyTheme(theme) {
  document.body.dataset.theme = theme;
  toggle.checked = theme === "dark";
  try { localStorage.setItem("station-theme", theme); } catch {}
}
let savedTheme = "dark";
try { if (localStorage.getItem("station-theme") === "light") savedTheme = "light"; } catch {}
applyTheme(savedTheme);
toggle.addEventListener("change", () => applyTheme(toggle.checked ? "dark" : "light"));

const form = document.querySelector("#bug-form");
const history = document.querySelector("#bug-history");
const status = document.querySelector("#bug-status");
let saved = [];
async function loadRecords() {
  const data=await SupportAPI.request("bug_reports");
  const states={received:"접수",in_progress:"처리 중",resolved:"처리 완료"};
  saved=data.map(row=>({...row,createdAt:row.created_at,status:states[row.status]}));
  renderReports();
}
function renderReports() {
  history.replaceChildren();
  const reports = saved;
  if (!reports.length) {
    history.textContent = "현재 처리 중인 오류 신고가 없습니다.";
    return;
  }
  reports.forEach(report => {
    const item = document.createElement("article");
    const heading = document.createElement("h3");
    heading.textContent = report.subject;
    item.append(heading);
    const details = [report.area + " · " + (report.status || "접수"), report.description];
    if (report.reply) details.push("관리자 답변: " + report.reply);
    details.forEach(value => {
      const paragraph = document.createElement("p");
      paragraph.textContent = value;
      item.append(paragraph);
    });
    history.append(item);
  });
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  const value = id => document.querySelector("#" + id).value.trim();
  const report = { id: crypto.randomUUID(), status: "접수", area: value("area"), email: value("reply-email"), subject: value("subject"), description: value("description"), steps: value("steps"), environment: value("environment"), createdAt: new Date().toISOString() };
  if (!report.subject || !report.description) {
    status.textContent = "제목과 오류 내용을 입력해 주세요.";
    return;
  }
  try {
    const client=await Transit.userClient();
    const payload={area:report.area,subject:report.subject,description:report.description,steps:report.steps,environment:report.environment,reply_email:report.email};
    await SupportAPI.request("bug_reports",{client,method:"POST",body:payload});
    form.reset();
    status.textContent = "오류 신고가 접수되었습니다.";
    loadRecords().catch(error=>{history.textContent="목록을 불러오지 못했습니다. "+error.message;});
  } catch (error) {
    status.textContent = error.message;
  }
});
history.textContent="목록을 불러오는 중입니다.";
loadRecords().catch(error=>{history.textContent="목록을 불러오지 못했습니다. "+error.message;});
