import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { v3FontVariables } from "@/lib/v3-fonts";

export default function ForgotPasswordPage() {
  return (
    <div className={v3FontVariables}>
      <Suspense fallback={null}>
        <ForgotPasswordForm />
      </Suspense>
    </div>
  );
}
