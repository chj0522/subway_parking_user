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

const formatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
const list = document.querySelector("#notice-items");
async function renderNotices() {
list.replaceChildren();
const c=await Transit.db();
const {data,error}=await c.from("notices").select("category,title,content,created_at").eq("published",true).order("created_at",{ascending:false});
if(error)throw error;
const notices=data.map(row=>({...row,createdAt:row.created_at}));
if (!notices.length) list.textContent = "게시된 공지사항이 없습니다.";
notices.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).forEach(notice => {
  const item = document.createElement("details");
  item.className = "notice-item";
  const summary = document.createElement("summary");
  const category = document.createElement("span");
  category.className = "notice-category";
  category.textContent = notice.category;
  const title = document.createElement("strong");
  title.textContent = notice.title;
  const date = document.createElement("time");
  date.dateTime = notice.createdAt;
  date.textContent = formatter.format(new Date(notice.createdAt));
  const content = document.createElement("p");
  content.className = "notice-content";
  content.textContent = notice.content;
  summary.append(category, title, date);
  item.append(summary, content);
  list.append(item);
});

}
renderNotices().catch(error=>{list.textContent=error.message;});
