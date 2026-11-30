/**
 * File round-trip at the marshaller level: open a DMN file, add a
 * rule to the decision table (what the editor does on "add row"),
 * re-export, and check the XML — diagram interchange included —
 * reopens identical.
 */

import { describe, expect, it } from 'vitest';
import { getMarshaller } from '@kie-tools/dmn-marshaller';
import {
  normalize
} from '@kie-tools/dmn-marshaller/dist/normalization/normalize';

import loanApproval from '../fixtures/loan-approval.dmn?raw';
import camundaDish from '../fixtures/camunda-dish.dmn?raw';

describe('dmn-marshaller round-trip', () => {
  it('parses the sample file (decision, table, two inputs, one knowledge source)', () => {
    const marshaller = getMarshaller(loanApproval, { upgradeTo: 'latest' });
    expect(marshaller.originalVersion).toBe('1.5');

    const model = marshaller.parser.parse();
    const drgElements = model.definitions.drgElement ?? [];

    const names = drgElements.map((e) => e['@_name']);
    expect(names).toContain('Loan approval');
    expect(names).toContain('Applicant age');
    expect(names).toContain('Monthly income');
    expect(names).toContain('Credit policy');

    const decision = drgElements.find(
      (e) => e.__$$element === 'decision');
    expect(decision.expression.__$$element).toBe('decisionTable');
    expect(decision.expression.rule).toHaveLength(2);
    expect(decision.authorityRequirement).toHaveLength(1);

    const diagram =
      model.definitions['dmndi:DMNDI']['dmndi:DMNDiagram'];
    expect(diagram).toHaveLength(1);
  });

  it('adds a rule, re-exports valid XML (DMNDI included) that reopens identical', () => {
    const marshaller = getMarshaller(loanApproval, { upgradeTo: 'latest' });
    const model = normalize(marshaller.parser.parse());

    const decision = model.definitions.drgElement.find(
      (e) => e.__$$element === 'decision');
    decision.expression.rule.push({
      '@_id': '_dt-rule-3',
      inputEntry: [
        { '@_id': '_dt-rule-3-age', text: { __$$text: '>= 18' } },
        { '@_id': '_dt-rule-3-income', text: { __$$text: '< 2000' } }
      ],
      outputEntry: [
        { '@_id': '_dt-rule-3-out', text: { __$$text: '"manual review"' } }
      ]
    });

    const xml = marshaller.builder.build(model);

    // valid, parseable XML
    const domdoc = new DOMParser().parseFromString(xml, 'application/xml');
    expect(domdoc.querySelector('parsererror')).toBeNull();

    // reopens identical in the editor's model terms
    const reopened = normalize(
      getMarshaller(xml, { upgradeTo: 'latest' }).parser.parse());
    expect(reopened).toEqual(model);

    // the new rule and the diagram survived the round-trip
    const reopenedDecision = reopened.definitions.drgElement.find(
      (e) => e.__$$element === 'decision');
    expect(reopenedDecision.expression.rule).toHaveLength(3);
    expect(
      reopened.definitions['dmndi:DMNDI']['dmndi:DMNDiagram']
    ).toHaveLength(1);
  });

  it('opens a DMN 1.3 file produced by another tool (Camunda Modeler)', () => {
    const marshaller = getMarshaller(camundaDish, { upgradeTo: 'latest' });
    expect(marshaller.originalVersion).toBe('1.3');

    const model = marshaller.parser.parse();
    const names = (model.definitions.drgElement ?? []).map(
      (e) => e['@_name']);
    expect(names).toContain('Dish');
    expect(names).toContain('Season');
  });
});
