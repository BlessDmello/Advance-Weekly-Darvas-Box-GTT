import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { capitalAllocation as capital, positions } from '@darvas/strategy-core';
import { CAPITAL_EVENT_LIMIT, CAPITAL_PAYLOAD_LIMIT } from '@darvas/contracts';
it('initializes planning targets without inventing execution or calendar evidence', () => {
  const result = capital.initializeCapitalTarget('900719925474099301');
  expect(result).toEqual({
    phase: 'ALLOCATION_INITIALIZED',
    initialTargetPaise: '900719925474099301',
    currentTargetPaise: '900719925474099301',
  });
  expect(Object.isFrozen(result)).toBe(true);
  for (const invalid of ['0', '-1', '1.01', '01', 100])
    expect(() => capital.initializeCapitalTarget(invalid)).toThrow();
});
import {
  emptyCapital,
  initialized,
  command,
  apply,
  sequence,
  charge,
  ready,
  post,
  outcomeCommand,
  sync,
  mutable,
  mutablePosition,
} from '../../tests/capital-fixtures.js';
import { syntheticPositionBasis, purchaseCommand } from '../../tests/position-fixtures.js';

describe('explicit synthetic planning allocation and quantity assessment', () => {
  it('starts without capital, brokerage cash or automatic transactions', () => {
    expect(emptyCapital()).toMatchObject({
      phase: 'UNINITIALIZED',
      currentTargetPaise: null,
      position: null,
      events: [],
      outcomes: [],
    });
    expect(
      capital.assessQuantity({
        state: emptyCapital(),
        proposedPrice: '100',
        estimatedOrderCharges: '0',
      }),
    ).toMatchObject({
      status: 'UNAVAILABLE',
      suggestedQuantity: null,
      reasons: ['ALLOCATION_UNINITIALIZED'],
      actionable: false,
      brokerageCashVerified: false,
    });
  });
  it.each(['1', '102000', '7000000', '9'.repeat(40)])(
    'keeps owner-defined initial paise %s',
    (target) => {
      expect(initialized(target)).toMatchObject({
        initialTargetPaise: target,
        currentTargetPaise: target,
        phase: 'ALLOCATION_INITIALIZED',
        revision: 1,
      });
    },
  );
  it('matches the approved 50000/2400/25 example without cash checks', () => {
    expect(
      capital.assessQuantity({
        state: initialized(),
        proposedPrice: '2400',
        estimatedOrderCharges: '25',
      }),
    ).toMatchObject({
      status: 'AVAILABLE',
      suggestedQuantity: '20',
      estimatedTotalCost: { exactDecimal: '48025' },
      remainingAllocation: { exactDecimal: '50000' },
      manualOverridesAllowed: true,
      actionable: false,
    });
  });
  it('leaves 1975 after actual 20x2400 purchase and 25 charges; suggests one additional share', () => {
    const position = sequence(0, '20', '2400', '2544').open;
    let state = sync(initialized(), position).state;
    expect(
      capital.assessQuantity({ state, proposedPrice: '1000', estimatedOrderCharges: '25' }),
    ).toMatchObject({
      status: 'UNAVAILABLE',
      remainingAllocation: null,
      reasons: ['MISSING_ACTUAL_CHARGES'],
    });
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, '25') }).state;
    expect(
      capital.assessQuantity({ state, proposedPrice: '1000', estimatedOrderCharges: '25' }),
    ).toMatchObject({
      suggestedQuantity: '1',
      usedAllocation: { exactDecimal: '48025' },
      remainingAllocation: { exactDecimal: '1975' },
      estimatedTotalCost: { exactDecimal: '1025' },
    });
  });
  it.each([
    ['10000', '0', '0', '0', 'BUDGET_EXHAUSTED'],
    ['10000', '0.01', '-0.01', '0', 'OVER_ALLOCATED'],
    ['5000', '0', '-50', '0', 'OVER_ALLOCATED'],
    ['20000', '0', '100', '1', null],
  ])(
    'preserves remaining allocation and override for %s/%s',
    (target, costs, remaining, quantity, warning) => {
      const position = sequence().open;
      let state = sync(initialized(target), position).state;
      const transition = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, costs) });
      state = transition.state;
      const result = capital.assessQuantity({
        state,
        proposedPrice: '100',
        estimatedOrderCharges: '0',
      });
      expect(result).toMatchObject({
        status: 'AVAILABLE',
        suggestedQuantity: quantity,
        remainingAllocation: { exactDecimal: remaining },
        manualOverridesAllowed: true,
      });
      if (warning) expect(result.warnings).toContain(warning);
      if (warning === 'OVER_ALLOCATED') expect(transition.warnings).toContain('OVER_ALLOCATED');
      expect(state.position).toEqual(position);
    },
  );
  it('counts a total order estimate once, with zero cost when no order is suggested', () => {
    const input = { state: initialized('10000'), proposedPrice: '40', estimatedOrderCharges: '25' };
    expect(capital.assessQuantity(input)).toMatchObject({
      suggestedQuantity: '1',
      estimatedTotalCost: { exactDecimal: '65' },
    });
    expect(capital.assessQuantity({ ...input, estimatedOrderCharges: '101' })).toMatchObject({
      suggestedQuantity: '0',
      estimatedTotalCost: { exactDecimal: '0' },
      warnings: ['ORDER_CHARGES_EXCEED_REMAINING'],
    });
  });
  it('uses exact whole shares beyond JS safe-integer precision', () => {
    expect(
      capital.assessQuantity({
        state: initialized('900719925474099300'),
        proposedPrice: '1',
        estimatedOrderCharges: '0',
      }).suggestedQuantity,
    ).toBe('9007199254740993');
    expect(
      capital.assessQuantity({
        state: initialized('9'.repeat(40)),
        proposedPrice: '0.01',
        estimatedOrderCharges: '0',
      }),
    ).toMatchObject({
      status: 'UNAVAILABLE',
      suggestedQuantity: null,
      reasons: ['QUANTITY_LIMIT'],
    });
  });
  it('does not round a proposed price before flooring', () => {
    expect(
      capital.assessQuantity({
        state: initialized('100'),
        proposedPrice: '0.3333333333333333333333333333333334',
        estimatedOrderCharges: '0',
      }).suggestedQuantity,
    ).toBe('2');
  });
});

describe('actual charges and complete full-sequence accounting', () => {
  it('requires final buy AND sell evidence after a full confirmed closure', () => {
    const position = sequence().closed;
    let state = sync(initialized(), position).state;
    expect(state.phase).toBe('CLOSED_AWAITING_CHARGES');
    expect(capital.assessClosedSequence(state)).toMatchObject({
      status: 'UNAVAILABLE',
      accounting: null,
      reasons: ['MISSING_ACTUAL_CHARGES'],
    });
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, '0') }).state;
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 1, null) }).state;
    expect(capital.assessClosedSequence(state).reasons).toEqual(['INCOMPLETE_ACTUAL_CHARGES']);
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 1, '0', 2) }).state;
    expect(state.phase).toBe('READY_TO_FINALIZE');
    expect(capital.assessClosedSequence(state).accounting?.netRealizedGain.exactDecimal).toBe('6');
  });
  it.each(['open', 'touched'] as const)('never finalizes a %s position', (kind) => {
    const state = sync(initialized(), sequence()[kind]).state;
    expect(state.phase).toBe('SEQUENCE_OPEN');
    expect(capital.assessClosedSequence(state)).toMatchObject({
      status: 'UNAVAILABLE',
      reasons: ['POSITION_NOT_CLOSED'],
    });
    expect(post(state).status).toBe('REJECTED');
  });
  it.each([
    ['2', '3', '55', 'POSITIVE', '1833', '55', '3', '-1', '300'],
    ['20', '40', '0', 'ZERO', '0', '0', '1', '0', '1'],
    ['20', '41', '-1', 'NEGATIVE', '0', '0', '1', '0', '1'],
  ])(
    'accounts for actual buy %s and sell %s charges',
    (buy, sell, net, classification, posted, numerator, denominator, deltaN, deltaD) => {
      const state = ready(buy, sell, 0, '10');
      expect(capital.assessClosedSequence(state).accounting).toMatchObject({
        purchaseNotional: { exactDecimal: '1000' },
        saleProceeds: { exactDecimal: '1060' },
        grossGain: { exactDecimal: '60' },
        netRealizedGain: { exactDecimal: net },
        gainClassification: classification,
        postedIncrementPaise: posted,
        exactIncrement: { value: { numerator, denominator } },
        roundingDifference: { value: { numerator: deltaN, denominator: deltaD } },
      });
      expect(post(state).state.currentTargetPaise).toBe((5000000n + BigInt(posted)).toString());
    },
  );
  it('keeps charge corrections before finalization and preserves old evidence in events', () => {
    const state = ready('0', '0');
    const corrected = apply(state, 'RECORD_CHARGES', {
      record: charge(state.position!, 0, '1.0000', 2),
    });
    expect(corrected.status).toBe('APPLIED');
    expect(corrected.state.events[2]!.command.type).toBe('RECORD_CHARGES');
    expect(
      capital.assessClosedSequence(corrected.state).accounting?.netRealizedGain.exactDecimal,
    ).toBe('5');
    expect(post(corrected.state).state.outcomes[0]!.chargeRecords[0]!.amount).toBe('1.0000');
  });
  it('requires separately approved reconciliation after application, even after advancing', () => {
    const posted = post(ready()).state;
    const record = charge(posted.position!, 0, '1', 2);
    for (const state of [posted, apply(posted, 'ADVANCE_SEQUENCE').state]) {
      expect(apply(state, 'RECORD_CHARGES', { record })).toMatchObject({
        status: 'REJECTED',
        reasons: ['RECONCILIATION_REQUIRED'],
        state,
      });
    }
  });
  it.each([
    ['0', '106', '200', '2', '1'],
    ['0', '200', '3333', '100', '3'],
    ['5.985', '106', '1', '1', '200'],
    ['5.985000000000000001', '106', '0', '14999999999999999', '3000000000000000000'],
    ['5.984999999999999999', '106', '1', '15000000000000001', '3000000000000000000'],
    ['5.99', '106', '0', '1', '300'],
  ])(
    'posts one-third once at exact HALF_UP boundary %s/%s',
    (cost, sale, posted, numerator, denominator) => {
      const accounting = capital.assessClosedSequence(
        ready(cost, '0', 0, '1', '100', sale),
      ).accounting!;
      expect(accounting.postedIncrementPaise).toBe(posted);
      expect(accounting.exactIncrement.value).toEqual({ numerator, denominator });
    },
  );
});

describe('immutable capital stream, sequence identity and idempotency', () => {
  it('requires explicit initialization and explicit posting, never adds sale proceeds twice', () => {
    const state = ready();
    expect(state.currentTargetPaise).toBe('5000000');
    const result = post(state);
    expect(result.state).toMatchObject({
      phase: 'CAPITAL_OUTCOME_APPLIED',
      currentTargetPaise: '5000200',
      outcomes: [
        {
          previousTargetPaise: '5000000',
          newTargetPaise: '5000200',
          sourceAllocationRevision: state.revision,
        },
      ],
    });
    expect(result.actionable).toBe(false);
  });
  it('replays identical commands without another increment, including after advance', () => {
    const state = ready(),
      request = outcomeCommand(state);
    const posted = capital.reduceCapitalState({ state, command: request }).state;
    for (const next of [posted, apply(posted, 'ADVANCE_SEQUENCE').state]) {
      expect(capital.reduceCapitalState({ state: next, command: request })).toMatchObject({
        status: 'DUPLICATE',
        state: next,
        proposedEvents: [],
      });
      expect(
        apply(next, 'APPLY_OUTCOME', {
          positionId: state.position!.identity.positionId,
          expectedPositionRevision: 3,
          chargeBindings: request.type === 'APPLY_OUTCOME' ? request.chargeBindings : [],
        }),
      ).toMatchObject({ status: 'REJECTED', reasons: ['SEQUENCE_ALREADY_APPLIED'] });
    }
  });
  it('rejects changed command payloads under the same applied UUID', () => {
    const state = initialized();
    const previous = { ...state.events[0]!.command, recordedAt: '2026-12-30T12:01:00Z' };
    expect(capital.reduceCapitalState({ state, command: previous }).reasons).toEqual([
      'COMMAND_ID_CONFLICT',
    ]);
  });
  it('requires completed accounting and explicit advance before a new sequence', () => {
    for (const state of [ready(), post(ready()).state])
      expect(sync(state, sequence(1).open).reasons).toContain('PREVIOUS_ACCOUNTING_INCOMPLETE');
    const advanced = apply(post(ready()).state, 'ADVANCE_SEQUENCE').state;
    const next = sync(advanced, sequence(1).open);
    expect(next.status).toBe('APPLIED');
    expect(next.state).toMatchObject({
      phase: 'SEQUENCE_OPEN',
      currentTargetPaise: '5000200',
      outcomes: [{ newTargetPaise: '5000200' }],
    });
    expect(
      capital.assessQuantity({ state: advanced, proposedPrice: '100', estimatedOrderCharges: '0' })
        .remainingAllocation?.exactDecimal,
    ).toBe('50002');
  });
  it('does not pool fractional-paise increments across three distinct sequences', () => {
    let state = initialized();
    for (let n = 0; n < 3; n++) {
      const position = sequence(n).closed;
      state = sync(state, position).state;
      state = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, '5.99') }).state;
      state = apply(state, 'RECORD_CHARGES', { record: charge(position, 1, '0') }).state;
      state = post(state).state;
      expect(state.currentTargetPaise).toBe('5000000');
      state = apply(state, 'ADVANCE_SEQUENCE').state;
    }
    expect(state.outcomes).toHaveLength(3);
    expect(state.outcomes.map((o) => o.accounting.postedIncrementPaise)).toEqual(['0', '0', '0']);
  });
  it('appends an extended position without rewriting its earlier purchases', () => {
    const position = sequence().open;
    let state = sync(initialized(), position).state;
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, '1') }).state;
    const buy = purchaseCommand(9, 1, '2026-11-24', '2', '101');
    const extended = positions.reducePositionState({ state: position, command: buy }).state;
    const next = sync(state, extended);
    expect(next.status).toBe('APPLIED');
    expect(
      capital.assessQuantity({
        state: next.state,
        proposedPrice: '100',
        estimatedOrderCharges: '0',
      }).reasons,
    ).toEqual(['MISSING_ACTUAL_CHARGES']);
    expect(position.target?.price.exactDecimal).toBe('106');
    expect(extended.target?.price.value).toEqual({ numerator: '8003', denominator: '75' });
  });
  it.each(['ownerId', 'portfolioId'] as const)('denies mismatched %s', (field) => {
    const state = initialized(),
      request = command(state, 'ADVANCE_SEQUENCE');
    request.identity[field] = '9'.repeat(24);
    expect(capital.reduceCapitalState({ state, command: request }).reasons).toEqual([
      'IDENTITY_MISMATCH',
    ]);
  });
  it('rejects stale allocation/position/charge bindings and frozen-basis changes', () => {
    const state = ready();
    expect(
      capital.reduceCapitalState({
        state,
        command: { ...outcomeCommand(state), expectedRevision: 0 },
      }).reasons,
    ).toEqual(['STALE_ALLOCATION_REVISION']);
    expect(
      capital.reduceCapitalState({
        state,
        command: { ...outcomeCommand(state), expectedPositionRevision: 2 },
      }).reasons,
    ).toEqual(['POSITION_REVISION_CONFLICT']);
    const request = outcomeCommand(state);
    if (request.type !== 'APPLY_OUTCOME') throw new Error('Fixture type');
    request.chargeBindings[0]!.revision = 2;
    expect(capital.reduceCapitalState({ state, command: request }).reasons).toEqual([
      'CHARGE_BINDING_CONFLICT',
    ]);
    expect(
      apply(state, 'ADVANCE_SEQUENCE', {
        basis: { ...syntheticPositionBasis, corporateActionVersion: 'changed' },
      }).reasons,
    ).toEqual(['BASIS_MISMATCH']);
  });
  it('rejects altered closed labels, financial state and applied outcome history', () => {
    const position = mutablePosition(sequence().open);
    position.status = 'CLOSED';
    expect(() => sync(initialized(), position)).toThrow('Inconsistent position accounting');
    const state = mutable(post(ready()).state);
    state.outcomes[0]!.newTargetPaise = '999';
    expect(() => capital.assessClosedSequence(state)).toThrow('Inconsistent capital accounting');
    const target = mutable(initialized());
    target.currentTargetPaise = '1';
    expect(() =>
      capital.assessQuantity({ state: target, proposedPrice: '1', estimatedOrderCharges: '0' }),
    ).toThrow('Inconsistent capital accounting');
  });
  it('rejects invalid charge identities, revisions and timestamps', () => {
    const state = ready(),
      record = charge(state.position!, 0, '1', 2);
    expect(
      apply(state, 'RECORD_CHARGES', { record: { ...record, executionEvidenceId: 'wrong' } })
        .reasons,
    ).toEqual(['CHARGE_EXECUTION_MISMATCH']);
    expect(apply(state, 'RECORD_CHARGES', { record: { ...record, revision: 3 } }).reasons).toEqual([
      'CHARGE_REVISION_CONFLICT',
    ]);
    expect(
      apply(state, 'RECORD_CHARGES', { record: { ...record, recordedAt: '2026-12-31T00:00:00Z' } })
        .reasons,
    ).toEqual(['CHARGE_TIME_CONFLICT']);
    expect(
      apply(state, 'ADVANCE_SEQUENCE', { recordedAt: '2026-11-01T00:00:00Z' }).reasons,
    ).toEqual(['RECORDED_TIME_OUT_OF_ORDER']);
  });
  it('retains deterministic frozen clones and leaves input, positions and evidence untouched', () => {
    const state = mutable(ready()),
      request = outcomeCommand(state),
      before = JSON.stringify({ state, request });
    const first = capital.reduceCapitalState({ state, command: request });
    expect(first).toEqual(capital.reduceCapitalState({ state, command: request }));
    expect(JSON.stringify({ state, request })).toBe(before);
    expect(Object.isFrozen(first.state.outcomes[0]!.accounting.netRealizedGain.value)).toBe(true);
    expect(Object.isFrozen(state)).toBe(false);
    expect(first.state.position).toEqual(state.position);
  });
  it('bounds inputs and events without implicit pruning', () => {
    expect(CAPITAL_EVENT_LIMIT).toBe(128);
    expect(() =>
      capital.createCapitalState({ padding: 'x'.repeat(CAPITAL_PAYLOAD_LIMIT) }),
    ).toThrow('capacity');
  });
  it('fails closed at the applied-event bound and still permits exact duplicate recovery', () => {
    let state = ready();
    let last = command(state, 'ADVANCE_SEQUENCE');
    while (state.revision < CAPITAL_EVENT_LIMIT) {
      const previous = state.chargeRecords.find(
        (record) => record.executionId === state.position!.events[0]!.id,
      )!;
      last = command(state, 'RECORD_CHARGES', {
        record: charge(state.position!, 0, '0', previous.revision + 1),
      });
      const result = capital.reduceCapitalState({ state, command: last });
      expect(result.status).toBe('APPLIED');
      state = result.state;
    }
    expect(post(state)).toMatchObject({
      status: 'REJECTED',
      reasons: ['EVENT_CAPACITY_EXCEEDED'],
      state,
    });
    expect(capital.reduceCapitalState({ state, command: last }).status).toBe('DUPLICATE');
    expect(state.events).toHaveLength(CAPITAL_EVENT_LIMIT);
  }, 20_000);
  it('rejects rebooked individual execution evidence under a fresh position identity', () => {
    const state = apply(post(ready()).state, 'ADVANCE_SEQUENCE').state;
    const reused = mutablePosition(sequence(1).open);
    const first = reused.events[0]!.command;
    if (first.type === 'OBSERVE_TARGET') throw new Error('Fixture');
    first.execution.evidenceId = 'synthetic-fill-1';
    expect(positions.validatePositionAccounting(reused)).toEqual(reused);
    expect(sync(state, reused).reasons).toEqual(['EXECUTION_ALREADY_ACCOUNTED']);
  });
  it('also rejects reused closed-sequence evidence in a later additional purchase', () => {
    const advanced = apply(post(ready()).state, 'ADVANCE_SEQUENCE').state;
    const position = sequence(1).open;
    const active = sync(advanced, position).state;
    const buy = { ...purchaseCommand(19, 1, '2026-11-27'), identity: position.identity };
    buy.execution.evidenceId = 'synthetic-fill-1';
    const extended = positions.reducePositionState({ state: position, command: buy });
    expect(extended.status).toBe('APPLIED');
    expect(sync(active, extended.state).reasons).toEqual(['EXECUTION_ALREADY_ACCOUNTED']);
  });
  it('retains cumulative positive allocation across two completed sequences', () => {
    let state = apply(post(ready()).state, 'ADVANCE_SEQUENCE').state;
    const position = sequence(1).closed;
    state = sync(state, position).state;
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, '0') }).state;
    state = apply(state, 'RECORD_CHARGES', { record: charge(position, 1, '0') }).state;
    const next = post(state).state;
    expect(next.currentTargetPaise).toBe('5000400');
    expect(
      next.outcomes.map((outcome) => [outcome.previousTargetPaise, outcome.newTargetPaise]),
    ).toEqual([
      ['5000000', '5000200'],
      ['5000200', '5000400'],
    ]);
  });
  it('requires final charges for each additional purchase rather than only the last fill', () => {
    const first = sequence().open;
    const second = positions.reducePositionState({
      state: first,
      command: purchaseCommand(9, 1, '2026-11-24', '2', '101'),
    }).state;
    let state = sync(initialized('50000'), second).state;
    state = apply(state, 'RECORD_CHARGES', { record: charge(second, 1, '2') }).state;
    expect(
      capital.assessQuantity({ state, proposedPrice: '100', estimatedOrderCharges: '0' }).reasons,
    ).toEqual(['MISSING_ACTUAL_CHARGES']);
    state = apply(state, 'RECORD_CHARGES', { record: charge(second, 0, '1') }).state;
    expect(
      capital.assessQuantity({ state, proposedPrice: '100', estimatedOrderCharges: '0' }),
    ).toMatchObject({
      usedAllocation: { exactDecimal: '305' },
      remainingAllocation: { exactDecimal: '195' },
      suggestedQuantity: '1',
    });
  });
  it('detects a changed valid position prefix, not only malformed histories', () => {
    const current = sync(initialized(), sequence().open).state;
    const other = sequence(0, '1', '101', '108').touched;
    expect(sync(current, other).reasons).toEqual(['POSITION_HISTORY_CONFLICT']);
    expect(sync(current, sequence().open).reasons).toEqual(['POSITION_ALREADY_CURRENT']);
  });
  it('rejects a different stock and incompatible position corporate-action epoch', () => {
    const request = command(initialized(), 'SYNC_POSITION', { position: sequence().open });
    request.identity.stock = { ...request.identity.stock, stockId: 'f'.repeat(24) };
    expect(capital.reduceCapitalState({ state: initialized(), command: request }).reasons).toEqual([
      'IDENTITY_MISMATCH',
    ]);
    const state = capital.createCapitalState({
      identity: emptyCapital().identity,
      basis: { ...syntheticPositionBasis, corporateActionVersion: 'other-epoch' },
    });
    const init = command(state, 'INITIALIZE_ALLOCATION', {
      initialTargetPaise: '10000',
      basis: state.basis,
    });
    const initializedOther = capital.reduceCapitalState({ state, command: init }).state;
    expect(
      apply(initializedOther, 'SYNC_POSITION', { position: sequence().open, basis: state.basis })
        .reasons,
    ).toEqual(['BASIS_MISMATCH']);
  });
  it('rejects initialization repeats, invalid advancement and unstarted positions', () => {
    expect(
      apply(initialized(), 'INITIALIZE_ALLOCATION', { initialTargetPaise: '1' }).reasons,
    ).toEqual(['ALREADY_INITIALIZED']);
    expect(apply(initialized(), 'ADVANCE_SEQUENCE').reasons).toEqual(['OUTCOME_NOT_APPLIED']);
    expect(apply(emptyCapital(), 'ADVANCE_SEQUENCE').reasons).toEqual(['ALLOCATION_UNINITIALIZED']);
    const position = positions.createPositionState({
      identity: sequence().open.identity,
      basis: syntheticPositionBasis,
    });
    expect(sync(initialized(), position).reasons).toEqual(['POSITION_NOT_STARTED']);
  });
  it('rejects future position recording and backdated charge evidence', () => {
    expect(
      apply(initialized(), 'SYNC_POSITION', {
        position: sequence().closed,
        recordedAt: '2026-11-01T00:00:00Z',
      }).reasons,
    ).toContain('RECORDED_TIME_OUT_OF_ORDER');
    const state = sync(initialized(), sequence().open).state;
    const record = { ...charge(sequence().open, 0), recordedAt: '2026-11-01T00:00:00Z' };
    expect(apply(state, 'RECORD_CHARGES', { record }).reasons).toEqual(['CHARGE_TIME_CONFLICT']);
  });
  it('does not let forged capital events or duplicate event IDs validate', () => {
    const state = mutable(initialized());
    state.events[0]!.id = 'forged';
    expect(() => capital.assessClosedSequence(state)).toThrow('Inconsistent capital event history');
    const duplicate = mutable(initialized());
    duplicate.events.push(duplicate.events[0]!);
    expect(() => capital.assessClosedSequence(duplicate)).toThrow(
      'Duplicate capital command history',
    );
  });
  it('provides read-only complete position-ledger validation without a second reducer', () => {
    const input = mutablePosition(sequence().closed),
      before = JSON.stringify(input);
    const verified = positions.validatePositionAccounting(input);
    expect(verified).toEqual(input);
    expect(verified).not.toBe(input);
    expect(Object.isFrozen(verified)).toBe(true);
    expect(JSON.stringify(input)).toBe(before);
  });
  it('performs calculations without clock, random or network access', () => {
    const state = ready(),
      expected = capital.assessClosedSequence(state);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('clock');
    });
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('random');
    });
    vi.stubGlobal('fetch', () => {
      throw new Error('network');
    });
    try {
      expect(capital.assessClosedSequence(state)).toEqual(expected);
      expect(post(state).status).toBe('APPLIED');
    } finally {
      clock.mockRestore();
      random.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('runs compiled accounting and posting with writes/network/subprocesses denied', () => {
    const state = ready(),
      root = fileURLToPath(new URL('../../../../', import.meta.url));
    const output = execFileSync(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${root}`,
        '--input-type=module',
        '-e',
        "import{readFileSync}from'node:fs';import{capitalAllocation as c}from'@darvas/strategy-core';const i=JSON.parse(readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(c.reduceCapitalState(i).state.currentTargetPaise));",
      ],
      {
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        input: JSON.stringify({ state, command: outcomeCommand(state) }),
        encoding: 'utf8',
        env: {
          NODE_DISABLE_COMPILE_CACHE: '1',
          ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        },
      },
    );
    expect(JSON.parse(output)).toBe('5000200');
  }, 10_000);
});
