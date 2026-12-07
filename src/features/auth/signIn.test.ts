import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setPasswordAndSignIn, signIn } from "./signIn";

const LOGIN_URL = `${window.location.origin}/api/v1/auth/login/`;
const SET_PASSWORD_URL = `${window.location.origin}/api/v1/auth/set-password/`;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function tokenWithRole(role: string | null): string {
  return `header.${btoa(JSON.stringify({ exp: 1_900_000_000, role })).replace(/=+$/, "")}.signature`;
}

function answerWith(access: string) {
  server.use(http.post(LOGIN_URL, () => HttpResponse.json({ access })));
}

const values = { phone: "31 00 36 80", password: "secret123", rememberMe: true };

describe("signIn", () => {
  it("keeps the session of an account with a role", async () => {
    const access = tokenWithRole("Raffineur");
    answerWith(access);

    expect(await signIn(values)).toEqual({ kind: "signedIn" });
    expect(localStorage.getItem("the_rock.access")).toBe(access);
  });

  it("sends the phone in full form, without spaces", async () => {
    let sent: unknown;
    server.use(
      http.post(LOGIN_URL, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ access: tokenWithRole("Raffineur") });
      }),
    );

    await signIn(values);

    expect(sent).toEqual({ phone: "+22231003680", password: "secret123" });
  });

  it("refuses an account without a role and keeps no session", async () => {
    answerWith(tokenWithRole(null));

    expect(await signIn(values)).toEqual({ kind: "failed", reason: "noAccess" });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("passes on wrong credentials", async () => {
    server.use(http.post(LOGIN_URL, () => new HttpResponse(null, { status: 401 })));

    expect(await signIn(values)).toEqual({ kind: "failed", reason: "invalidCredentials" });
    expect(localStorage.length).toBe(0);
  });

  it("keeps no session while the WhatsApp code is awaited", async () => {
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

    expect(await signIn(values)).toEqual({
      kind: "codeSent",
      code: { challenge: "challenge-1", maskedPhone: "+222****3680", resendIn: 60 },
    });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe("setPasswordAndSignIn", () => {
  it("keeps the session the new password opens, as remembered at login", async () => {
    const access = tokenWithRole("Raffineur");
    server.use(http.post(SET_PASSWORD_URL, () => HttpResponse.json({ access })));

    expect(await setPasswordAndSignIn("token-1", "mine-2026", false)).toEqual({
      kind: "signedIn",
    });
    expect(sessionStorage.getItem("the_rock.access")).toBe(access);
    expect(localStorage.length).toBe(0);
  });

  it("passes on the backend's reason for refusing the password", async () => {
    server.use(
      http.post(SET_PASSWORD_URL, () =>
        HttpResponse.json({ new_password: ["This password is too common."] }, { status: 400 }),
      ),
    );

    expect(await setPasswordAndSignIn("token-1", "password", true)).toEqual({
      kind: "refused",
      message: "This password is too common.",
    });
    expect(localStorage.length).toBe(0);
  });
});
