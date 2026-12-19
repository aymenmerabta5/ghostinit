import type {
  DataEntityBlueprint,
  DataFieldBlueprint,
  DataFieldType,
  DataModelBlueprint,
} from "./types.js";

export interface PostgresIdentityRenderOptions {
  quote?: '"' | "'";
}

/**
 * Emit a complete single-line string literal. A raw line terminator would end
 * the source line inside the literal and produce syntax no parser accepts.
 */
function quoted(value: string, quote: '"' | "'"): string {
  const escaped = value
    .replaceAll("\\", "\\\\")
    .replaceAll(quote, `\\${quote}`)
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
  let output = "";
  for (const character of escaped) {
    const code = character.codePointAt(0) ?? 0;
    output += code < 0x20 || code === 0x7f ? `\\u${code.toString(16).padStart(4, "0")}` : character;
  }
  return `${quote}${output}${quote}`;
}

const COLUMN_BUILDERS: Record<DataFieldType, string> = {
  bigint: "bigint",
  boolean: "boolean",
  integer: "integer",
  json: "jsonb",
  text: "text",
  timestamp: "timestamp",
  uuid: "uuid",
  varchar: "varchar",
};

function topologicalTables(blueprint: DataModelBlueprint): DataEntityBlueprint[] {
  const tables = blueprint.entities.filter((entity) => entity.storage.kind === "table");
  const byId = new Map(tables.map((entity) => [entity.id, entity]));
  const output: DataEntityBlueprint[] = [];
  const stack: string[] = [];
  const visited = new Set<string>();

  const visit = (entity: DataEntityBlueprint): void => {
    if (visited.has(entity.id)) return;
    const cycleStart = stack.indexOf(entity.id);
    if (cycleStart !== -1) {
      // Silently returning here would emit a table before its dependency.
      throw new Error(
        `Cyclic table references: ${[...stack.slice(cycleStart), entity.id].join(" -> ")}`,
      );
    }
    stack.push(entity.id);
    for (const field of entity.fields) {
      if (!field.reference || field.reference.entity === entity.id) continue;
      const dependency = byId.get(field.reference.entity);
      if (dependency) visit(dependency);
    }
    stack.pop();
    visited.add(entity.id);
    output.push(entity);
  };
  for (const entity of tables) visit(entity);
  return output;
}

function columnBuilder(field: DataFieldBlueprint, quote: '"' | "'"): string {
  const column = quoted(field.column, quote);
  switch (field.type) {
    case "bigint":
      return `bigint(${column}, { mode: "number" })`;
    case "boolean":
      return `boolean(${column})`;
    case "integer":
      return `integer(${column})`;
    case "json":
      return `jsonb(${column})`;
    case "timestamp":
      return `timestamp(${column}, { withTimezone: true })`;
    case "uuid":
      return `uuid(${column})`;
    case "varchar":
      return `varchar(${column}, { length: ${field.maxLength ?? 255} })`;
    case "text":
      return `text(${column})`;
  }
}

function renderDefault(field: DataFieldBlueprint, quote: '"' | "'"): string {
  if (field.default === undefined) return "";
  if (field.default === "now") return ".defaultNow()";
  if (field.default === "random-uuid") return ".defaultRandom()";
  if (typeof field.default === "string") return `.default(${quoted(field.default, quote)})`;
  return `.default(${String(field.default)})`;
}

function renderField(
  field: DataFieldBlueprint,
  exportByEntity: ReadonlyMap<string, string>,
  quote: '"' | "'",
): string {
  let expression = columnBuilder(field, quote);
  if (field.typeScriptType) expression += `.$type<${field.typeScriptType}>()`;
  if (field.primaryKey) expression += ".primaryKey()";
  expression += renderDefault(field, quote);
  if (field.required && !field.primaryKey) expression += ".notNull()";
  if (field.reference) {
    const target = exportByEntity.get(field.reference.entity);
    if (!target) throw new Error(`Missing Postgres target for ${field.reference.entity}`);
    const onDelete =
      field.reference.onDelete === "set-null" ? "set null" : field.reference.onDelete;
    expression += `.references(() => ${target}.${field.reference.field}, { onDelete: ${quoted(onDelete, quote)} })`;
  }
  return `  ${field.id}: ${expression},`;
}

function renderTable(
  entity: DataEntityBlueprint,
  exportByEntity: ReadonlyMap<string, string>,
  quote: '"' | "'",
): string {
  const exportName = entity.storage.postgresExport;
  const tableName = entity.storage.postgresTable;
  if (!exportName || !tableName) throw new Error(`Missing Postgres storage for ${entity.id}`);
  const fields = entity.fields.map((field) => renderField(field, exportByEntity, quote)).join("\n");
  const indexes = entity.indexes.map((candidate) => {
    if (candidate.fields.length === 0) {
      throw new Error(`Index ${entity.id}.${candidate.id} requires at least one field`);
    }
    const builder = candidate.unique ? "uniqueIndex" : "index";
    const columns = candidate.fields.map((field) => `table.${field}`).join(", ");
    return `    ${builder}(${quoted(candidate.id, quote)}).on(${columns}),`;
  });
  const checks = entity.constraints.flatMap((constraint) =>
    constraint.kind === "check"
      ? [
          `    check(${quoted(constraint.id, quote)}, sql.raw(${quoted(constraint.expression, quote)})),`,
        ]
      : [],
  );
  const extras = [...indexes, ...checks];
  const extra = extras.length
    ? `, (${indexes.length > 0 ? "table" : ""}) => [\n${extras.join("\n")}\n  ]`
    : "";
  return `export const ${exportName} = pgTable(${quoted(tableName, quote)}, {\n${fields}\n}${extra});`;
}

/**
 * Import only the builders this blueprint actually renders. Emitting the full
 * builder set for a general blueprint produces unused imports that fail lint.
 */
function renderImports(tables: readonly DataEntityBlueprint[], quote: '"' | "'"): string {
  const pgCore = new Set<string>();
  const usesChecks = tables.some((entity) =>
    entity.constraints.some((constraint) => constraint.kind === "check"),
  );
  for (const entity of tables) {
    pgCore.add("pgTable");
    for (const field of entity.fields) pgCore.add(COLUMN_BUILDERS[field.type]);
    for (const candidate of entity.indexes) {
      pgCore.add(candidate.unique ? "uniqueIndex" : "index");
    }
  }
  if (usesChecks) pgCore.add("check");
  return [
    ...(usesChecks ? [`import { sql } from ${quoted("drizzle-orm", quote)};`] : []),
    ...(pgCore.size === 0
      ? []
      : [
          `import { ${[...pgCore].sort().join(", ")} } from ${quoted("drizzle-orm/pg-core", quote)};`,
        ]),
  ].join("\n");
}

export function renderPostgresIdentitySchema(
  blueprint: DataModelBlueprint,
  options: PostgresIdentityRenderOptions = {},
): string {
  const quote = options.quote ?? '"';
  const tables = topologicalTables(blueprint);
  const exportByEntity = new Map(
    tables.map((entity) => [entity.id, entity.storage.postgresExport as string]),
  );
  const imports = renderImports(tables, quote);
  const body = tables.map((entity) => renderTable(entity, exportByEntity, quote)).join("\n\n");
  return `${imports}\n\n${body}\n`;
}

export function renderBetterAuthSchemaBindings(
  blueprint: DataModelBlueprint,
  indent = "      ",
): string {
  return blueprint.entities
    .filter(
      (entity) => entity.storage.kind === "table" && entity.storage.betterAuthModel !== undefined,
    )
    .map(
      (entity) =>
        `${indent}${entity.storage.betterAuthModel}: ${entity.storage.postgresExport as string},`,
    )
    .join("\n");
}
