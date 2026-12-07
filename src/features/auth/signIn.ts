import { requestTokens, setOwnPassword } from "@/lib/api/auth";
import type { AuthFailure, CodeChallenge } from "@/lib/api/auth";
import { saveSession } from "@/lib/api/session";
import { decodeJwtPayload } from "@/lib/jwt";
import { phoneToApi } from "@/lib/phone";
import type { LoginValues } from "./schemas/loginSchema";

export type SignInFailure = AuthFailure | "noAccess";

type SignedIn = { kind: "signedIn" };

type Failed = { kind: "failed"; reason: SignInFailure };

function startSession(access: string, rememberMe: boolean): SignedIn | Failed {
  const role = decodeJwtPayload(access)?.role;

  if (typeof role !== "string" || role === "") {
    return { kind: "failed", reason: "noAccess" };
  }

  saveSession(access, rememberMe);

  return { kind: "signedIn" };
}

export async function signIn({
  phone,
  password,
  rememberMe,
}: LoginValues): Promise<SignedIn | Failed | { kind: "codeSent"; code: CodeChallenge }> {
  const result = await requestTokens({ phone: phoneToApi(phone), password });

  return result.kind === "session" ? startSession(result.access, rememberMe) : result;
}

export async function setPasswordAndSignIn(
  passwordToken: string,
  newPassword: string,
  rememberMe: boolean,
): Promise<SignedIn | Failed | { kind: "refused"; message: string }> {
  const result = await setOwnPassword(passwordToken, newPassword);

  return result.kind === "session" ? startSession(result.access, rememberMe) : result;
}
