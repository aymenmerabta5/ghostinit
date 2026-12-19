import { describe, expect, test } from "bun:test";
import {
  renderPostgresIdentitySchema,
  validateDataModelBlueprint,
  type DataEntityBlueprint,
  type DataFieldBlueprint,
  type DataFieldReference,
  type DataModelBlueprint,
} from "../../src/domain/data-model/index.js";

function field(id: string, reference?: DataFieldReference): DataFieldBlueprint {
  return {
    id,
    column: id.replace(/[A-Z]/g, (character) => `_${character.toLowerCase()}`),
    type: id === "id" ? "text" : "uuid",
    ...(id === "id" ? { primaryKey: true, required: true } : {}),
    ...(reference === undefined ? {} : { reference }),
  };
}

function table(id: string, fields: readonly DataFieldBlueprint[]): DataEntityBlueprint {
  return {
    id,
    ownership: { authority: "application", plugin: "core" },
    storage: { kind: "table", postgresTable: id, postgresExport: id },
    fields,
    indexes: [],
    constraints: [],
    lifecycle: { deletion: "explicit" },
    operationIds: [],
  };
}

function sharedRecord(id: string, fields: readonly DataFieldBlueprint[]): DataEntityBlueprint {
  return {
    ...table(id, fields),
    storage: {
      kind: "shared-record",
      betterAuthModel: "verification",
      recordDiscriminator: `${id}-`,
    },
  };
}

function blueprint(entities: readonly DataEntityBlueprint[]): DataModelBlueprint {
  const target = { selectedPlugins: [], rejectedPlugins: {}, limitations: [] } as const;
  return {
    $schema: "https://ghostinit.dev/schemas/v1-data-model-blueprint.schema.json",
    schemaVersion: 1,
    id: "validation-fixture",
    revision: "1",
    compatibility: {
      betterAuth: "1.0.0",
      passkey: "1.0.0",
      convexBetterAuth: "1.0.0",
      verification: "package-schema-audited-renderer",
    },
    entities,
    operations: [],
    mutationConsistency: {
      unitOfWork: "identity-and-audit",
      rollbackOnAuditFailure: true,
      serializedScopes: [],
      conditionalWriteEntities: [],
    },
    targets: { postgres: target, convex: target },
  };
}

describe("data model cross-reference validation", () => {
  test("rejects field references to missing entities and fields", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("users", [
            field("id"),
            field("organizationId", {
              entity: "organizations",
              field: "id",
              onDelete: "cascade",
            }),
          ]),
        ]),
      ),
    ).toThrow("users.organizationId references missing entity organizations");

    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("users", [
            field("id"),
            field("organizationId", {
              entity: "organizations",
              field: "missing",
              onDelete: "cascade",
            }),
          ]),
          table("organizations", [field("id")]),
        ]),
      ),
    ).toThrow("users.organizationId references missing field organizations.missing");
  });

  test("rejects multi-table reference cycles deterministically", () => {
    const cyclic = blueprint([
      table("alpha", [
        field("id"),
        field("betaId", { entity: "beta", field: "id", onDelete: "cascade" }),
      ]),
      table("beta", [
        field("id"),
        field("alphaId", { entity: "alpha", field: "id", onDelete: "cascade" }),
      ]),
    ]);
    expect(() => validateDataModelBlueprint(cyclic)).toThrow(
      "Cyclic table references: alpha -> beta -> alpha",
    );
  });

  test("allows a self-referencing table", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("nodes", [
            field("id"),
            {
              ...field("parentId", { entity: "nodes", field: "id", onDelete: "set-null" }),
              type: "text",
            },
          ]),
        ]),
      ),
    ).not.toThrow();
  });

  test("rejects references the Postgres renderer cannot express", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("users", [
            field("id"),
            field("identityId", {
              entity: "credentials",
              field: "identifier",
              onDelete: "cascade",
            }),
          ]),
          sharedRecord("credentials", [field("identifier")]),
        ]),
      ),
    ).toThrow("users.identityId references credentials, which has no Postgres table storage");

    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("users", [
            field("id"),
            field("organizationId", {
              entity: "organizations",
              field: "label",
              onDelete: "cascade",
            }),
          ]),
          table("organizations", [field("id"), field("label")]),
        ]),
      ),
    ).toThrow("users.organizationId references non-unique field organizations.label");
  });

  test("requires global uniqueness for rendered storage and index names", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("users", [field("id")]),
          {
            ...table("accounts", [field("id")]),
            storage: { kind: "table", postgresTable: "accounts", postgresExport: "users" },
          },
        ]),
      ),
    ).toThrow("Duplicate Postgres export name users: users and accounts");

    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          { ...table("users", [field("id")]), indexes: [{ id: "shared_idx", fields: ["id"] }] },
          { ...table("accounts", [field("id")]), indexes: [{ id: "shared_idx", fields: ["id"] }] },
        ]),
      ),
    ).toThrow("Duplicate index name shared_idx: users and accounts");
  });

  test("requires every unique constraint and unique field to be rendered", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([table("users", [field("id"), { ...field("email"), unique: true }])]),
      ),
    ).toThrow("users.email is unique but has no unique index");

    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          {
            ...table("users", [field("id"), field("email")]),
            constraints: [{ id: "users_email_unique", kind: "unique", fields: ["email"] }],
          },
        ]),
      ),
    ).toThrow(
      "users.users_email_unique unique constraint is not rendered by a unique index or unique field",
    );

    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("organizations", [field("id")]),
          {
            ...table("users", [field("id"), { ...field("organizationId"), type: "text" }]),
            constraints: [
              {
                id: "users_organization_fk",
                kind: "foreign-key",
                fields: ["organizationId"],
                references: { entity: "organizations", field: "id", onDelete: "cascade" },
              },
            ],
          },
        ]),
      ),
    ).toThrow(
      "users.users_organization_fk foreign key is not rendered by a matching field reference",
    );
  });

  test("renders check constraints instead of dropping them", () => {
    const schema = renderPostgresIdentitySchema(
      blueprint([
        {
          ...table("counters", [field("id"), field("value")]),
          constraints: [{ id: "counters_value_check", kind: "check", expression: "value >= 0" }],
        },
      ]),
    );
    expect(schema).toContain('import { sql } from "drizzle-orm";');
    expect(schema).toContain('check("counters_value_check", sql.raw("value >= 0"))');
  });

  test("rejects references whose column types are incompatible", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("users", [
            field("id"),
            {
              ...field("organizationId", {
                entity: "organizations",
                field: "id",
                onDelete: "cascade",
              }),
              type: "uuid",
            },
          ]),
          table("organizations", [field("id")]),
        ]),
      ),
    ).toThrow(
      "users.organizationId references organizations.id with incompatible type uuid -> text",
    );
  });

  test("rejects defaults that the rendered column builder cannot express", () => {
    const invalid: ReadonlyArray<readonly [DataFieldBlueprint["type"], unknown, string]> = [
      ["text", "now", 'default "now" requires timestamp type'],
      ["varchar", "random-uuid", 'default "random-uuid" requires uuid type'],
      ["text", true, "text default must be a string literal"],
      ["boolean", "yes", "boolean default must be a boolean"],
      ["integer", "1", "integer default must be an integer"],
      ["bigint", 1.5, "bigint default must be an integer"],
      ["timestamp", "2026-01-01T00:00:00.000Z", 'timestamp default must be "now"'],
    ];
    for (const [type, value, message] of invalid) {
      expect(
        () =>
          validateDataModelBlueprint(
            blueprint([
              table("records", [
                field("id"),
                { ...field("value"), type, default: value as DataFieldBlueprint["default"] },
              ]),
            ]),
          ),
        `${type}:${String(value)}`,
      ).toThrow(message);
    }
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          table("records", [
            field("id"),
            { ...field("createdAt"), type: "timestamp", default: "now" },
            { ...field("publicId"), type: "uuid", default: "random-uuid" },
            { ...field("label"), type: "text", default: "draft" },
          ]),
        ]),
      ),
    ).not.toThrow();
  });

  test("rejects empty index and constraint field lists", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          {
            ...table("users", [field("id")]),
            indexes: [{ id: "empty_idx", fields: [] }],
          },
        ]),
      ),
    ).toThrow("users.empty_idx requires at least one indexed field");
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          {
            ...table("users", [field("id")]),
            constraints: [{ id: "empty_unique", kind: "unique", fields: [] }],
          },
        ]),
      ),
    ).toThrow("users.empty_unique requires at least one field");
  });

  test("rejects ownership and lifecycle pointers to undeclared fields", () => {
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          {
            ...table("users", [field("id")]),
            ownership: { authority: "application", plugin: "core", ownerField: "missing" },
          },
        ]),
      ),
    ).toThrow("users ownership ownerField names missing field missing");
    expect(() =>
      validateDataModelBlueprint(
        blueprint([
          {
            ...table("users", [field("id")]),
            lifecycle: { createdAt: "missing", deletion: "explicit" },
          },
        ]),
      ),
    ).toThrow("users lifecycle createdAt names missing field missing");
  });

  test("escapes line terminators and control characters in rendered literals", () => {
    const schema = renderPostgresIdentitySchema(
      blueprint([
        {
          ...table("users", [field("id")]),
          storage: {
            kind: "table",
            postgresTable: "line\nbreak\u0001",
            postgresExport: "users",
          },
        },
      ]),
    );
    expect(schema).toContain('pgTable("line\\nbreak\\u0001"');
    // A raw line terminator would leave the literal unterminated on its line.
    expect(schema).not.toMatch(/pgTable\("line$/m);
  });

  test("imports only the builders the blueprint renders", () => {
    const minimal = renderPostgresIdentitySchema(blueprint([table("users", [field("id")])]));
    expect(minimal).toContain('import { pgTable, text } from "drizzle-orm/pg-core";');
    expect(minimal).not.toContain("uuid");
    expect(minimal).not.toContain("uniqueIndex");

    const indexed = renderPostgresIdentitySchema(
      blueprint([
        {
          ...table("users", [field("id")]),
          indexes: [{ id: "users_id_idx", fields: ["id"], unique: true }],
        },
      ]),
    );
    expect(indexed).toContain('import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";');

    const withoutTables = renderPostgresIdentitySchema(blueprint([]));
    expect(withoutTables.trim()).toBe("");
  });

  test("the renderer rejects cycles instead of mis-ordering tables", () => {
    const cyclic = blueprint([
      table("alpha", [
        field("id"),
        field("betaId", { entity: "beta", field: "id", onDelete: "cascade" }),
      ]),
      table("beta", [
        field("id"),
        field("alphaId", { entity: "alpha", field: "id", onDelete: "cascade" }),
      ]),
    ]);
    expect(() => renderPostgresIdentitySchema(cyclic)).toThrow(
      "Cyclic table references: alpha -> beta -> alpha",
    );
  });
});
