// 작업자 : 최현준
// 작업일 : 2026-12-29

window.SupportAPI = {
  async request(path, { client, method = "GET", body } = {}) {
    const headers = { Accept: "application/json" };
    if (client) {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data.session?.access_token) throw Error("로그인이 필요합니다.");
      headers.Authorization = "Bearer " + data.session.access_token;
    }
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const base = (window.TRANSIT_CONFIG.supportApiUrl || window.TRANSIT_CONFIG.yeouidoApiUrl).replace(/\/$/, "");
    const response = await fetch(base + "/api/" + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000)
    });
    const data = await response.json();
    if (!response.ok) {
      const message = typeof data.detail === "string" ? data.detail : "요청 내용을 확인해 주세요.";
      throw Error(message);
    }
    return data;
  }
};
