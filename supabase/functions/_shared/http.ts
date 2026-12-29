const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};
export function serve(loader: () => Promise<unknown>, ttl: number) {
  let cached: unknown, expires = 0, pending: Promise<unknown> | undefined;
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response(null, { headers });
    if (!["GET", "POST"].includes(req.method)) return Response.json({detail:"Method not allowed"}, {status:405,headers});
    try {
      if (Date.now() >= expires) {
        pending ??= loader().then(value => {cached=value;expires=Date.now()+ttl;return value;}).finally(()=>{pending=undefined;});
        await pending;
      }
      return Response.json(cached, {headers});
    } catch {
      return Response.json({detail:"실시간 정보를 조회하지 못했습니다. 서버 설정과 데이터 제공처 상태를 확인하세요."}, {status:502,headers});
    }
  });
}
export async function upstream(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {...init, signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw new Error("Upstream unavailable");
  return response;
}
