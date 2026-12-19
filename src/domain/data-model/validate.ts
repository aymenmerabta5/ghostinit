import type {
  DataEntityBlueprint,
  DataFieldBlueprint,
  DataFieldReference,
  DataFieldType,
  DataModelBlueprint,
} from "./types.js";

function requireUnique(values: readonly string[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`Duplicate ${label}: ${value}`);
    seen.add(value);
  }
}

function sameFieldSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((value, index) => value === b[index]);
}

function hasUniqueIndex(entity: DataEntityBlueprint, fields: readonly string[]): boolean {
  return entity.indexes.some((index) => index.unique && sameFieldSet(index.fields, fields));
}

/** A referenced column must be unique in the rendered schema. */
function isUniqueField(entity: DataEntityBlueprint, fieldId: string): boolean {
  const field = entity.fields.find((candidate) => candidate.id === fieldId);
  return Boolean(field?.primaryKey || field?.unique || hasUniqueIndex(entity, [fieldId]));
}

/**
 * The renderer emits `.references()` for every declared reference and the
 * database enforces the foreign key. Postgres requires comparable column
 * types, so a mismatched reference must fail before migration time.
 */
function validateReference(
  reference: DataFieldReference,
  source: string,
  sourceType: DataFieldType,
  entities: Map<string, DataEntityBlueprint>,
): void {
  const target = entities.get(reference.entity);
  if (!target) throw new Error(`${source} references missing entity ${reference.entity}`);
  if (target.storage.kind !== "table") {
    throw new Error(
      `${source} references ${reference.entity}, which has no Postgres table storage`,
    );
  }
  const targetField = target.fields.find((candidate) => candidate.id === reference.field);
  if (!targetField) {
    throw new Error(`${source} references missing field ${reference.entity}.${reference.field}`);
  }
  if (!isUniqueField(target, reference.field)) {
    throw new Error(`${source} references non-unique field ${reference.entity}.${reference.field}`);
  }
  if (targetField.type !== sourceType) {
    throw new Error(
      `${source} references ${reference.entity}.${reference.field} with incompatible type ${sourceType} -> ${targetField.type}`,
    );
  }
}

/**
 * The renderer maps the sentinel strings "now" and "random-uuid" to
 * `.defaultNow()` and `.defaultRandom()` regardless of column type, so a
 * default must be coherent with the builder it lands on.
 */
function validateDefault(field: DataFieldBlueprint, entityId: string): void {
  const value = field.default;
  if (value === undefined) return;
  const source = `${entityId}.${field.id}`;
  if (value === "now") {
    if (field.type !== "timestamp") {
      throw new Error(`${source} default "now" requires timestamp type`);
    }
    return;
  }
  if (value === "random-uuid") {
    if (field.type !== "uuid") {
      throw new Error(`${source} default "random-uuid" requires uuid type`);
    }
    return;
  }
  switch (field.type) {
    case "boolean":
      if (typeof value !== "boolean") {
        throw new Error(`${source} boolean default must be a boolean`);
      }
      return;
    case "bigint":
    case "integer":
      if (typeof value !== "number" || !Number.isInteger(value)) {
        throw new Error(`${source} ${field.type} default must be an integer`);
      }
      return;
    case "json":
      // jsonb accepts any JSON scalar as a literal default.
      if (typeof value === "object") throw new Error(`${source} json default must be a scalar`);
      return;
    case "text":
    case "uuid":
    case "varchar":
      if (typeof value !== "string") {
        throw new Error(`${source} ${field.type} default must be a string literal`);
      }
      return;
    case "timestamp":
      throw new Error(`${source} timestamp default must be "now"`);
  }
}

function validateEntity(
  entity: DataEntityBlueprint,
  entities: Map<string, DataEntityBlueprint>,
): void {
  requireUnique(
    entity.fields.map((candidate) => candidate.id),
    `${entity.id} field id`,
  );
  requireUnique(
    entity.fields.map((candidate) => candidate.column),
    `${entity.id} column`,
  );
  requireUnique(
    entity.indexes.map((candidate) => candidate.id),
    `${entity.id} index id`,
  );
  requireUnique(
    entity.constraints.map((candidate) => candidate.id),
    `${entity.id} constraint id`,
  );

  const fields = new Set(entity.fields.map((candidate) => candidate.id));
  for (const field of entity.fields) {
    validateDefault(field, entity.id);
    if (field.reference) {
      if (entity.storage.kind !== "table") {
        throw new Error(`${entity.id}.${field.id} declares a reference on non-table storage`);
      }
      validateReference(field.reference, `${entity.id}.${field.id}`, field.type, entities);
    }
    // Column-level uniqueness is metadata today: the renderer only emits
    // indexes, so an uncovered unique field would silently lose its promise.
    if (field.unique && !field.primaryKey && !hasUniqueIndex(entity, [field.id])) {
      throw new Error(`${entity.id}.${field.id} is unique but has no unique index`);
    }
  }
  // Ownership and lifecycle pointers are contract metadata: a pointer to an
  // undeclared field is a silent no-op for every consumer.
  for (const [label, fieldId] of [
    ["ownerField", entity.ownership.ownerField],
    ["tenantField", entity.ownership.tenantField],
  ] as const) {
    if (fieldId !== undefined && !fields.has(fieldId)) {
      throw new Error(`${entity.id} ownership ${label} names missing field ${fieldId}`);
    }
  }
  for (const [label, fieldId] of [
    ["createdAt", entity.lifecycle.createdAt],
    ["updatedAt", entity.lifecycle.updatedAt],
    ["expiresAt", entity.lifecycle.expiresAt],
  ] as const) {
    if (fieldId !== undefined && !fields.has(fieldId)) {
      throw new Error(`${entity.id} lifecycle ${label} names missing field ${fieldId}`);
    }
  }
  for (const index of entity.indexes) {
    if (index.fields.length === 0) {
      throw new Error(`${entity.id}.${index.id} requires at least one indexed field`);
    }
    requireUnique(index.fields, `${entity.id}.${index.id} indexed field`);
    for (const fieldId of index.fields) {
      if (!fields.has(fieldId))
        throw new Error(`${entity.id}.${index.id} indexes missing field ${fieldId}`);
    }
  }
  for (const constraint of entity.constraints) {
    if (constraint.kind === "check") {
      if (entity.storage.kind !== "table") {
        throw new Error(`${entity.id}.${constraint.id} check constraint requires table storage`);
      }
      if (constraint.expression.trim().length === 0) {
        throw new Error(`${entity.id}.${constraint.id} check constraint requires an expression`);
      }
      continue;
    }
    if (constraint.fields.length === 0) {
      throw new Error(`${entity.id}.${constraint.id} requires at least one field`);
    }
    for (const fieldId of constraint.fields) {
      if (!fields.has(fieldId)) {
        throw new Error(`${entity.id}.${constraint.id} constrains missing field ${fieldId}`);
      }
    }
    if (constraint.kind === "foreign-key") {
      const field = entity.fields.find((candidate) => candidate.id === constraint.fields[0]);
      if (!field) {
        throw new Error(`${entity.id}.${constraint.id} constrains missing field`);
      }
      validateReference(
        constraint.references,
        `${entity.id}.${constraint.id}`,
        field.type,
        entities,
      );
      const reference = field.reference;
      if (
        constraint.fields.length !== 1 ||
        !reference ||
        reference.entity !== constraint.references.entity ||
        reference.field !== constraint.references.field ||
        reference.onDelete !== constraint.references.onDelete
      ) {
        throw new Error(
          `${entity.id}.${constraint.id} foreign key is not rendered by a matching field reference`,
        );
      }
    } else if (
      !hasUniqueIndex(entity, constraint.fields) &&
      !constraint.fields.every((fieldId) => {
        const field = entity.fields.find((candidate) => candidate.id === fieldId);
        return field?.primaryKey === true || field?.unique === true;
      })
    ) {
      throw new Error(
        `${entity.id}.${constraint.id} unique constraint is not rendered by a unique index or unique field`,
      );
    }
  }

  if (entity.storage.kind === "table") {
    if (!entity.storage.postgresTable || !entity.storage.postgresExport) {
      throw new Error(`Table entity ${entity.id} requires Postgres table and export names`);
    }
    if (!entity.fields.some((candidate) => candidate.primaryKey)) {
      throw new Error(`Table entity ${entity.id} requires a primary key`);
    }
  }
}

/**
 * Postgres relation names are schema-global. Two entities (or two indexes)
 * sharing a name would emit duplicate declarations or collide at migration.
 */
function requireUniqueStorageNames(blueprint: DataModelBlueprint): void {
  const claimed = new Map<string, string>();
  const claim = (kind: string, value: string | undefined, owner: string): void => {
    if (value === undefined) return;
    const key = `${kind}\u0000${value}`;
    const previous = claimed.get(key);
    if (previous !== undefined) {
      throw new Error(`Duplicate ${kind} name ${value}: ${previous} and ${owner}`);
    }
    claimed.set(key, owner);
  };

  for (const entity of blueprint.entities) {
    if (entity.storage.kind === "table") {
      claim("Postgres table", entity.storage.postgresTable, entity.id);
      claim("Postgres export", entity.storage.postgresExport, entity.id);
      claim("Better Auth model", entity.storage.betterAuthModel, entity.id);
    }
    for (const index of entity.indexes) claim("index", index.id, entity.id);
    for (const constraint of entity.constraints) claim("constraint", constraint.id, entity.id);
  }
}

/**
 * Table rendering emits referenced tables first. Reject reference cycles so
 * that order is always defined. A table may reference itself: the Drizzle
 * reference callback is lazy and the table is already in scope.
 */
function assertAcyclicTableReferences(entities: readonly DataEntityBlueprint[]): void {
  const tables = entities.filter((entity) => entity.storage.kind === "table");
  const byId = new Map(tables.map((entity) => [entity.id, entity]));
  const visited = new Set<string>();
  const stack: string[] = [];

  const visit = (entity: DataEntityBlueprint): void => {
    if (visited.has(entity.id)) return;
    const cycleStart = stack.indexOf(entity.id);
    if (cycleStart !== -1) {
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
  };

  for (const entity of tables) visit(entity);
}

export function validateDataModelBlueprint(blueprint: DataModelBlueprint): void {
  if (blueprint.schemaVersion !== 1) throw new Error("Unsupported data model blueprint version");
  requireUnique(
    blueprint.entities.map((candidate) => candidate.id),
    "entity id",
  );
  requireUnique(
    blueprint.operations.map((candidate) => candidate.id),
    "operation id",
  );
  requireUniqueStorageNames(blueprint);

  const entities = new Map(blueprint.entities.map((candidate) => [candidate.id, candidate]));
  const operations = new Map(blueprint.operations.map((candidate) => [candidate.id, candidate]));
  assertAcyclicTableReferences(blueprint.entities);
  for (const entity of blueprint.entities) {
    validateEntity(entity, entities);
    for (const operationId of entity.operationIds) {
      const operation = operations.get(operationId);
      if (!operation) throw new Error(`${entity.id} references missing operation ${operationId}`);
      if (operation.entity !== entity.id) {
        throw new Error(`${operationId} targets ${operation.entity}, expected ${entity.id}`);
      }
    }
  }
  for (const operation of blueprint.operations) {
    const entity = entities.get(operation.entity);
    if (!entity) throw new Error(`${operation.id} targets missing entity ${operation.entity}`);
    if (!entity.operationIds.includes(operation.id)) {
      throw new Error(`${operation.id} is not declared by ${operation.entity}`);
    }
  }

  requireUnique(blueprint.mutationConsistency.serializedScopes, "serialized mutation scope");
  requireUnique(blueprint.mutationConsistency.conditionalWriteEntities, "conditional-write entity");
  for (const entityId of blueprint.mutationConsistency.conditionalWriteEntities) {
    if (!entities.has(entityId)) {
      throw new Error(`Mutation consistency references missing entity ${entityId}`);
    }
  }

  for (const [target, capability] of Object.entries(blueprint.targets)) {
    requireUnique(capability.selectedPlugins, `${target} selected plugin`);
    for (const plugin of capability.selectedPlugins) {
      if (capability.rejectedPlugins[plugin]) {
        throw new Error(`${target} both selects and rejects ${plugin}`);
      }
    }
  }
}
