/**
 * Valuation & quality assessment logic.
 * - Builds the prompts and parses the model output.
 * - Owns the ai_jobs row lifecycle apart from 'processing', which the worker sets.
 * - Queueing lives in the route so it can enqueue after the row exists.
 */

import { complete } from './client';
import { supabaseAdmin } from '../config/supabase';

export type AiJobType = 'valuation' | 'quality_assessment';

export type AiJobPayload = {
  artwork?: {
    title?: string;
    description?: string;
    metadata?: Record<string, unknown>;
  };
  model?: string;
};

export type AiJobResult = {
  raw: string;
  estimated_value_usd: number | null;
  quality_score: number | null;
};

/** Inserts the pending row that the queue job will reference. */
export async function enqueueDbJob(
  type: AiJobType,
  payload: AiJobPayload,
  requesterId?: string
) {
  const { data, error } = await supabaseAdmin
    .from('ai_jobs')
    .insert([{ type, payload, requester_id: requesterId ?? null, status: 'pending' }])
    .select()
    .single();

  if (error) throw error;
  return data;
}

// updated_at is maintained by a BEFORE UPDATE trigger, so it is never sent here.
async function completeJob(jobId: string, result: AiJobResult) {
  const { error } = await supabaseAdmin
    .from('ai_jobs')
    .update({ status: 'completed', result })
    .eq('id', jobId);

  if (error) throw error;
}

export async function runValuation(jobId: string, payload: AiJobPayload) {
  const art = payload.artwork ?? {};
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
  await completeJob(jobId, result);
  return result;
}

export async function runQualityAssessment(jobId: string, payload: AiJobPayload) {
  const prompt = `
You are an art quality evaluator. Provide a 0-100 quality score for the following artwork and short reasons.
Artwork metadata: ${JSON.stringify(payload.artwork || {})}
`;

  const text = await complete(prompt, payload.model || 'gpt-4');
  const result = parseValuationOutput(text);
  await completeJob(jobId, result);
  return result;
}

export function parseValuationOutput(text: string): AiJobResult {
  const valueMatch = text.match(/([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)/);
  const scoreMatch = text.match(/(?:quality|score)[^\d]{0,20}(\d{1,3})\b/i);
  const value = valueMatch ? Number((valueMatch[0] || '0').replace(/,/g, '')) : null;
  const score = scoreMatch ? Number(scoreMatch[1]) : null;
  return { raw: text, estimated_value_usd: value, quality_score: score };
}
