"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { login } from "./actions";

// The password is checked on the server (login action); on success it sets the session cookie and redirects.
export default function LoginForm() {
  const [state, formAction, busy] = useActionState(login, null);
  const error = state?.error ?? null;
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="card mt-6 space-y-5 sm:p-8">
      <div>
        <label htmlFor="email" className="label">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          required
          autoComplete="username"
          defaultValue={state?.email} // the form resets after each try; keep the email typed
          aria-describedby={error ? "login-error" : undefined}
          className="field"
        />
      </div>

      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            aria-describedby={error ? "login-error" : undefined}
            className="field pr-14"
          />
          {/* Show / hide toggle: a real button with a clear label and pressed state */}
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute top-0 right-0 grid h-11 w-12 cursor-pointer place-items-center rounded-r-control text-muted hover:text-brand-800"
          >
            <Icon name={showPassword ? "eyeOff" : "eye"} className="h-5 w-5" />
          </button>
        </div>
      </div>

      {error && (
        <p id="login-error" role="alert" className="flex items-start gap-2 rounded-control bg-danger-tint p-3 text-sm font-medium text-danger">
          <Icon name="alert" className="mt-0.5 h-4 w-4" />
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
        {busy && <Icon name="spinner" className="h-5 w-5 animate-spin" />}
        {busy ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
