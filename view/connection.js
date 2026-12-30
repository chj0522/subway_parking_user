// 작업일 - 2026년 12월 30일 수요일
// 작업자 - 양태건
// 설명 - 기본 2호선 조회는 정적 모델 결과를 사용하며 별도 API 주소는 필요할 때만 설정합니다.
window.TRANSIT_CONFIG = {
  supabaseUrl: "https://hbvzouvjissprfzsiqtw.supabase.co",
  supabasePublishableKey: "sb_publishable_hnMSiKYox1x5ZFuh8VoIWQ_yOkYP_LB",
  modelApiUrl: "",
  yeouidoApiUrl: "",
  gangnamApiUrl: location.pathname.startsWith("/web/") ? location.origin : "",
  gangnamSource: location.pathname.startsWith("/web/") ? "api" : "static",
  gangnamDataUrl: new URL("./data/gangnam-2/", document.currentScript.src).href,
  captchaSiteKey: "",
};
