/**
 * Valuation & Quality assessment logic.
 * - Builds prompts for valuation and quality scoring.
 * - Stores jobs in ai_jobs table (via supabaseAdmin).
 * - Note: actual queue pushing happens at the route level (so route can add queue job).
 */

import { complete } from './client';
import { supabaseAdmin } from '../config/supabase';

export async function enqueueDbJob(type: string, payload: any) {
  const { data, error } = await supabaseAdmin.from('ai_jobs').insert([{ type, payload, status: 'pending' }]).select();
  if (error) throw error;
  return data?.[0];
}

export async function runValuation(jobId: string, payload: any) {
  const art = payload.artwork || {};
  const prompt = `
You are an art valuation AI. Given the artwork details, provide:
1) A numeric estimated market value in USD (single number).
2) A 0-100 quality score.
3) Short reasoning (2-3 sentences).
Artwork:
Title: ${art.title || 'N/A'}
Description: ${art.description || 'N/A'}
Metadata: ${JSON.stringify(art.metadata || {})}
`;

  const text = await complete(prompt, payload.model || 'gpt-4');
  const result = parseValuationOutput(text);
  await supabaseAdmin.from('ai_jobs').update({ status: 'completed', result, updated_at: new Date().toISOString() }).eq('id', jobId);
  return result;
}

export function parseValuationOutput(text: string) {
  const valueMatch = text.match(/([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)/);
  const scoreMatch = text.match(/(quality|score).{0,10}([0-9]{1,3})/i);
  const value = valueMatch ? Number((valueMatch[0] || '0').replace(/,/g, '')) : null;
  const score = scoreMatch ? Number(scoreMatch[2]) : null;
  return { raw: text, estimated_value_usd: value, quality_score: score };
}

export async function runQualityAssessment(jobId: string, payload: any) {
  const prompt = `
You are an art quality evaluator. Provide a 0-100 quality score for the following artwork and short reasons.
Artwork metadata: ${JSON.stringify(payload.artwork || {})}
`;
  const text = await complete(prompt, payload.model || 'gpt-4');
  const parsed = parseValuationOutput(text);
  await supabaseAdmin.from('ai_jobs').update({ status: 'completed', result: parsed, updated_at: new Date().toISOString() }).eq('id', jobId);
  return parsed;
}
