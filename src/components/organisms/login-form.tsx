"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert } from "@/components/atoms/alert";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { APP_ROUTES } from "@/constants/app-constants";
import {
  hasNoErrors,
  validateLoginInput,
  type FieldErrors,
  type LoginInput,
} from "@/helpers/validation";
import { parseBffError } from "@/libs/api-handler";
import { useLoginMutation } from "@/page-actions/auth-actions";

/** Focus the first field with an error (a11y: WCAG 3.3.1 error identification). */
function focusFirstError(errors: FieldErrors<keyof LoginInput>) {
  const firstInvalidId = errors.username ? "username" : errors.password ? "password" : null;
  if (firstInvalidId) document.getElementById(firstInvalidId)?.focus();
}

/** Login form: client validation (UX) + BFF submit. The server re-validates. */
export function LoginForm() {
  const router = useRouter();
  const loginMutation = useLoginMutation();

  const [values, setValues] = useState<LoginInput>({ username: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<keyof LoginInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // Stays true from a successful submit through the navigation, so the button
  // can't re-enable for a frame and allow a duplicate submit.
  const [isRedirecting, setIsRedirecting] = useState(false);

  function updateField(field: keyof LoginInput, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const errors = validateLoginInput(values);
    setFieldErrors(errors);
    if (!hasNoErrors(errors)) {
      focusFirstError(errors);
      return;
    }

    try {
      await loginMutation.mutateAsync(values);
      setIsRedirecting(true);
      router.replace(APP_ROUTES.INVOICE_LIST);
    } catch (error) {
      const parsed = parseBffError(error);
      if (parsed.fields) {
        setFieldErrors(parsed.fields);
        focusFirstError(parsed.fields);
      }
      setFormError(parsed.message);
    }
  }

  const isSubmitting = loginMutation.isPending || isRedirecting;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {formError ? <Alert>{formError}</Alert> : null}

      <FormField
        id="username"
        label="Username"
        type="text"
        autoComplete="username"
        required
        value={values.username}
        error={fieldErrors.username}
        onChange={(event) => updateField("username", event.target.value)}
      />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={values.password}
        error={fieldErrors.password}
        onChange={(event) => updateField("password", event.target.value)}
      />

      <Button type="submit" fullWidth isLoading={isSubmitting} loadingText="Please wait…">
        Sign in
      </Button>
    </form>
  );
}
