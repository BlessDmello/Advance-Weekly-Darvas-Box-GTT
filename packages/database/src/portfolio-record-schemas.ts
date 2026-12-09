import {
  declaredThirdSequenceChargeAuditSchema,
  declaredThirdSequenceChargeEventSchema,
  declaredThirdSequenceChargeReceiptSchema,
} from '@darvas/contracts';
import {
  declaredThirdSequenceClosedRecordSchema,
  declaredThirdSequenceSaleSchema,
  declaredThirdSequenceSaleAuditSchema,
  declaredThirdSequenceClosureEventSchema,
  declaredThirdSequenceClosureReceiptSchema,
} from '@darvas/contracts';
import {
  declaredThirdSequencePositionRecordSchema,
  declaredThirdSequenceTradeRecordSchema,
  declaredThirdSequenceAuditSchema,
  declaredThirdSequenceEventSchema,
  declaredThirdSequenceReceiptSchema,
} from '@darvas/contracts';
import {
  declaredSuccessorSequenceEventSchema,
  declaredSuccessorSequenceReceiptSchema,
} from '@darvas/contracts';
import {
  declaredSuccessorCapitalRecordSchema,
  declaredSuccessorCapitalEventSchema,
  declaredSuccessorCapitalReceiptSchema,
} from '@darvas/contracts';
import {
  declaredSuccessorChargeAuditSchema,
  declaredSuccessorChargeEventSchema,
  declaredSuccessorChargeReceiptSchema,
} from '@darvas/contracts';
import {
  declaredSuccessorClosedRecordSchema,
  declaredSuccessorSaleSchema,
  declaredSuccessorSaleAuditSchema,
  declaredSuccessorClosureEventSchema,
  declaredSuccessorClosureReceiptSchema,
} from '@darvas/contracts';
import {
  declaredSuccessorPositionRecordSchema,
  declaredSuccessorTradeRecordSchema,
  declaredSuccessorAuditSchema,
  declaredSuccessorEventSchema,
  declaredSuccessorReceiptSchema,
  declaredSequenceEventSchema,
  declaredSequenceReceiptSchema,
  declaredCapitalRecordSchema,
  declaredCapitalEventSchema,
  declaredCapitalReceiptSchema,
  declaredChargeAuditSchema,
  declaredChargeEventSchema,
  declaredChargeReceiptSchema,
} from '@darvas/contracts';
import { Schema, type Connection, type SchemaDefinition } from 'mongoose';
import { z } from 'zod';
import {
  declaredPositionRecordSchema,
  declaredTradeRecordSchema,
  declaredTradeAuditSchema,
  declaredPurchaseEventSchema,
  declaredPurchaseReceiptSchema,
} from '@darvas/contracts';
import {
  declaredClosedPositionRecordSchema,
  declaredSaleTradeSchema,
  declaredSaleAuditSchema,
  declaredClosureEventSchema,
  declaredClosureReceiptSchema,
  DECLARED_CLOSURE_OPERATION,
} from '@darvas/contracts';
import {
  decimalField,
  marketModelOptions,
  validateMarketRecord,
  guardMarketUpdates,
  validationValue,
} from './models/market-options.js';
import type { PortfolioModel, PortfolioModelKey } from './portfolio-models.js';

export const declaredContracts = {
  Position: declaredPositionRecordSchema,
  Trade: declaredTradeRecordSchema,
  TradeAudit: declaredTradeAuditSchema,
  Event: declaredPurchaseEventSchema,
  Receipt: declaredPurchaseReceiptSchema,
} as const;
export const closureContracts = {
  Position: declaredClosedPositionRecordSchema,
  Trade: declaredSaleTradeSchema,
  TradeAudit: declaredSaleAuditSchema,
  Event: declaredClosureEventSchema,
  Receipt: declaredClosureReceiptSchema,
} as const;
export const accountingContracts = {
  TradeAudit: declaredChargeAuditSchema,
  Event: declaredChargeEventSchema,
  Receipt: declaredChargeReceiptSchema,
} as const;
export const thirdSequenceAccountingContracts = {
  TradeAudit: declaredThirdSequenceChargeAuditSchema,
  Event: declaredThirdSequenceChargeEventSchema,
  Receipt: declaredThirdSequenceChargeReceiptSchema,
} as const;
export const successorAccountingContracts = {
  TradeAudit: declaredSuccessorChargeAuditSchema,
  Event: declaredSuccessorChargeEventSchema,
  Receipt: declaredSuccessorChargeReceiptSchema,
} as const;
export const successorCapitalContracts = {
  CapitalLedger: declaredSuccessorCapitalRecordSchema,
  Event: declaredSuccessorCapitalEventSchema,
  Receipt: declaredSuccessorCapitalReceiptSchema,
};
export const capitalContracts = {
  CapitalLedger: declaredCapitalRecordSchema,
  Event: declaredCapitalEventSchema,
  Receipt: declaredCapitalReceiptSchema,
} as const;
export const successorSequenceContracts = {
  Event: declaredSuccessorSequenceEventSchema,
  Receipt: declaredSuccessorSequenceReceiptSchema,
} as const;
export const sequenceContracts = {
  Event: declaredSequenceEventSchema,
  Receipt: declaredSequenceReceiptSchema,
} as const;
export const thirdSequenceClosureContracts = {
  Position: declaredThirdSequenceClosedRecordSchema,
  Trade: declaredThirdSequenceSaleSchema,
  TradeAudit: declaredThirdSequenceSaleAuditSchema,
  Event: declaredThirdSequenceClosureEventSchema,
  Receipt: declaredThirdSequenceClosureReceiptSchema,
} as const;
export const thirdSequenceContracts = {
  Position: declaredThirdSequencePositionRecordSchema,
  Trade: declaredThirdSequenceTradeRecordSchema,
  TradeAudit: declaredThirdSequenceAuditSchema,
  Event: declaredThirdSequenceEventSchema,
  Receipt: declaredThirdSequenceReceiptSchema,
} as const;
export const successorContracts = {
  Position: declaredSuccessorPositionRecordSchema,
  Trade: declaredSuccessorTradeRecordSchema,
  TradeAudit: declaredSuccessorAuditSchema,
  Event: declaredSuccessorEventSchema,
  Receipt: declaredSuccessorReceiptSchema,
} as const;
export const successorClosureContracts = {
  Position: declaredSuccessorClosedRecordSchema,
  Trade: declaredSuccessorSaleSchema,
  TradeAudit: declaredSuccessorSaleAuditSchema,
  Event: declaredSuccessorClosureEventSchema,
  Receipt: declaredSuccessorClosureReceiptSchema,
} as const;
const collections = {
  Position: 'positions',
  Trade: 'trades',
  TradeAudit: 'tradeAudit',
  Event: 'portfolioEvents',
  Receipt: 'portfolioCommandReceipts',
  CapitalLedger: 'capitalLedgers',
} as const;
type Json = Record<string, unknown>;
const ids = new Set([
  'ownerId',
  'familyId',
  'portfolioId',
  'stockId',
  'positionId',
  'tradeId',
  'actorId',
  'currentPositionId',
  'closedPositionId',
  'outcomeId',
  'priorPositionId',
  'priorOutcomeId',
]);
const monetary = (key: string, path: string[]) =>
  key === 'executionPrice' && !path.includes('source') && !path.includes('request');
function field(node: Json, key: string, path: string[], required: boolean): unknown {
  const choices = node.anyOf as Json[] | undefined;
  if (choices) {
    const present = choices.find((n) => n.type !== 'null');
    if (!present || choices.length !== 2 || !choices.some((n) => n.type === 'null'))
      throw new Error('Unsupported declared field union');
    return { ...(field(present, key, path, false) as object), required: false, default: null };
  }
  if (node.type === 'null')
    return { type: String, default: null, validate: (v: unknown) => v === null };
  if (ids.has(key)) return { type: Schema.Types.ObjectId, required };
  if (monetary(key, path)) return decimalField(!required);
  if (node.format === 'date-time') return { type: Date, required };
  if (node.type === 'object')
    return {
      type: new Schema(definition(node, path), { _id: false, versionKey: false, strict: 'throw' }),
      required,
    };
  if (node.type === 'array')
    return { type: [field(node.items as Json, '', path, true)], default: undefined, required };
  if (node.type === 'number' || node.type === 'integer')
    return {
      type: Number,
      required,
      min: node.minimum,
      max: node.maximum,
      validate: Number.isSafeInteger,
    };
  if (node.type === 'boolean') return { type: Boolean, required };
  if (node.type !== 'string') throw new Error('Unsupported declared field');
  return {
    type: String,
    required,
    maxlength: node.maxLength,
    enum: node.enum ?? (node.const === undefined ? undefined : [node.const]),
    ...(node.pattern ? { match: new RegExp(String(node.pattern)) } : {}),
  };
}
function definition(node: Json, path: string[] = []): SchemaDefinition {
  return Object.fromEntries(
    Object.entries(node.properties as Record<string, Json>).map(([k, v]) => [
      k,
      field(v, k, [...path, k], (node.required as string[] | undefined)?.includes(k) ?? false),
    ]),
  ) as SchemaDefinition;
}
function bson(node: Json, key = '', path: string[] = [], root = false): Json {
  if (node.anyOf) return { anyOf: (node.anyOf as Json[]).map((n) => bson(n, key, path, root)) };
  if (node.type === 'null') return { bsonType: 'null' };
  if (ids.has(key)) return { bsonType: 'objectId' };
  if (monetary(key, path)) return { bsonType: 'decimal', minimum: 0, exclusiveMinimum: true };
  if (node.format === 'date-time') return { bsonType: 'date' };
  const result: Json = {
    bsonType:
      node.type === 'integer'
        ? ['int', 'long', 'double']
        : node.type === 'boolean'
          ? 'bool'
          : node.type,
  };
  for (const k of [
    'enum',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'pattern',
    'minItems',
    'maxItems',
    'additionalProperties',
  ])
    if (node[k] !== undefined) result[k] = node[k];
  if (node.const !== undefined) result.enum = [node.const];
  if (node.type === 'integer') result.multipleOf = 1;
  if (node.items) result.items = bson(node.items as Json, '', path);
  if (node.properties) {
    const properties = Object.fromEntries(
      Object.entries(node.properties as Record<string, Json>).map(([k, v]) => [
        k,
        bson(v, k, [...path, k]),
      ]),
    );
    if (root)
      Object.assign(properties, {
        _id: { bsonType: 'objectId' },
        createdAt: { bsonType: 'date' },
        updatedAt: { bsonType: 'date' },
        __v: { bsonType: ['int', 'long', 'double'] },
      });
    result.properties = properties;
    result.required = [
      ...((node.required as string[]) ?? []),
      ...(root ? ['_id', 'createdAt', 'updatedAt'] : []),
    ];
  }
  return result;
}
export function declaredValidator(
  key: keyof typeof collections,
  contract: z.ZodType = declaredContracts[key as keyof typeof declaredContracts],
  executionAudit = true,
) {
  const schema = bson(z.toJSONSchema(contract) as Json, '', [], true);
  const finite = (p: string) => ({
    $and: [{ $gt: [p, { $toDecimal: '0' }] }, { $lt: [p, { $toDecimal: 'Infinity' }] }],
  });
  const expressions: unknown[] = [];
  if (key === 'Trade') expressions.push(finite('$executionPrice'));
  if (key === 'TradeAudit')
    expressions.push(...(executionAudit ? [finite('$after.executionPrice')] : []), {
      $eq: ['$actorId', '$ownerId'],
    });
  if (key === 'Event') expressions.push({ $eq: ['$actorId', '$ownerId'] });
  if (key === 'CapitalLedger')
    expressions.push(
      { $eq: ['$_id', '$outcomeId'] },
      { $eq: ['$actorId', '$ownerId'] },
      { $eq: ['$closedPositionId', '$positionId'] },
      { $eq: ['$outcomeId', '$outcome.outcomeId'] },
      { $eq: ['$positionId', '$outcome.positionId'] },
      { $eq: ['$portfolioId', '$outcome.portfolioId'] },
      { $eq: ['$stockId', '$outcome.stockId'] },
    );
  return expressions.length
    ? { $and: [{ $jsonSchema: schema }, { $expr: { $and: expressions } }] }
    : { $jsonSchema: schema };
}
/** Separate guarded model family, same physical collections, never startup DDL. */
function createVariantModels<C extends Partial<Record<keyof typeof collections, z.ZodType>>>(
  connection: Connection,
  contracts: C,
  prefix: string,
) {
  const models = {} as { [K in keyof C]: PortfolioModel };
  for (const key of Object.keys(contracts) as (keyof C & keyof typeof collections)[]) {
    const name = `${prefix}${key}`;
    if (connection.models[name]) {
      models[key] = connection.models[name] as PortfolioModel;
      continue;
    }
    const contract = contracts[key]!,
      schema = new Schema(
        { ...definition(z.toJSONSchema(contract) as Json) },
        { ...marketModelOptions, collection: collections[key] },
      );
    validateMarketRecord(schema, contract);
    guardMarketUpdates(schema, true);
    schema.pre('save', function () {
      throw new Error('Declared writes require the audited repository');
    });
    models[key] = connection.model(name, schema) as unknown as PortfolioModel;
  }
  return models;
}
export function createDeclaredPortfolioModels(connection: Connection) {
  return createVariantModels(connection, declaredContracts, 'PrivateDeclared');
}
export function createDeclaredClosureModels(connection: Connection) {
  return createVariantModels(connection, closureContracts, 'PrivateDeclaredClosure');
}
export function createDeclaredAccountingModels(connection: Connection) {
  return createVariantModels(connection, accountingContracts, 'PrivateDeclaredAccounting');
}
export function createDeclaredThirdSequenceAccountingModels(connection: Connection) {
  return createVariantModels(
    connection,
    thirdSequenceAccountingContracts,
    'PrivateDeclaredThirdSequenceAccounting',
  );
}
export function createDeclaredSuccessorAccountingModels(connection: Connection) {
  return createVariantModels(
    connection,
    successorAccountingContracts,
    'PrivateDeclaredSuccessorAccounting',
  );
}
export function createDeclaredSuccessorCapitalModels(connection: Connection) {
  return createVariantModels(
    connection,
    successorCapitalContracts,
    'PrivateDeclaredSuccessorCapital',
  );
}
export function createDeclaredCapitalModels(connection: Connection) {
  return createVariantModels(connection, capitalContracts, 'PrivateDeclaredCapital');
}
export function createDeclaredSuccessorSequenceModels(connection: Connection) {
  return createVariantModels(
    connection,
    successorSequenceContracts,
    'PrivateDeclaredSuccessorSequence',
  );
}
export function createDeclaredSequenceModels(connection: Connection) {
  return createVariantModels(connection, sequenceContracts, 'PrivateDeclaredSequence');
}
export function createDeclaredThirdSequenceClosureModels(connection: Connection) {
  return createVariantModels(
    connection,
    thirdSequenceClosureContracts,
    'PrivateDeclaredThirdSequenceClosure',
  );
}
export function createDeclaredThirdSequenceModels(connection: Connection) {
  return createVariantModels(connection, thirdSequenceContracts, 'PrivateDeclaredThirdSequence');
}
export function createDeclaredSuccessorModels(connection: Connection) {
  return createVariantModels(connection, successorContracts, 'PrivateDeclaredSuccessor');
}
export function createDeclaredSuccessorClosureModels(connection: Connection) {
  return createVariantModels(
    connection,
    successorClosureContracts,
    'PrivateDeclaredSuccessorClosure',
  );
}
export function declaredRecord(key: PortfolioModelKey, raw: unknown) {
  const value = validationValue(raw) as Record<string, unknown>;
  if (value.policyVersion === 'declared-successor-capital-net-third-paise-half-up-v1') {
    const schema = successorCapitalContracts[key as keyof typeof successorCapitalContracts];
    if (!schema) throw new Error('Unsupported successor capital record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-third-sequence-charge-accounting-v1') {
    const schema =
      thirdSequenceAccountingContracts[key as keyof typeof thirdSequenceAccountingContracts];
    if (!schema) throw new Error('Unsupported third sequence accounting record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-successor-charge-accounting-v1') {
    const schema = successorAccountingContracts[key as keyof typeof successorAccountingContracts];
    if (!schema) throw new Error('Unsupported successor accounting record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-successor-closure-v1') {
    const schema = successorClosureContracts[key as keyof typeof successorClosureContracts];
    if (!schema) throw new Error('Unsupported successor closure record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-third-sequence-closure-v1') {
    const schema = thirdSequenceClosureContracts[key as keyof typeof thirdSequenceClosureContracts];
    if (!schema) throw new Error('Unsupported third sequence closure record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-third-sequence-purchases-v1') {
    const schema = thirdSequenceContracts[key as keyof typeof thirdSequenceContracts];
    if (!schema) throw new Error('Unsupported third sequence record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-successor-purchases-v1') {
    const schema = successorContracts[key as keyof typeof successorContracts];
    if (!schema) throw new Error('Unsupported successor record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-successor-sequence-advancement-v1') {
    const schema = successorSequenceContracts[key as keyof typeof successorSequenceContracts];
    if (!schema) throw new Error('Unsupported successor advancement record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-first-sequence-advancement-v1') {
    const schema = sequenceContracts[key as keyof typeof sequenceContracts];
    if (!schema) throw new Error('Unsupported declared sequence record');
    return schema.parse(value);
  }
  if (value.policyVersion === 'declared-capital-net-third-paise-half-up-v1') {
    const schema = capitalContracts[key as keyof typeof capitalContracts];
    if (!schema) throw new Error('Unsupported declared capital record');
    return schema.parse(value);
  }
  if (value.operation === 'AMEND_DECLARED_CHARGES' || value.action === 'CHARGES_REVISED') {
    const schema = accountingContracts[key as keyof typeof accountingContracts];
    if (!schema) throw new Error('Unsupported accounting record');
    return schema.parse(value);
  }
  const closing =
    value.status === 'CLOSED' ||
    value.side === 'SELL' ||
    value.operation === DECLARED_CLOSURE_OPERATION ||
    (value.after as { side?: string } | undefined)?.side === 'SELL';
  const contract = (closing ? closureContracts : declaredContracts)[
    key as keyof typeof declaredContracts
  ];
  if (!contract) throw new Error('Unsupported declared record');
  return contract.parse(value);
}
