import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { v3FontVariables } from "@/lib/v3-fonts";

export default function LoginPage() {
  return (
    <div className={v3FontVariables}>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
