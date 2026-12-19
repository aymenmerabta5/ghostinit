import { file, type TemplateFile } from "../../../shared.js";
import type { DesktopMode } from "../model.js";
import { desktopAdminCreateSource } from "./admin-users.js";
import { nativeI18nImportPath, nativeI18nTemplate } from "../../fragments/native-i18n.js";

function boundary(source: string, marker: string, label: string, from = 0): number {
  const index = source.indexOf(marker, from);
  if (index < 0) throw new Error(`Desktop admin create extraction could not find ${label}`);
  return index;
}

function replaceRequired(
  source: string,
  search: string | RegExp,
  replacement: string,
  label: string,
): string {
  const next = source.replace(search, replacement);
  if (next === source)
    throw new Error(`Desktop admin create extraction could not replace ${label}`);
  return next;
}

export function desktopAdminCreateFeatureFiles(
  root: string,
  mode: DesktopMode,
  hasI18n: boolean,
): TemplateFile[] {
  const i18n = nativeI18nTemplate(hasI18n, "adminUsers", nativeI18nImportPath("desktop", mode));
  let source = desktopAdminCreateSource(false, mode, hasI18n);
  const setupStart = boundary(source, "  const session = useQuery(", "the create setup start");
  const setupEnd = boundary(source, "  if (authPending)", "the create setup end", setupStart);
  let setup = source.slice(setupStart, setupEnd);
  setup = replaceRequired(
    setup,
    "  const session = useQuery(desktopQueryOptions.me());\n  const authPending = session.isPending;\n  const userRole = session.data?.user?.banned ? null : session.data?.user?.role;",
    "  const identity = useAdminIdentity();\n  const authPending = identity.isPending;\n  const userRole = identity.role;",
    "the create identity setup",
  );
  setup = replaceRequired(
    setup,
    "const createUser = useMutation(orpc.adminUsers.create.mutationOptions());",
    "const createUser = useCreateAdminUserMutation();",
    "the create user mutation",
  );
  setup = replaceRequired(
    setup,
    "const form = useForm({",
    "const form = useAppForm({",
    "the create form",
  );
  const schemaStart = boundary(setup, "  const createUserSchema =", "the create schema start");
  const schemaEnd = boundary(setup, "\n", "the create schema end", schemaStart);
  const schema = setup.slice(schemaStart, schemaEnd);
  const schemaAssignment = schema.indexOf("= ");
  if (schemaAssignment < 0)
    throw new Error("Desktop admin create extraction found no schema assignment");
  if (!schema.trimEnd().endsWith(";"))
    throw new Error("Desktop admin create extraction found an unterminated schema assignment");
  let schemaExpression = schema.slice(schemaAssignment + 2).replace(/;$/, "");
  const messages = {
    nameRequired: i18n.value("validation.nameRequired", "Name required"),
    emailInvalid: i18n.value("validation.emailInvalid", "Enter a valid email"),
    passwordTooShort: i18n.value(
      "validation.passwordTooShort",
      "Password must be at least 8 characters",
    ),
    passwordTooLong: i18n.value(
      "validation.passwordTooLong",
      "Password must be 128 characters or fewer",
    ),
  };
  for (const [key, value] of Object.entries(messages)) {
    if (!schemaExpression.includes(value))
      throw new Error(
        `Desktop admin create extraction could not find the ${key} validation message`,
      );
    schemaExpression = schemaExpression.replaceAll(value, `messages.${key}`);
  }
  setup =
    setup.slice(0, schemaStart) +
    `  const messages = { ${Object.entries(messages)
      .map(([key, value]) => `${key}: ${value}`)
      .join(
        ", ",
      )} };\n  const createUserSchema = adminCreateSchema(messages);\n  const fieldValidators = adminFieldValidators(messages);` +
    setup.slice(schemaEnd);
  source =
    source.slice(0, setupStart) +
    "  const { authPending, userRole, form, roleItems, error, fieldValidators } = state;\n" +
    source.slice(setupEnd);
  source = replaceRequired(
    source,
    /^import.*(?:@tanstack\/react-query|@tanstack\/react-form|desktopQueryOptions|from "zod").*;\n/gm,
    "",
    "the create data imports",
  );
  source = replaceRequired(
    source,
    "import { createFileRoute, Link, useRouter }",
    "import { Link }",
    "the create router import",
  );
  source = replaceRequired(
    source,
    /export const Route = createFileRoute\([^]*?\}\);\n\n/,
    "",
    "the create route export",
  );
  source = replaceRequired(
    source,
    "function AdminCreateUserPage()",
    "export function AdminCreateUserView({ state }: { state: AdminCreateState }): React.JSX.Element",
    "the create page name",
  );
  source = replaceRequired(
    source,
    'import * as React from "react";',
    'import * as React from "react";\nimport { Form } from "@/components/ui/form";\nimport type { AdminCreateState } from "../use-create-admin-user";',
    "the create view imports",
  );
  for (const name of ["name", "email", "password"]) {
    source = replaceRequired(
      source,
      new RegExp(`<form\\.Field name="${name}"[^]*?>\\{\\(field\\) =>`),
      `<form.Field name="${name}" validators={fieldValidators.${name}}>{(field) =>`,
      `the ${name} field`,
    );
  }
  source = replaceRequired(
    source,
    /<form onSubmit=[^]*?className="flex flex-col gap-4">/,
    '<form.AppForm><Form form={form} className="flex flex-col gap-4">',
    "the create form element",
  );
  source = replaceRequired(source, "</form>", "</Form></form.AppForm>", "the create form close");
  source = replaceRequired(
    source,
    /<Button type="submit">([^]*?)<\/Button>/,
    "<form.SubmitButton>$1</form.SubmitButton>",
    "the create submit button",
  );
  const identityStart = boundary(source, '<form.Field name="name"', "the identity fields start");
  const accessStart = boundary(
    source,
    '<form.Field name="password"',
    "the access fields start",
    identityStart,
  );
  const fieldsEnd = boundary(source, "<form.SubmitButton>", "the fields end", accessStart);
  const identityFields = source.slice(identityStart, accessStart);
  const accessFields = source.slice(accessStart, fieldsEnd);
  const fieldView = (
    name: string,
    fields: string,
    access: boolean,
  ): string => `import type * as React from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
${access ? 'import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";' : ""}
import type { AdminCreateState } from "../use-create-admin-user";
${i18n.importLine}
export function ${name}({ state }: { state: Pick<AdminCreateState, "form" | "fieldValidators"${access ? ' | "roleItems"' : ""}> }): React.JSX.Element {
${i18n.hookLine}
  const { form, fieldValidators${access ? ", roleItems" : ""} } = state;
  return <>${fields}</>;
}
`;
  source =
    source.slice(0, identityStart) +
    "<AdminIdentityFields state={state} /><AdminAccessFields state={state} />" +
    source.slice(fieldsEnd);
  source = replaceRequired(
    source,
    /^import.*(?:components\/ui\/field|components\/ui\/input|components\/ui\/select).*;\n/gm,
    "",
    "the create field imports",
  );
  source = replaceRequired(
    source,
    'import { Form } from "@/components/ui/form";',
    'import { Form } from "@/components/ui/form";\nimport { AdminIdentityFields } from "./create-identity-fields";\nimport { AdminAccessFields } from "./create-access-fields";',
    "the create field components",
  );
  source = replaceRequired(
    source,
    "authPending, userRole, form, roleItems, error, fieldValidators",
    "authPending, userRole, form, error",
    "the create state destructure",
  );
  return [
    file(
      `${root}/create-screen.tsx`,
      `import type * as React from "react";
import { useCreateAdminUser } from "./use-create-admin-user";
import { AdminCreateUserView } from "./components/create-user-view";
export function AdminCreateUserScreen(): React.JSX.Element { return <AdminCreateUserView state={useCreateAdminUser()} />; }
`,
    ),
    file(`${root}/components/create-user-view.tsx`, source),
    file(
      `${root}/components/create-identity-fields.tsx`,
      fieldView("AdminIdentityFields", identityFields, false),
    ),
    file(
      `${root}/components/create-access-fields.tsx`,
      fieldView("AdminAccessFields", accessFields, true),
    ),
    file(
      `${root}/use-create-admin-user.ts`,
      `import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { useAppForm } from "@/components/ui/form";
import { useAdminIdentity } from "./queries";
import { useCreateAdminUserMutation } from "./mutations";
import { adminCreateSchema, adminFieldValidators } from "./validation";
${i18n.importLine}
export function useCreateAdminUser() {
${i18n.hookLine}
${setup}
  return { authPending, userRole, form, roleItems, error, fieldValidators };
}
export type AdminCreateState = ReturnType<typeof useCreateAdminUser>;
`,
    ),
    file(
      `${root}/validation.ts`,
      `import { z } from "zod";
interface AdminValidationMessages { nameRequired: string; emailInvalid: string; passwordTooShort: string; passwordTooLong: string; }
export function adminCreateSchema(messages: AdminValidationMessages) { return ${schemaExpression}; }
export function adminFieldValidators(messages: AdminValidationMessages) {
  return {
    name: { onChange: ({ value }: { value: string }) => value.trim().length ? undefined : messages.nameRequired },
    email: { onChange: ({ value }: { value: string }) => value.includes("@") ? undefined : messages.emailInvalid,
      onSubmit: ({ value }: { value: string }) => z.email().safeParse(value).success ? undefined : messages.emailInvalid },
    password: { onChange: ({ value }: { value: string }) => value.length >= 8 ? undefined : messages.passwordTooShort },
  };
}
`,
    ),
  ];
}
