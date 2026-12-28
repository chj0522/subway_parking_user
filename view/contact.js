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
const storageKey = "station-parking-contact-drafts";

function readDrafts() {
  try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
}
function renderDrafts() {
  history.replaceChildren();
  const drafts = readDrafts();
  if (!drafts.length) {
    history.textContent = "저장한 문의가 없습니다.";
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
    if (draft.replyEmail) {
      const email = document.createElement("p");
      email.textContent = "답변 받을 이메일: " + draft.replyEmail;
      entry.append(email);
    }
    entry.append(message);
    if (draft.reply) { const reply = document.createElement("p"); reply.textContent = "관리자 답변: " + draft.reply; entry.append(reply); }
    history.append(entry);
  });
}
form.addEventListener("submit", event => {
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
    localStorage.setItem(storageKey, JSON.stringify([draft, ...readDrafts()]));
    form.reset();
    renderDrafts();
    status.textContent = "문의가 접수되었습니다.";
  } catch {
    status.textContent = "브라우저 저장 공간을 사용할 수 없습니다.";
  }
});
renderDrafts();

window.addEventListener("storage", event => { if (event.key === storageKey) renderDrafts(); });
