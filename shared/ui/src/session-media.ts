import { API_BASE, accessToken, sessionVersion, hasSession, restoreSession, StaleSessionRequestError, createRequestId, createIdempotencyKey } from "./session";

/** Uploads a binary body with native browser progress events while reusing AMAL session credentials. */
export async function uploadApiWithProgress<T>(
  path: string,
  body: Blob,
  onProgress: (percent: number) => void,
): Promise<T> {
  const requestVersion = sessionVersion;
  let expectedSessionVersion = requestVersion;
  const send = (token: string | null) => new Promise<{ status: number; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path.startsWith("/") ? path : `${API_BASE}/${path}`);
    xhr.withCredentials = true;
    xhr.timeout = 300_000;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Content-Type", body.type || "video/mp4");
    xhr.setRequestHeader("X-Request-Id", createRequestId());
    xhr.setRequestHeader("Idempotency-Key", createIdempotencyKey());
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.addEventListener("progress", event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    });
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new Error(typeof navigator !== "undefined" && !navigator.onLine
      ? "الاتصال بالإنترنت غير متاح. تحقق من الشبكة ثم أعد المحاولة."
      : "تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مجدداً."));
    xhr.ontimeout = () => reject(new Error("انتهت مهلة رفع الفيديو. احتفظ بالملف وحاول مجدداً."));
    xhr.onabort = () => reject(new Error("تم إلغاء رفع الفيديو."));
    xhr.send(body);
  });
  let response = await send(accessToken);
  if (response.status === 401 && requestVersion === sessionVersion && hasSession()) {
    const session = await restoreSession();
    if (session) { expectedSessionVersion = sessionVersion; response = await send(session.accessToken); }
  }
  if (sessionVersion !== expectedSessionVersion && response.status !== 401) throw new StaleSessionRequestError();
  let payload: unknown = null;
  try { payload = response.text ? JSON.parse(response.text) : null; } catch { /* handled as HTTP error below */ }
  if (response.status < 200 || response.status >= 300) {
    const details = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
    const serverMessage = [details.detail, details.title, details.message]
      .find((value): value is string => typeof value === "string" && value.trim().length > 0);
    throw new Error(serverMessage ?? (response.status === 401
      ? "انتهت الجلسة. سجّل الدخول مجدداً ثم أعد المحاولة."
      : response.status === 403 ? "لا تملك الصلاحية اللازمة لتنفيذ هذا الإجراء."
      : response.status === 429 ? "تجاوزت الخدمة الحد المؤقت للطلبات. انتظر قليلاً ثم أعد المحاولة."
      : response.status >= 500 ? "الخادم غير متاح مؤقتاً. احتفظ بمدخلاتك وأعد المحاولة بعد قليل."
      : `تعذر إكمال الطلب (${response.status})`));
  }
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  onProgress(100);
  return payload as T;
}


/** Downloads a private media response with the same bearer-session handling as api(). */
export async function downloadApiBlob(path: string): Promise<Blob> {
  const requestVersion = sessionVersion;
  let expectedSessionVersion = requestVersion;
  const send = (token: string | null) => new Promise<{status:number;body:Blob}>((resolve,reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", path);
    xhr.withCredentials = true;
    xhr.responseType = "blob";
    xhr.timeout = 300_000;
    xhr.setRequestHeader("Accept", "video/mp4, application/json");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.onload = () => resolve({status:xhr.status,body:xhr.response as Blob});
    xhr.onerror = () => reject(new Error("تعذر الاتصال بالخادم."));
    xhr.ontimeout = () => reject(new Error("انتهت مهلة تحميل معاينة الفيديو."));
    xhr.send();
  });
  let result = await send(accessToken);
  if (result.status === 401 && requestVersion === sessionVersion && hasSession()) {
    const session = await restoreSession();
    if (session) { expectedSessionVersion = sessionVersion; result = await send(session.accessToken); }
  }
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  if (result.status < 200 || result.status >= 300) {
    let message = result.status >= 500 ? "خدمة معاينة الفيديو غير متاحة." : "تعذر تحميل معاينة الفيديو.";
    try {
      const payload = JSON.parse(await result.body.text()) as Record<string,unknown>;
      const serverMessage = [payload.detail,payload.title,payload.message].find((value):value is string=>typeof value==="string"&&value.trim().length>0);
      if(serverMessage) message=serverMessage;
    } catch { /* response may not be JSON */ }
    throw new Error(message);
  }
  return result.body;
}

