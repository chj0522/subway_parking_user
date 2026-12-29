window.fetchMapData = (path, options = {}) => {
  const config = window.TRANSIT_CONFIG || {};
  const base = (config.supabaseUrl || "").replace(/\/$/, "");
  if (!base) return Promise.reject(new Error("Supabase 주소 설정이 필요합니다."));
  return fetch(base + "/functions/v1/" + path.replace(/^\//, ""), {
    ...options,
    headers: {apikey:config.supabasePublishableKey, ...options.headers},
  });
};
