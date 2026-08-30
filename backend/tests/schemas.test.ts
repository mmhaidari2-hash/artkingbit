import {
  aiSubmitBody,
  credentialsBody,
  pageOf,
  paginationQuery,
  paymentIntentBody,
  transactionCreateBody
} from '../src/validation/schemas';

describe('request schemas', () => {
  it('accepts a valid email/password pair', () => {
    const parsed = credentialsBody.safeParse({
      email: 'user@example.com',
      password: 'longenough'
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects a short password and a malformed email', () => {
    expect(credentialsBody.safeParse({ email: 'not-an-email', password: 'longenough' }).success).toBe(
      false
    );
    expect(credentialsBody.safeParse({ email: 'user@example.com', password: 'short' }).success).toBe(
      false
    );
  });

  it('requires exactly one of artwork_id or box_id', () => {
    const artwork = '11111111-1111-4111-8111-111111111111';
    const box = '22222222-2222-4222-8222-222222222222';

    expect(transactionCreateBody.safeParse({ amount: 10, artwork_id: artwork }).success).toBe(true);
    expect(transactionCreateBody.safeParse({ amount: 10, box_id: box }).success).toBe(true);
    expect(transactionCreateBody.safeParse({ amount: 10 }).success).toBe(false);
    expect(
      transactionCreateBody.safeParse({ amount: 10, artwork_id: artwork, box_id: box }).success
    ).toBe(false);
  });

  it('requires a positive amount for a payment intent', () => {
    const artwork = '11111111-1111-4111-8111-111111111111';
    expect(paymentIntentBody.safeParse({ amount: 0, artwork_id: artwork }).success).toBe(false);
    expect(paymentIntentBody.safeParse({ amount: 12.5, artwork_id: artwork }).success).toBe(true);
  });

  it('requires an artwork object on AI submit', () => {
    expect(aiSubmitBody.safeParse({ artwork: { title: 'Sunset' } }).success).toBe(true);
    expect(aiSubmitBody.safeParse({}).success).toBe(false);
  });

  it('caps pagination and supplies defaults', () => {
    expect(paginationQuery.safeParse({ limit: '201' }).success).toBe(false);
    expect(paginationQuery.safeParse({ limit: '20', offset: '5' }).success).toBe(true);
    expect(pageOf({})).toEqual({ limit: 50, offset: 0 });
    expect(pageOf({ limit: 20, offset: 5 })).toEqual({ limit: 20, offset: 5 });
  });
});
