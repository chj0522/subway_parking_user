// 작업자 : 최현준
// 작업일 : 2026-12-29

const themeToggle = document.querySelector("#theme-toggle");
function setTheme(theme) {
  document.body.dataset.theme = theme;
  themeToggle.checked = theme === "dark";
  try { localStorage.setItem("station-theme", theme); } catch {}
}
let theme = "dark";
try { if (localStorage.getItem("station-theme") === "light") theme = "light"; } catch {}
setTheme(theme);
themeToggle.addEventListener("change", () => setTheme(themeToggle.checked ? "dark" : "light"));

const form = document.querySelector("#contact-form");
const history = document.querySelector("#contact-history");
const status = document.querySelector("#contact-status");
let saved = [];
async function loadRecords() {
  const data=await SupportAPI.request("inquiries");
  const states={received:"접수",in_progress:"처리 중",resolved:"처리 완료"};
  saved=data.map(row=>({...row,createdAt:row.created_at,status:states[row.status]}));
  renderDrafts();
}
function renderDrafts() {
  history.replaceChildren();
  const drafts = saved;
  if (!drafts.length) {
    history.textContent = "등록된 문의가 없습니다.";
    return;
  }
  drafts.forEach(draft => {
    const entry = document.createElement("article");
    const title = document.createElement("h3");
    title.textContent = draft.subject;
    const details = document.createElement("p");
    details.textContent = draft.category + " · " + new Date(draft.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) + " · " + (draft.status || "접수");
    const message = document.createElement("p");
    message.textContent = draft.message;
    entry.append(title, details);
    entry.append(message);
    if (draft.reply) { const reply = document.createElement("p"); reply.textContent = "관리자 답변: " + draft.reply; entry.append(reply); }
    history.append(entry);
  });
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  const subject = document.querySelector("#subject").value.trim();
  const message = document.querySelector("#message").value.trim();
  if (!subject || !message) {
    status.textContent = "제목과 문의 내용을 입력해 주세요.";
    return;
  }
  const replyEmail = document.querySelector("#reply-email").value.trim();
  const draft = { id: crypto.randomUUID(), status: "접수", replyEmail, category: document.querySelector("#category").value, subject, message, createdAt: new Date().toISOString() };
  try {
    const client=await Transit.userClient();
    const payload={category:draft.category,subject:draft.subject,message:draft.message,reply_email:draft.replyEmail};
    await SupportAPI.request("inquiries",{client,method:"POST",body:payload});
    form.reset();
    status.textContent = "문의가 접수되었습니다.";
    loadRecords().catch(error=>{history.textContent="목록을 불러오지 못했습니다. "+error.message;});
  } catch (error) {
    status.textContent = error.message;
  }
});
history.textContent="목록을 불러오는 중입니다.";
loadRecords().catch(error=>{history.textContent="목록을 불러오지 못했습니다. "+error.message;});
