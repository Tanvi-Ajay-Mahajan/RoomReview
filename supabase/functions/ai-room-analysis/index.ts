
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  createClient,
  type SupabaseClient,
} from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
const GEMINI_MODEL =
  Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.1-pro-preview';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface AnalyzeRequest {
  project_id: string;
  source_image_path: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed.' }),
      {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }

  let supabase: SupabaseClient | null = null;
  let analysisId: string | null = null;

  try {
    if (!GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({
          error: 'GEMINI_API_KEY is missing on the server.',
        }),
        {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({
          error: 'Supabase server configuration is missing.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header.' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized.' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const body: AnalyzeRequest = await req.json();

    const { project_id, source_image_path } = body;

    if (!project_id || !source_image_path) {
      return new Response(
        JSON.stringify({
          error: 'project_id and source_image_path are required.',
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Verify project ownership.
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, user_id')
      .eq('id', project_id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return new Response(
        JSON.stringify({
          error: 'Project not found or access denied.',
        }),
        {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Generate temporary access to the room image.
    const { data: signedUrlData, error: signedUrlError } =
      await supabase.storage
        .from('room-photos')
        .createSignedUrl(source_image_path, 300);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      return new Response(
        JSON.stringify({
          error: 'Unable to access the source image.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Create analysis record.
    const { data: analysisRecord, error: insertError } = await supabase
      .from('ai_analyses')
      .insert({
        project_id,
        user_id: user.id,
        source_image_path,
        analysis_status: 'pending',
      })
      .select()
      .single();

    if (insertError || !analysisRecord) {
      return new Response(
        JSON.stringify({
          error: 'Failed to create analysis record.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    analysisId = analysisRecord.id;

    // Download source image.
    const imageResponse = await fetch(signedUrlData.signedUrl);

    if (!imageResponse.ok) {
      throw new Error('Unable to download the source image.');
    }

    const imageBytes = new Uint8Array(
      await imageResponse.arrayBuffer()
    );

    const mimeType =
      imageResponse.headers.get('content-type')?.split(';')[0] ??
      (imageBytes[0] === 0x89 ? 'image/png' : 'image/jpeg');

    // Convert image to Base64.
    let binary = '';

    for (let i = 0; i < imageBytes.length; i += 8192) {
      binary += String.fromCharCode(
        ...imageBytes.subarray(i, i + 8192)
      );
    }

    const base64Image = btoa(binary);

    // Gemini AI room analysis.
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Image,
                  },
                },
                {
                  text: `
Analyze this room photograph carefully.

Return ONLY a valid JSON object with these fields:

{
  "room_type_detected": "string",
  "wall_condition": "string",
  "floor_type": "string",
  "furniture_arrangement": "string",
  "lighting_conditions": "string",
  "storage_opportunities": "string",
  "space_utilisation": "string",
  "renovation_opportunities": "string",
  "design_improvements": "string",
  "overall_assessment": "string",
  "estimated_difficulty": "Easy, Medium, or Hard",
  "budget_range_min": 0,
  "budget_range_max": 0,
  "safety_warnings": [],
  "recommendations": {}
}

Requirements:
- Analyze only details visible in the photograph.
- Give practical interior design recommendations.
- Estimate renovation budgets in INR.
- Identify possible safety concerns.
- Do not invent measurements or hidden room features.
- Return JSON only, without Markdown fences.
                  `,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            topP: 0.8,
            topK: 40,
            maxOutputTokens: 2048,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();

      await supabase
        .from('ai_analyses')
        .update({
          analysis_status: 'failed',
          error_message:
            `Gemini API error: ${geminiResponse.status} ${errorText.slice(0, 500)}`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', analysisId);

      return new Response(
        JSON.stringify({
          error: `AI analysis failed: ${geminiResponse.status}`,
          details: errorText.slice(0, 1000),
          model: GEMINI_MODEL,
        }),
        {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const geminiData = await geminiResponse.json();

    const rawText =
      geminiData.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text ?? '')
        .join('') ?? '';

    if (!rawText) {
      throw new Error('Gemini returned an empty response.');
    }

    // Parse AI JSON response.
    let parsedAnalysis: Record<string, unknown>;

    try {
      const cleanText = rawText
        .replace(/```json\s*/gi, '')
        .replace(/```\s*/g, '')
        .trim();

      parsedAnalysis = JSON.parse(cleanText);
    } catch (parseError) {
      await supabase
        .from('ai_analyses')
        .update({
          analysis_status: 'failed',
          error_message: `Failed to parse AI response: ${parseError}`,
          raw_response: { raw_text: rawText },
          updated_at: new Date().toISOString(),
        })
        .eq('id', analysisId);

      return new Response(
        JSON.stringify({
          error: 'AI returned an unparseable response.',
          details: rawText.slice(0, 1000),
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Save analysis results.
    const { data: updated, error: updateError } = await supabase
      .from('ai_analyses')
      .update({
        room_type_detected:
          parsedAnalysis.room_type_detected ?? null,

        wall_condition:
          parsedAnalysis.wall_condition ?? null,

        floor_type:
          parsedAnalysis.floor_type ?? null,

        furniture_arrangement:
          parsedAnalysis.furniture_arrangement ?? null,

        lighting_conditions:
          parsedAnalysis.lighting_conditions ?? null,

        storage_opportunities:
          parsedAnalysis.storage_opportunities ?? null,

        space_utilisation:
          parsedAnalysis.space_utilisation ?? null,

        renovation_opportunities:
          parsedAnalysis.renovation_opportunities ?? null,

        design_improvements:
          parsedAnalysis.design_improvements ?? null,

        overall_assessment:
          parsedAnalysis.overall_assessment ?? null,

        estimated_difficulty:
          parsedAnalysis.estimated_difficulty ?? null,

        budget_range_min:
          parsedAnalysis.budget_range_min ?? null,

        budget_range_max:
          parsedAnalysis.budget_range_max ?? null,

        safety_warnings:
          Array.isArray(parsedAnalysis.safety_warnings)
            ? parsedAnalysis.safety_warnings
            : [],

        recommendations:
          parsedAnalysis.recommendations ?? null,

        raw_response: geminiData,
        analysis_status: 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', analysisId)
      .select()
      .single();

    if (updateError) {
      throw new Error(
        `Failed to save analysis results: ${updateError.message}`
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        analysis: updated,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );

  } catch (err) {
    console.error('AI analysis error:', err);

    if (supabase && analysisId) {
      await supabase
        .from('ai_analyses')
        .update({
          analysis_status: 'failed',
          error_message:
            err instanceof Error ? err.message : 'Unknown error',
          updated_at: new Date().toISOString(),
        })
        .eq('id', analysisId);
    }

    return new Response(
      JSON.stringify({
        error: 'Internal server error.',
        details:
          err instanceof Error ? err.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );
  }
});
