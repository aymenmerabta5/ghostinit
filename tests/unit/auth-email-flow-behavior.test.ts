import { describe, expect, test } from "bun:test";
import { authFeatureHarness } from "../helpers/auth-feature-harness.js";
import { deferred } from "../helpers/generated-form-harness.js";

type IdentityResult = { error: object | null; data?: unknown };
type EmailFlowKind = "magic-link" | "verify-email";

function emailFlowHarness(kind: EmailFlowKind = "magic-link") {
  const destinations: string[] = [];
  const calls: Array<{ operation: string; input: unknown }> = [];
  const pending: Array<ReturnType<typeof deferred<IdentityResult>>> = [];
  const enqueue = (operation: string, input: unknown) => {
    calls.push({ operation, input });
    const request = deferred<IdentityResult>();
    pending.push(request);
    return request.promise;
  };
  const ui = authFeatureHarness("next", ["useEmailFlowForm"], {
    useRouter: () => ({ push: (path: string) => destinations.push(path) }),
    createTotpSchema: () => ({}),
    identityClient: {
      requestMagicLink: (input: unknown) => enqueue("requestMagicLink", input),
      requestEmailVerification: (input: unknown) => enqueue("requestEmailVerification", input),
      signInWithEmailOtp: (input: unknown) => enqueue("signInWithEmailOtp", input),
      verifyEmailOtp: (input: unknown) => enqueue("verifyEmailOtp", input),
      signOut: async () => ({ error: null }),
    },
  });
  const render = () =>
    ui.render("useEmailFlowForm", kind) as {
      email: string | null;
      error: string | null;
      sendCount: number;
      resend(): Promise<void>;
      changeEmail(): void;
    };
  const requestCode = async () => {
    render();
    const requestForm = ui.forms[0]!;
    requestForm.values = { email: "actor@example.test" };
    const requesting = requestForm.handleSubmit();
    pending.at(-1)!.resolve({ error: null });
    await requesting;
    expect(render().email).toBe("actor@example.test");
  };
  return { ui, render, requestCode, calls, destinations, pending };
}

describe("useEmailFlowForm", () => {
  test("request step moves to the code step and an invalid code keeps it with an error", async () => {
    const flow = emailFlowHarness();
    expect(flow.render().email).toBeNull();
    await flow.requestCode();
    expect(flow.render().sendCount).toBe(1);

    const codeForm = flow.ui.forms[1]!;
    codeForm.values = { code: "123456" };
    const verifying = codeForm.handleSubmit();
    flow.pending[1]!.resolve({ error: { message: "invalid" } });
    await verifying;

    const state = flow.render();
    expect(state.error).toBe("emailFlow.codeError");
    expect(state.email).toBe("actor@example.test");
    expect(flow.destinations).toEqual([]);
    expect(codeForm.resets).toBe(0);
    expect(flow.calls).toEqual([
      {
        operation: "requestMagicLink",
        input: { email: "actor@example.test", callbackURL: "/dashboard" },
      },
      {
        operation: "signInWithEmailOtp",
        input: { email: "actor@example.test", otp: "123456" },
      },
    ]);
  });

  for (const kind of ["magic-link", "verify-email"] as const) {
    test(`${kind} verifies with the right mutation, navigates, and resends`, async () => {
      const flow = emailFlowHarness(kind);
      await flow.requestCode();

      const codeForm = flow.ui.forms[1]!;
      codeForm.values = { code: "654321" };
      const verifying = codeForm.handleSubmit();
      flow.pending[1]!.resolve({ error: null, data: { user: { twoFactorEnabled: false } } });
      await verifying;

      expect(flow.destinations).toEqual(["/dashboard"]);
      expect(flow.calls.map(({ operation }) => operation)).toEqual([
        kind === "magic-link" ? "requestMagicLink" : "requestEmailVerification",
        kind === "magic-link" ? "signInWithEmailOtp" : "verifyEmailOtp",
      ]);

      const resending = flow.render().resend();
      flow.pending[2]!.resolve({ error: null });
      await resending;
      expect(flow.render().sendCount).toBe(2);
      expect(flow.calls[2]!.operation).toBe(
        kind === "magic-link" ? "requestMagicLink" : "requestEmailVerification",
      );
    });
  }

  test("change email returns to the request step and clears the code form", async () => {
    const flow = emailFlowHarness();
    await flow.requestCode();
    const codeForm = flow.ui.forms[1]!;
    codeForm.values = { code: "123456" };

    flow.render().changeEmail();

    const state = flow.render();
    expect(state.email).toBeNull();
    expect(state.error).toBeNull();
    expect(state.sendCount).toBe(0);
    expect(codeForm.resets).toBe(1);
  });

  test("a stale in-flight verify cannot navigate or report after change email", async () => {
    const flow = emailFlowHarness();
    await flow.requestCode();
    const codeForm = flow.ui.forms[1]!;
    codeForm.values = { code: "123456" };
    const verifying = codeForm.handleSubmit();
    flow.render().changeEmail();
    expect(flow.render().email).toBeNull();
    flow.pending[1]!.resolve({ error: null, data: { user: { twoFactorEnabled: false } } });
    await verifying;
    expect(flow.destinations).toEqual([]);
    expect(flow.render().error).toBeNull();

    await flow.requestCode();
    codeForm.values = { code: "999999" };
    const secondVerifying = codeForm.handleSubmit();
    flow.render().changeEmail();
    flow.pending[3]!.resolve({ error: { message: "late failure" } });
    await secondVerifying;
    expect(flow.render().error).toBeNull();
    expect(flow.destinations).toEqual([]);
  });
});
