import { useState } from "react";
import { ConnectionBanner } from "@/components/ui/ConnectionBanner";
import type { CodeChallenge } from "@/lib/api/auth";
import type { SignInFailure } from "../signIn";
import { BrandPanel } from "./BrandPanel";
import { CodeForm, NewPasswordForm } from "./FirstLoginForms";
import { LoginForm } from "./LoginForm";

const SECOND_MS = 1000;

type Step =
  | { kind: "login"; notice?: SignInFailure }
  | { kind: "code"; code: CodeChallenge; resendAt: number; rememberMe: boolean }
  | { kind: "password"; passwordToken: string; rememberMe: boolean };

function codeStep(code: CodeChallenge, rememberMe: boolean): Step {
  return { kind: "code", code, resendAt: Date.now() + code.resendIn * SECOND_MS, rememberMe };
}

function LoginSteps() {
  const [step, setStep] = useState<Step>({ kind: "login" });

  function restart(notice?: SignInFailure) {
    setStep({ kind: "login", notice });
  }

  if (step.kind === "code") {
    return (
      <CodeForm
        code={step.code}
        resendAt={step.resendAt}
        onVerified={(passwordToken) =>
          setStep({ kind: "password", passwordToken, rememberMe: step.rememberMe })
        }
        onResent={(code) => setStep(codeStep(code, step.rememberMe))}
        onRestart={restart}
      />
    );
  }

  if (step.kind === "password") {
    return (
      <NewPasswordForm
        passwordToken={step.passwordToken}
        rememberMe={step.rememberMe}
        onRestart={restart}
      />
    );
  }

  return (
    <LoginForm
      notice={step.notice}
      onCodeSent={(code, rememberMe) => setStep(codeStep(code, rememberMe))}
    />
  );
}

export function LoginScreen() {
  return (
    <div className="bg-surface-page flex min-h-screen flex-col">
      <ConnectionBanner />
      <div className="flex flex-1 flex-row flex-wrap">
        <BrandPanel />
        <div className="flex min-w-0 shrink grow-[999] basis-120 items-center justify-center px-5 py-12">
          <LoginSteps />
        </div>
      </div>
    </div>
  );
}
