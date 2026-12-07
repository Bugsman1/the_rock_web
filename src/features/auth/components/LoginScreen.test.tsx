import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { IntlProvider } from "use-intl";
import { z } from "zod";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/ar.json";
import { LoginScreen } from "./LoginScreen";

const replace = vi.fn();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useReplace: () => replace,
  usePathname: () => "/login",
}));

const origin = window.location.origin;
const LOGIN_URL = `${origin}/api/v1/auth/login/`;
const VERIFY_URL = `${origin}/api/v1/auth/otp/verify/`;
const RESEND_URL = `${origin}/api/v1/auth/otp/resend/`;
const SET_PASSWORD_URL = `${origin}/api/v1/auth/set-password/`;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => replace.mockReset());

const { login, code, newPassword } = messages.auth;
const codeSent = z.object({ code: z.string() });
const ACCESS = `header.${btoa(JSON.stringify({ exp: 1_900_000_000, role: "Réception" })).replace(/=+$/, "")}.signature`;

function challenge(id: string, resendIn: number) {
  return {
    password_change_required: true,
    challenge: id,
    phone: "+222****3680",
    expires_in: 300,
    resend_in: resendIn,
  };
}

function answerLoginWithCode(resendIn = 60) {
  server.use(http.post(LOGIN_URL, () => HttpResponse.json(challenge("challenge-1", resendIn))));
}

async function logInWithTemporaryPassword() {
  const user = userEvent.setup();
  render(
    <IntlProvider locale="ar" messages={messages} timeZone="Africa/Nouakchott">
      <LoginScreen />
    </IntlProvider>,
  );

  await user.type(screen.getByLabelText(login.phone.label), "31 00 36 80");
  await user.type(screen.getByLabelText(login.password.label), "temporary1");
  await user.click(screen.getByRole("button", { name: login.submit }));
  await screen.findByRole("heading", { name: code.title });

  return user;
}

describe("LoginScreen first login", () => {
  it("confirms the WhatsApp code, sets the user's own password and opens the dashboard", async () => {
    answerLoginWithCode();
    let sentPassword: unknown;
    server.use(
      http.post(VERIFY_URL, async ({ request }) => {
        const sent: unknown = await request.json();
        return codeSent.parse(sent).code === "123456"
          ? HttpResponse.json({ password_token: "token-1", expires_in: 600 })
          : HttpResponse.json({ code: ["الرمز غير صحيح."] }, { status: 400 });
      }),
      http.post(SET_PASSWORD_URL, async ({ request }) => {
        sentPassword = await request.json();
        return HttpResponse.json({ access: ACCESS });
      }),
    );
    const user = await logInWithTemporaryPassword();

    expect(screen.getByText("+222****3680")).toBeVisible();

    await user.type(screen.getByLabelText(code.label), "000000");
    await user.click(screen.getByRole("button", { name: code.submit }));
    expect(await screen.findByText("الرمز غير صحيح.")).toBeVisible();

    await user.clear(screen.getByLabelText(code.label));
    await user.type(screen.getByLabelText(code.label), "123456");
    await user.click(screen.getByRole("button", { name: code.submit }));
    await screen.findByRole("heading", { name: newPassword.title });

    await user.type(screen.getByLabelText(newPassword.label), "mine-2026");
    await user.type(screen.getByLabelText(newPassword.confirmLabel), "mine-2025");
    await user.click(screen.getByRole("button", { name: newPassword.submit }));
    expect(await screen.findByText(newPassword.errors.confirmMismatch)).toBeVisible();
    expect(sentPassword).toBeUndefined();

    await user.clear(screen.getByLabelText(newPassword.confirmLabel));
    await user.type(screen.getByLabelText(newPassword.confirmLabel), "mine-2026");
    await user.click(screen.getByRole("button", { name: newPassword.submit }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    expect(sentPassword).toEqual({ password_token: "token-1", new_password: "mine-2026" });
    expect(sessionStorage.getItem("the_rock.access")).toBe(ACCESS);
  });

  it("blocks a code that is not 6 digits before asking the server", async () => {
    answerLoginWithCode();
    const user = await logInWithTemporaryPassword();

    await user.type(screen.getByLabelText(code.label), "12a");
    await user.click(screen.getByRole("button", { name: code.submit }));

    expect(await screen.findByText(code.errors.codeInvalid)).toBeVisible();
  });

  it("shows the backend's reason for refusing the new password", async () => {
    answerLoginWithCode();
    server.use(
      http.post(VERIFY_URL, () =>
        HttpResponse.json({ password_token: "token-1", expires_in: 600 }),
      ),
      http.post(SET_PASSWORD_URL, () =>
        HttpResponse.json({ new_password: ["كلمة المرور قصيرة جدًا."] }, { status: 400 }),
      ),
    );
    const user = await logInWithTemporaryPassword();

    await user.type(screen.getByLabelText(code.label), "123456");
    await user.click(screen.getByRole("button", { name: code.submit }));
    await screen.findByRole("heading", { name: newPassword.title });
    await user.type(screen.getByLabelText(newPassword.label), "short");
    await user.type(screen.getByLabelText(newPassword.confirmLabel), "short");
    await user.click(screen.getByRole("button", { name: newPassword.submit }));

    expect(await screen.findByText("كلمة المرور قصيرة جدًا.")).toBeVisible();
    expect(replace).not.toHaveBeenCalled();
  });

  it("goes back to the login with a notice when the code step has expired", async () => {
    answerLoginWithCode();
    server.use(
      http.post(VERIFY_URL, () =>
        HttpResponse.json({ challenge: ["انتهت صلاحية التحقق."] }, { status: 400 }),
      ),
    );
    const user = await logInWithTemporaryPassword();

    await user.type(screen.getByLabelText(code.label), "123456");
    await user.click(screen.getByRole("button", { name: code.submit }));

    expect(await screen.findByRole("heading", { name: login.title })).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(login.errors.stepExpired);
  });

  it("waits before a new code can be asked for", async () => {
    answerLoginWithCode(60);
    await logInWithTemporaryPassword();

    const resend = screen.getByRole("button", { name: /إعادة الإرسال بعد/ });

    expect(resend).toBeDisabled();
    expect(resend).toHaveTextContent(/60|59/);
  });

  it("asks for a new code and confirms it with the new challenge", async () => {
    answerLoginWithCode(0);
    let verified: unknown;
    server.use(
      http.post(RESEND_URL, () => HttpResponse.json(challenge("challenge-2", 60))),
      http.post(VERIFY_URL, async ({ request }) => {
        verified = await request.json();
        return HttpResponse.json({ password_token: "token-1", expires_in: 600 });
      }),
    );
    const user = await logInWithTemporaryPassword();

    await user.click(screen.getByRole("button", { name: code.resend }));
    expect(await screen.findByRole("button", { name: /إعادة الإرسال بعد/ })).toBeDisabled();

    await user.type(screen.getByLabelText(code.label), "123456");
    await user.click(screen.getByRole("button", { name: code.submit }));
    await screen.findByRole("heading", { name: newPassword.title });

    expect(verified).toEqual({ challenge: "challenge-2", code: "123456" });
  });

  it("says when too many codes were asked for", async () => {
    answerLoginWithCode(0);
    server.use(
      http.post(RESEND_URL, () => HttpResponse.json({ detail: "Wait." }, { status: 429 })),
    );
    const user = await logInWithTemporaryPassword();

    await user.click(screen.getByRole("button", { name: code.resend }));

    expect(await screen.findByRole("alert")).toHaveTextContent(login.errors.tooManyCodes);
  });

  it("goes back to the login form on demand", async () => {
    answerLoginWithCode();
    const user = await logInWithTemporaryPassword();

    await user.click(screen.getByRole("button", { name: code.back }));

    expect(screen.getByRole("heading", { name: login.title })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
