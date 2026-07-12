import { Alert } from "@/components/atoms/alert";
import { LoginForm } from "@/components/organisms/login-form";
import { AuthLayout } from "@/components/templates/auth-layout";
import { ERROR_CODES, getErrorMessage } from "@/constants/message-constants";

/**
 * Login page. When a session expires mid-use, the global handler redirects here
 * with `?reason=session_expired`; we show a banner so the user knows WHY they are
 * back on login (the copy comes from the message registry, kept generic).
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const sessionExpired = reason === "session_expired";

  return (
    <AuthLayout
      title="Sign in to SimpleInvoice"
      subtitle="Use your 101 Digital sandbox credentials."
    >
      {sessionExpired ? (
        <div className="mb-4">
          <Alert>{getErrorMessage(ERROR_CODES.SESSION_EXPIRED)}</Alert>
        </div>
      ) : null}
      <LoginForm />
    </AuthLayout>
  );
}
