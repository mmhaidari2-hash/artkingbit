import { parseValuationOutput } from '../src/ai/valuation';

describe('parseValuationOutput', () => {
  it('extracts a comma-formatted USD value and a quality score', () => {
    const result = parseValuationOutput(
      'Estimated market value 12,500 USD. Quality score 88. Solid composition.'
    );
    expect(result.estimated_value_usd).toBe(12500);
    expect(result.quality_score).toBe(88);
    expect(result.raw).toContain('12,500');
  });

  it('returns nulls when the model output has no numbers', () => {
    const result = parseValuationOutput('Unable to value this work.');
    expect(result.estimated_value_usd).toBeNull();
    expect(result.quality_score).toBeNull();
  });
});
