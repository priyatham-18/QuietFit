import { api, ApiError, saveSession, type LoginResult } from "./api";
import { brand, icon } from "./ui";

export function showLogin(register = false) {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `<main class="auth-shell">
    <aside class="auth-visual">${brand()}<div>
      <h2>Your next session<br><span>starts here.</span></h2>
      <p>Check gym capacity, choose your workout and keep your training history together.</p>
    </div></aside>
    <section class="auth-content"><div class="auth-box">
      <a class="backtop" href="#home">← Back to home</a>
      <h1>${register ? "Create your account." : "Welcome back."}</h1>
      <p>${register ? "Save your workouts, meals and measurements." : "Sign in to view your dashboard and recent activity."}</p>
      <form id="authForm" class="auth-fields">
        ${register ? '<label class="field">Full name<input name="name" id="name" type="text" autocomplete="name" required maxlength="100" placeholder="Your name"></label>' : ""}
        <label class="field">Email address<input id="email" name="email" type="email" autocapitalize="none" spellcheck="false" autocomplete="email" required placeholder="you@example.com"></label>
        <label class="field">Password<div class="password-field"><input id="password" name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" required placeholder="Enter your password"><button id="passwordToggle" class="password-toggle" type="button" aria-label="Show password">${icon("eye")}</button></div></label>
        <button class="btn btn-primary" type="submit" id="authButton">${register ? "Create account" : "Sign in"}</button>
        <p class="auth-message" id="authMessage" role="status" aria-live="polite"></p>
      </form>
      <div class="auth-switch">${register ? "Already have an account? <a href='#signin'>Sign in</a>" : "New to QuietFit? <a href='#register'>Create an account</a>"}</div>
    </div></section>
  </main>`;
  const form = document.querySelector<HTMLFormElement>("#authForm")!;
  const button = document.querySelector<HTMLButtonElement>("#authButton")!;
  const message = document.querySelector<HTMLParagraphElement>("#authMessage")!;
  const password = document.querySelector<HTMLInputElement>("#password")!;
  const toggle = document.querySelector<HTMLButtonElement>("#passwordToggle")!;
  toggle.addEventListener("click", () => {
    const showing = password.type === "text";
    password.type = showing ? "password" : "text";
    toggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    toggle.classList.toggle("revealed", !showing);
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const fields = new FormData(form);
    const name = String(fields.get("name") || "").trim();
    const email = String(fields.get("email") || "").trim();
    const password = String(fields.get("password") || "");
    if (!email || !password || (register && !name)) {
      message.textContent = "Please fill in all required fields.";
      return;
    }
    button.disabled = true;
    button.textContent = register ? "Creating account…" : "Signing in…";
    message.textContent = "";
    let registered = false;
    try {
      let result: LoginResult | undefined;
      if (register) {
        const response = await api<Partial<LoginResult>>("/users/register", {
          method: "POST", body: JSON.stringify({ name, email, password, role: "member" }),
        });
        registered = true;
        if (response.token && response.user) result = response as LoginResult;
      }
      if (!result) result = await api<LoginResult>("/users/login", {
        method: "POST", body: JSON.stringify({ email, password }),
      });
      if (!result.token || !result.user) throw new Error("The server did not return a valid session.");
      saveSession(result);
      window.location.hash = "dashboard";
    } catch (error) {
      message.textContent = registered
        ? "Account created, but automatic sign-in failed. Please sign in using your new account."
        : error instanceof ApiError && error.status >= 500
          ? "QuietFit is temporarily unavailable. Please try again shortly."
          : error instanceof Error ? error.message : "Unable to connect to QuietFit.";
      if (registered) {
        button.textContent = "Sign in";
        button.disabled = false;
        button.type = "button";
        button.addEventListener("click", () => { window.location.hash = "signin"; }, { once: true });
        return;
      }
      button.disabled = false;
      button.textContent = register ? "Create account" : "Sign in";
    }
  });
}
