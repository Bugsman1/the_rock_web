import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { requestTokens, resendCode, setOwnPassword, verifyCode } from "./auth";
import { isConnectionLost } from "./connection";

const LOGIN_URL = `${window.location.origin}/api/v1/auth/login/`;
const VERIFY_URL = `${window.location.origin}/api/v1/auth/otp/verify/`;
const RESEND_URL = `${window.location.origin}/api/v1/auth/otp/resend/`;
const SET_PASSWORD_URL = `${window.location.origin}/api/v1/auth/set-password/`;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const credentials = { phone: "+22231003680", password: "secret123" };

describe("requestTokens", () => {
  it("sends the credentials and returns the access token", async () => {
    let sent: unknown;
    server.use(
      http.post(LOGIN_URL, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ access: "access-token" });
      }),
    );

    expect(await requestTokens(credentials)).toEqual({ kind: "session", access: "access-token" });
    expect(sent).toEqual(credentials);
  });

  it("asks for the server's messages in the page's language, not the browser's", async () => {
    let language: string | null = null;
    server.use(
      http.post(LOGIN_URL, ({ request }) => {
        language = request.headers.get("Accept-Language");
        return HttpResponse.json({ access: "access-token" });
      }),
    );
    document.documentElement.lang = "fr";

    await requestTokens(credentials);

    expect(language).toBe("fr");
  });

  it("reports wrong credentials", async () => {
    server.use(
      http.post(LOGIN_URL, () => HttpResponse.json({ detail: "No account" }, { status: 401 })),
    );

    expect(await requestTokens(credentials)).toEqual({
      kind: "failed",
      reason: "invalidCredentials",
    });
  });

  it("reports an unavailable server", async () => {
    server.use(http.post(LOGIN_URL, () => new HttpResponse(null, { status: 502 })));

    expect(await requestTokens(credentials)).toEqual({ kind: "failed", reason: "unavailable" });
  });

  it("reports a network failure as an unavailable server", async () => {
    server.use(http.post(LOGIN_URL, () => HttpResponse.error()));

    expect(await requestTokens(credentials)).toEqual({ kind: "failed", reason: "unavailable" });
  });

  it("returns the WhatsApp challenge of a first login", async () => {
    server.use(
      http.post(LOGIN_URL, () =>
        HttpResponse.json({
          password_change_required: true,
          challenge: "challenge-1",
          phone: "+222****3680",
          expires_in: 300,
          resend_in: 60,
        }),
      ),
    );

    expect(await requestTokens(credentials)).toEqual({
      kind: "codeSent",
      code: { challenge: "challenge-1", maskedPhone: "+222****3680", resendIn: 60 },
    });
  });

  it("says when WhatsApp could not send the code, without reporting a lost connection", async () => {
    server.use(
      http.post(LOGIN_URL, () =>
        HttpResponse.json({ detail: "Not sent by WhatsApp." }, { status: 503 }),
      ),
    );

    expect(await requestTokens(credentials)).toEqual({ kind: "failed", reason: "codeNotSent" });
    expect(isConnectionLost()).toBe(false);
  });

  it("reports too many codes asked for", async () => {
    server.use(http.post(LOGIN_URL, () => HttpResponse.json({ detail: "Wait." }, { status: 429 })));

    expect(await requestTokens(credentials)).toEqual({ kind: "failed", reason: "tooManyCodes" });
  });
});

describe("verifyCode", () => {
  it("sends the challenge and the code and returns the password token", async () => {
    let sent: unknown;
    server.use(
      http.post(VERIFY_URL, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ password_token: "token-1", expires_in: 600 });
      }),
    );

    expect(await verifyCode("challenge-1", "123456")).toEqual({
      kind: "passwordToken",
      token: "token-1",
    });
    expect(sent).toEqual({ challenge: "challenge-1", code: "123456" });
  });

  it("returns the backend's reason for refusing the code", async () => {
    server.use(
      http.post(VERIFY_URL, () =>
        HttpResponse.json({ code: ["The code is wrong."] }, { status: 400 }),
      ),
    );

    expect(await verifyCode("challenge-1", "000000")).toEqual({
      kind: "refused",
      message: "The code is wrong.",
    });
  });

  it("reports a challenge that can no longer be used", async () => {
    server.use(
      http.post(VERIFY_URL, () =>
        HttpResponse.json(
          { challenge: ["This verification has expired. Log in again."] },
          { status: 400 },
        ),
      ),
    );

    expect(await verifyCode("challenge-1", "123456")).toEqual({
      kind: "failed",
      reason: "stepExpired",
    });
  });
});

describe("resendCode", () => {
  it("returns the new challenge", async () => {
    server.use(
      http.post(RESEND_URL, () =>
        HttpResponse.json({
          password_change_required: true,
          challenge: "challenge-2",
          phone: "+222****3680",
          expires_in: 300,
          resend_in: 60,
        }),
      ),
    );

    expect(await resendCode("challenge-1")).toEqual({
      kind: "codeSent",
      code: { challenge: "challenge-2", maskedPhone: "+222****3680", resendIn: 60 },
    });
  });
});

describe("setOwnPassword", () => {
  it("sends the password token and the new password and returns the session", async () => {
    let sent: unknown;
    server.use(
      http.post(SET_PASSWORD_URL, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ access: "access-token" });
      }),
    );

    expect(await setOwnPassword("token-1", "mine-2026")).toEqual({
      kind: "session",
      access: "access-token",
    });
    expect(sent).toEqual({ password_token: "token-1", new_password: "mine-2026" });
  });

  it("reports a password token that has expired", async () => {
    server.use(
      http.post(SET_PASSWORD_URL, () =>
        HttpResponse.json(
          { password_token: ["This step has expired. Log in again."] },
          { status: 400 },
        ),
      ),
    );

    expect(await setOwnPassword("token-1", "mine-2026")).toEqual({
      kind: "failed",
      reason: "stepExpired",
    });
  });
});
