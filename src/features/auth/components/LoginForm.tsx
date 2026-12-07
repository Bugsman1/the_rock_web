import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { Controller, useForm } from "react-hook-form";
import { Checkbox } from "@/components/ui/Checkbox";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { PasswordField } from "@/components/ui/PasswordField";
import { TextField } from "@/components/ui/TextField";
import type { CodeChallenge } from "@/lib/api/auth";
import { Link, useReplace } from "@/i18n/navigation";
import { PHONE_PLACEHOLDER, sanitizePhone } from "@/lib/phone";
import { DASHBOARD_HREF } from "@/lib/routes";
import { signIn } from "../signIn";
import type { SignInFailure } from "../signIn";
import { createLoginSchema } from "../schemas/loginSchema";
import type { LoginValues } from "../schemas/loginSchema";
import { AuthAlert, AuthCard, AuthSubmit } from "./AuthCard";

const FORGOT_PASSWORD_PATH = "/forgot-password";

export function LoginForm({
  notice,
  onCodeSent,
}: {
  notice?: SignInFailure;
  onCodeSent: (code: CodeChallenge, rememberMe: boolean) => void;
}) {
  const t = useTranslations("auth.login");
  const common = useTranslations("common");
  const replace = useReplace();
  const [failure, setFailure] = useState<SignInFailure | undefined>(notice);
  const [signedIn, setSignedIn] = useState(false);

  const schema = useMemo(
    () =>
      createLoginSchema({
        phoneRequired: t("errors.phoneRequired"),
        phoneInvalid: t("errors.phoneInvalid"),
        passwordRequired: t("errors.passwordRequired"),
      }),
    [t],
  );

  const { control, register, handleSubmit, formState } = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { phone: "", password: "", rememberMe: false },
  });

  async function onSubmit(values: LoginValues) {
    setFailure(undefined);

    const result = await signIn(values);

    if (result.kind === "signedIn") {
      setSignedIn(true);
      replace(DASHBOARD_HREF);
    } else if (result.kind === "codeSent") {
      onCodeSent(result.code, values.rememberMe);
    } else {
      setFailure(result.reason);
    }
  }

  return (
    <AuthCard title={t("title")} subtitle={t("subtitle")} onSubmit={handleSubmit(onSubmit)}>
      <Controller
        control={control}
        name="phone"
        render={({ field }) => (
          <TextField
            id="phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            autoComplete="tel"
            icon="user"
            label={t("phone.label")}
            placeholder={PHONE_PLACEHOLDER}
            error={formState.errors.phone?.message}
            {...field}
            onChange={(event) => field.onChange(sanitizePhone(event.target.value))}
          />
        )}
      />

      <PasswordField
        id="password"
        autoComplete="current-password"
        label={t("password.label")}
        placeholder={t("password.placeholder")}
        showLabel={common("showPassword")}
        hideLabel={common("hidePassword")}
        error={formState.errors.password?.message}
        labelAction={
          <Link
            href={FORGOT_PASSWORD_PATH}
            className="text-brand-700 hover:text-brand-800 text-[14px] font-medium"
          >
            {t("password.forgot")}
          </Link>
        }
        {...register("password")}
      />

      <Checkbox id="rememberMe" label={t("rememberMe")} {...register("rememberMe")} />

      <AuthAlert message={failure === undefined ? undefined : t(`errors.${failure}`)} />

      <AuthSubmit
        busy={formState.isSubmitting || signedIn}
        label={t("submit")}
        busyLabel={t("submitting")}
      />

      <p className="text-ink-label text-center text-[15px] font-semibold">{t("contactAdmin")}</p>

      <LanguageSwitcher label={common("language")} />
    </AuthCard>
  );
}
