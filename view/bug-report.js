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
const storageKey = "station-parking-bug-drafts";
function readReports() {
  try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
}
function renderReports() {
  history.replaceChildren();
  const reports = readReports();
  if (!reports.length) {
    history.textContent = "저장한 신고가 없습니다.";
    return;
  }
  reports.forEach(report => {
    const item = document.createElement("article");
    const heading = document.createElement("h3");
    heading.textContent = report.subject;
    item.append(heading);
    const details = [report.area + " · " + (report.status || "접수"), "답변 받을 이메일: " + report.email, report.description];
    if (report.reply) details.push("관리자 답변: " + report.reply);
    if (report.steps) details.push("재현 절차: " + report.steps);
    if (report.environment) details.push("사용 환경: " + report.environment);
    details.forEach(value => {
      const paragraph = document.createElement("p");
      paragraph.textContent = value;
      item.append(paragraph);
    });
    history.append(item);
  });
}
form.addEventListener("submit", event => {
  event.preventDefault();
  const value = id => document.querySelector("#" + id).value.trim();
  const report = { id: crypto.randomUUID(), status: "접수", area: value("area"), email: value("reply-email"), subject: value("subject"), description: value("description"), steps: value("steps"), environment: value("environment"), createdAt: new Date().toISOString() };
  if (!report.subject || !report.description) {
    status.textContent = "제목과 오류 내용을 입력해 주세요.";
    return;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify([report, ...readReports()]));
    form.reset();
    renderReports();
    status.textContent = "오류 신고가 접수되었습니다.";
  } catch {
    status.textContent = "브라우저 저장 공간을 사용할 수 없습니다.";
  }
});
renderReports();

window.addEventListener("storage", event => { if (event.key === storageKey) renderReports(); });
