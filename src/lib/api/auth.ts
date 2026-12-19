import { z } from "zod";
import { apiClient, backendFieldErrors } from "./client";
import {
  connectedFetch,
  reportBackendAnswer,
  reportConnectionFailure,
  reportResponse,
} from "./connection";

const LOGIN_PATH = "/api/v1/auth/login/";
const VERIFY_CODE_PATH = "/api/v1/auth/otp/verify/";
const RESEND_CODE_PATH = "/api/v1/auth/otp/resend/";
const SET_PASSWORD_PATH = "/api/v1/auth/set-password/";

const TOO_MANY_REQUESTS = 429;
const WHATSAPP_DOWN = 503;
const STEP_FIELDS = ["challenge", "password_token"] as const;

const accessSchema = z.object({ access: z.string().min(1) });

const challengeSchema = z.object({
  password_change_required: z.literal(true),
  challenge: z.string().min(1),
  phone: z.string(),
  resend_in: z.number().int().nonnegative(),
});

const passwordTokenSchema = z.object({ password_token: z.string().min(1) });

export type CodeChallenge = { challenge: string; maskedPhone: string; resendIn: number };

export type AuthFailure =
  "invalidCredentials" | "unavailable" | "codeNotSent" | "tooManyCodes" | "stepExpired";

type Failed = { kind: "failed"; reason: AuthFailure };

type Session = { kind: "session"; access: string };

type CodeSent = { kind: "codeSent"; code: CodeChallenge };

type BackendAnswer = { status: number; ok: boolean; body: unknown };

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

async function postJson(path: string, body: object): Promise<BackendAnswer | undefined> {
  try {
    const response = await connectedFetch(new URL(path, window.location.origin), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Language": document.documentElement.lang,
      },
      body: JSON.stringify(body),
    });
    const answer = await readJson(response);

    if (answer === undefined) {
      reportResponse(response.status);
    } else {
      reportBackendAnswer();
    }

    return { status: response.status, ok: response.ok, body: answer };
  } catch {
    reportConnectionFailure();
    return undefined;
  }
}

function failureOf(answer: BackendAnswer | undefined): AuthFailure {
  if (answer === undefined) {
    return "unavailable";
  }

  if (answer.status === TOO_MANY_REQUESTS) {
    return "tooManyCodes";
  }

  if (answer.status === WHATSAPP_DOWN && answer.body !== undefined) {
    return "codeNotSent";
  }

  const errors = backendFieldErrors(answer.body);

  if (STEP_FIELDS.some((field) => errors[field] !== undefined)) {
    return "stepExpired";
  }

  return answer.status >= 500 ? "unavailable" : "invalidCredentials";
}

function codeSentFrom(body: unknown): CodeSent | undefined {
  const parsed = challengeSchema.safeParse(body);

  return parsed.success
    ? {
        kind: "codeSent",
        code: {
          challenge: parsed.data.challenge,
          maskedPhone: parsed.data.phone,
          resendIn: parsed.data.resend_in,
        },
      }
    : undefined;
}

function sessionFrom(body: unknown): Session | undefined {
  const parsed = accessSchema.safeParse(body);

  return parsed.success ? { kind: "session", access: parsed.data.access } : undefined;
}

function unavailableUnlessFailed(answer: BackendAnswer | undefined): Failed {
  return {
    kind: "failed",
    reason: answer?.ok === true ? "unavailable" : failureOf(answer),
  };
}

export async function requestTokens(credentials: {
  phone: string;
  password: string;
}): Promise<Session | CodeSent | Failed> {
  const answer = await postJson(LOGIN_PATH, credentials);
  const success =
    answer?.ok === true ? (sessionFrom(answer.body) ?? codeSentFrom(answer.body)) : undefined;

  return success ?? unavailableUnlessFailed(answer);
}

export async function resendCode(challenge: string): Promise<CodeSent | Failed> {
  const answer = await postJson(RESEND_CODE_PATH, { challenge });
  const success = answer?.ok === true ? codeSentFrom(answer.body) : undefined;

  return success ?? unavailableUnlessFailed(answer);
}

type Refused = { kind: "refused"; message: string };

function refusedOn(field: string, answer: BackendAnswer | undefined): Refused | undefined {
  const message = answer?.status === 400 ? backendFieldErrors(answer.body)[field] : undefined;

  return message === undefined ? undefined : { kind: "refused", message };
}

export async function verifyCode(
  challenge: string,
  code: string,
): Promise<{ kind: "passwordToken"; token: string } | Refused | Failed> {
  const answer = await postJson(VERIFY_CODE_PATH, { challenge, code });
  const parsed = answer?.ok === true ? passwordTokenSchema.safeParse(answer.body) : undefined;

  if (parsed?.success === true) {
    return { kind: "passwordToken", token: parsed.data.password_token };
  }

  return refusedOn("code", answer) ?? unavailableUnlessFailed(answer);
}

export async function setOwnPassword(
  passwordToken: string,
  newPassword: string,
): Promise<Session | Refused | Failed> {
  const answer = await postJson(SET_PASSWORD_PATH, {
    password_token: passwordToken,
    new_password: newPassword,
  });
  const success = answer?.ok === true ? sessionFrom(answer.body) : undefined;

  return success ?? refusedOn("new_password", answer) ?? unavailableUnlessFailed(answer);
}

export async function endServerSession(): Promise<void> {
  await apiClient.POST("/api/v1/auth/logout/");
}
