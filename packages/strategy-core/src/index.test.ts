import { expect, it } from 'vitest';
import * as strategy from '@darvas/strategy-core';

it('resolves implemented indicators and readiness prerequisites while keeping unapproved strategies reserved', () => {
  expect(Object.keys(strategy).sort()).toEqual([
    'analysis',
    'arithmetic',
    'capitalAllocation',
    'car',
    'darvas',
    'dma',
    'eligibility',
    'positions',
    'readiness',
    'replay',
    'suitability',
  ]);
  expect(typeof strategy.arithmetic.mean).toBe('function');
  expect(typeof strategy.dma.calculateDma).toBe('function');
  expect(strategy.dma.status).toBe('implemented');
  expect(strategy.car.status).toBe('implemented');
  expect(typeof strategy.car.calculateCar).toBe('function');
  expect(strategy.eligibility.status).toBe('implemented');
  expect(typeof strategy.analysis.analyzePublishedSnapshot).toBe('function');
  expect(typeof strategy.readiness.evaluateReadiness).toBe('function');
  expect(typeof strategy.eligibility.calculateEligibility).toBe('function');
  expect(strategy.darvas.status).toBe('weekly-primitives-implemented');
  expect(typeof strategy.darvas.calculateWeeklyCandidate).toBe('function');
  expect(typeof strategy.darvas.evaluateIgnorableRange).toBe('function');
  expect(typeof strategy.darvas.observeBreakout).toBe('function');
  expect(typeof strategy.darvas.createTriggerState).toBe('function');
  expect(typeof strategy.darvas.reduceTriggerState).toBe('function');
  expect(typeof strategy.positions.createPositionState).toBe('function');
  expect(typeof strategy.positions.reducePositionState).toBe('function');
  expect(strategy.capitalAllocation.status).toBe('implemented');
  expect(strategy.replay.status).toBe('synthetic-diagnostics-only');
  expect(typeof strategy.replay.runReplay).toBe('function');
  expect(typeof strategy.capitalAllocation.createCapitalState).toBe('function');
  expect(typeof strategy.capitalAllocation.assessQuantity).toBe('function');
  expect(typeof strategy.positions.validatePositionAccounting).toBe('function');
  for (const boundary of [strategy.suitability]) {
    expect(boundary.status).toBe('not-implemented');
    expect(Object.values(boundary).some((value) => typeof value === 'function')).toBe(false);
  }
});
