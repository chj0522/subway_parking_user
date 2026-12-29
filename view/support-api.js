// Supabase Data API를 사용하며 익명 인증 및 DB RLS 권한을 유지합니다.
window.SupportAPI = {
  async request(path, {client, method = "GET", body} = {}) {
    const table = {notices:"notices", inquiries:"inquiries", bug_reports:"bug_reports"}[path];
    if (!table) throw new Error("지원하지 않는 요청입니다.");
    const db = client || (path === "notices" ? await Transit.db() : await Transit.userClient());
    if (method === "GET") {
      const fields = {notices:"id,category,title,content,created_at", inquiries:"id,category,subject,message,status,reply,created_at", bug_reports:"id,area,subject,description,status,reply,created_at"}[path];
      let all = [], offset = 0;
      while (true) {
        let q = db.from(table).select(fields).order("created_at", {ascending:false}).order("id", {ascending:false}).range(offset, offset + 99);
        if (path === "notices") q = q.eq("published", true);
        else {
          const {data: auth, error: authError} = await db.auth.getUser();
          if (authError || !auth.user) throw new Error("문의 조회를 위한 인증이 필요합니다.");
          q = q.eq("user_id", auth.user.id);
        }
        const {data, error} = await q;
        if (error) {
          if (error.code === "PGRST205") throw new Error("문의·신고 DB가 아직 구성되지 않았습니다.");
          throw new Error("목록을 불러오지 못했습니다. " + error.message);
        }
        all.push(...data);
        if (data.length < 100) return all;
        offset += data.length;
      }
    }
    if (method === "POST" && client && ["inquiries", "bug_reports"].includes(path)) {
      const {data, error} = await db.from(path).insert(body).select().single();
      if (error) throw new Error("접수하지 못했습니다. " + error.message);
      return data;
    }
    throw new Error("지원하지 않는 요청입니다.");
  }
};
