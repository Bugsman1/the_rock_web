import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { PasswordField } from "@/components/ui/PasswordField";
import { TextField } from "@/components/ui/TextField";
import { resendCode, verifyCode } from "@/lib/api/auth";
import type { AuthFailure, CodeChallenge } from "@/lib/api/auth";
import { useReplace } from "@/i18n/navigation";
import { DASHBOARD_HREF } from "@/lib/routes";
import { setPasswordAndSignIn } from "../signIn";
import type { SignInFailure } from "../signIn";
import { createCodeSchema, createNewPasswordSchema } from "../schemas/loginSchema";
import type { CodeValues, NewPasswordValues } from "../schemas/loginSchema";
import { AuthAlert, AuthCard, AuthSubmit } from "./AuthCard";

const SECOND_MS = 1000;

function useSecondsUntil(deadline: number): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => window.clearInterval(timer);
  }, []);

  return Math.max(0, Math.ceil((deadline - now) / SECOND_MS));
}

export function CodeForm({
  code,
  resendAt,
  onVerified,
  onResent,
  onRestart,
}: {
  code: CodeChallenge;
  resendAt: number;
  onVerified: (passwordToken: string) => void;
  onResent: (code: CodeChallenge) => void;
  onRestart: (notice?: SignInFailure) => void;
}) {
  const t = useTranslations("auth");
  const [failure, setFailure] = useState<AuthFailure>();
  const [resending, setResending] = useState(false);
  const secondsLeft = useSecondsUntil(resendAt);

  const schema = useMemo(
    () =>
      createCodeSchema({
        codeRequired: t("code.errors.codeRequired"),
        codeInvalid: t("code.errors.codeInvalid"),
      }),
    [t],
  );

  const { register, handleSubmit, formState, setError } = useForm<CodeValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { code: "" },
  });

  function fail(reason: AuthFailure) {
    if (reason === "stepExpired") {
      onRestart(reason);
    } else {
      setFailure(reason);
    }
  }

  async function onSubmit({ code: typed }: CodeValues) {
    setFailure(undefined);

    const result = await verifyCode(code.challenge, typed);

    if (result.kind === "passwordToken") {
      onVerified(result.token);
    } else if (result.kind === "refused") {
      setError("code", { message: result.message });
    } else {
      fail(result.reason);
    }
  }

  async function resend() {
    setFailure(undefined);
    setResending(true);

    const result = await resendCode(code.challenge);

    setResending(false);

    if (result.kind === "codeSent") {
      onResent(result.code);
    } else {
      fail(result.reason);
    }
  }

  return (
    <AuthCard
      title={t("code.title")}
      subtitle={t.rich("code.sentTo", {
        phone: () => <span dir="ltr">{code.maskedPhone}</span>,
      })}
      onSubmit={handleSubmit(onSubmit)}
    >
      <TextField
        id="code"
        type="text"
        inputMode="numeric"
        dir="ltr"
        autoComplete="one-time-code"
        maxLength={6}
        label={t("code.label")}
        error={formState.errors.code?.message}
        {...register("code")}
      />

      <AuthAlert message={failure === undefined ? undefined : t(`login.errors.${failure}`)} />

      <AuthSubmit
        busy={formState.isSubmitting}
        label={t("code.submit")}
        busyLabel={t("code.submitting")}
      />

      <Button
        variant="secondary"
        disabled={secondsLeft > 0 || resending || formState.isSubmitting}
        onClick={resend}
      >
        {secondsLeft > 0 ? t("code.resendIn", { seconds: secondsLeft }) : t("code.resend")}
      </Button>

      <button
        type="button"
        onClick={() => onRestart()}
        className="text-brand-700 hover:text-brand-800 cursor-pointer text-[14px] font-medium"
      >
        {t("code.back")}
      </button>
    </AuthCard>
  );
}

export function NewPasswordForm({
  passwordToken,
  rememberMe,
  onRestart,
}: {
  passwordToken: string;
  rememberMe: boolean;
  onRestart: (notice?: SignInFailure) => void;
}) {
  const t = useTranslations("auth");
  const common = useTranslations("common");
  const replace = useReplace();
  const [failure, setFailure] = useState<SignInFailure>();
  const [signedIn, setSignedIn] = useState(false);

  const schema = useMemo(
    () =>
      createNewPasswordSchema({
        passwordRequired: t("login.errors.passwordRequired"),
        confirmMismatch: t("newPassword.errors.confirmMismatch"),
      }),
    [t],
  );

  const { register, handleSubmit, formState, setError } = useForm<NewPasswordValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  async function onSubmit({ newPassword }: NewPasswordValues) {
    setFailure(undefined);

    const result = await setPasswordAndSignIn(passwordToken, newPassword, rememberMe);

    if (result.kind === "signedIn") {
      setSignedIn(true);
      replace(DASHBOARD_HREF);
    } else if (result.kind === "refused") {
      setError("newPassword", { message: result.message });
    } else if (result.reason === "stepExpired") {
      onRestart(result.reason);
    } else {
      setFailure(result.reason);
    }
  }

  return (
    <AuthCard title={t("newPassword.title")} onSubmit={handleSubmit(onSubmit)}>
      <PasswordField
        id="new-password"
        autoComplete="new-password"
        label={t("newPassword.label")}
        showLabel={common("showPassword")}
        hideLabel={common("hidePassword")}
        error={formState.errors.newPassword?.message}
        {...register("newPassword")}
      />

      <PasswordField
        id="confirm-password"
        autoComplete="new-password"
        label={t("newPassword.confirmLabel")}
        showLabel={common("showPassword")}
        hideLabel={common("hidePassword")}
        error={formState.errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />

      <AuthAlert message={failure === undefined ? undefined : t(`login.errors.${failure}`)} />

      <AuthSubmit
        busy={formState.isSubmitting || signedIn}
        label={t("newPassword.submit")}
        busyLabel={t("login.submitting")}
      />
    </AuthCard>
  );
}
