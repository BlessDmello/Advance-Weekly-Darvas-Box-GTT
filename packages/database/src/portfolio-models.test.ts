import { createConnection } from 'mongoose';
import { expect, it } from 'vitest';
import {
  createPortfolioModels,
  portfolioDefinitions,
  portfolioValidator,
} from './portfolio-models.js';
import { privateRecords } from '../../contracts/tests/portfolio-fixtures.js';

it.each(Object.keys(portfolioDefinitions) as (keyof typeof portfolioDefinitions)[])(
  'registers strict %s metadata without connections or DDL',
  async (key) => {
    const connection = createConnection();
    const models = createPortfolioModels(connection);
    expect(createPortfolioModels(connection)[key]).toBe(models[key]);
    expect(models[key].collection.collectionName).toBe(portfolioDefinitions[key][0]);
    expect(models[key].schema.get('autoCreate')).toBe(false);
    expect(models[key].schema.get('autoIndex')).toBe(false);
    const model = new models[key](privateRecords()[key]);
    await expect(model.validate()).resolves.toBeUndefined();
    expect(JSON.stringify(portfolioValidator(key))).toContain('ownerId');
    expect(models[key].schema.indexes().some(([, o]) => o.expireAfterSeconds !== undefined)).toBe(
      false,
    );
  },
);
