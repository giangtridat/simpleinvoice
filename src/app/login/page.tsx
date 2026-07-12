import { LoginForm } from "@/components/organisms/login-form";
import { AuthLayout } from "@/components/templates/auth-layout";

export default function LoginPage() {
  return (
    <AuthLayout
      title="Sign in to SimpleInvoice"
      subtitle="Use your 101 Digital sandbox credentials."
    >
      <LoginForm />
    </AuthLayout>
  );
}
