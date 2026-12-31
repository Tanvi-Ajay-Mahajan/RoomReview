
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

// Gemini image generation model supported through the Gemini API.
const GEMINI_MODEL = 'gemini-2.5-flash-image';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface GenerateRequest {
  project_id: string;
  source_image_path: string;
  design_style: string;
  makeover_preferences?: Record<string, unknown>;
  user_instructions?: string;
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, i + chunkSize)
    );
  }

  return btoa(binary);
}

// Extract the generated image from Gemini GenerateContent response.
function getGeneratedImage(data: Record<string, unknown>): {
  base64: string;
  mimeType: string;
} | null {
  const candidates = (data?.candidates as Array<Record<string, unknown>>) ?? [];

  for (const candidate of candidates) {
    const parts = (candidate?.content as Record<string, unknown>)?.parts as Array<Record<string, unknown>> ?? [];

    for (const part of parts) {
      const imageData = (part?.inlineData ?? part?.inline_data) as Record<string, unknown> | undefined;

      if (imageData?.data) {
        return {
          base64: imageData.data as string,
          mimeType: (imageData.mimeType ??
            imageData.mime_type ??
            'image/png') as string,
        };
      }
    }
  }

  return null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  let supabase: ReturnType<typeof createClient> | null = null;
  let designRecordId: string | null = null;

  try {
    // Environment variables.
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    const geminiApiKey =
      Deno.env.get('IMAGE_GENERATION_API_KEY');

    if (!supabaseUrl || !supabaseServiceKey) {
      return jsonResponse(
        { error: 'Supabase server configuration is missing.' },
        500
      );
    }

    if (!geminiApiKey) {
      return jsonResponse(
        {
          error:
            'IMAGE_GENERATION_API_KEY is missing from Supabase Secrets.',
        },
        503
      );
    }

    // Initialize Supabase.
    supabase = createClient(
      supabaseUrl,
      supabaseServiceKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Authenticate user.
    const authHeader = req.headers.get('Authorization');

    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse(
        { error: 'Missing or invalid authorization header.' },
        401
      );
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized.' }, 401);
    }

    // Read request.
    const body: GenerateRequest = await req.json();

    const {
      project_id,
      source_image_path,
      design_style,
      makeover_preferences = {},
      user_instructions = '',
    } = body;

    if (!project_id || !source_image_path || !design_style) {
      return jsonResponse(
        {
          error:
            'project_id, source_image_path, and design_style are required.',
        },
        400
      );
    }

    // Verify project ownership.
    const { data: project, error: projectError } =
      await supabase
        .from('projects')
        .select('id')
        .eq('id', project_id)
        .eq('user_id', user.id)
        .single();

    if (projectError || !project) {
      return jsonResponse(
        { error: 'Project not found or access denied.' },
        404
      );
    }

    // Get original room image.
    const { data: signedUrlData, error: signedUrlError } =
      await supabase.storage
        .from('room-photos')
        .createSignedUrl(source_image_path, 300);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      return jsonResponse(
        { error: 'Unable to access the source room image.' },
        500
      );
    }

    // Download original image.
    const sourceResponse = await fetch(
      signedUrlData.signedUrl
    );

    if (!sourceResponse.ok) {
      return jsonResponse(
        { error: 'Failed to download the source room image.' },
        500
      );
    }

    const sourceBlob = await sourceResponse.blob();

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    const sourceMimeType =
      sourceBlob.type.split(';')[0] || 'image/jpeg';

    if (!allowedTypes.includes(sourceMimeType)) {
      return jsonResponse(
        { error: 'Please upload a JPG, PNG, or WebP room image.' },
        400
      );
    }

    if (sourceBlob.size > 10 * 1024 * 1024) {
      return jsonResponse(
        { error: 'Room image must be smaller than 10 MB.' },
        413
      );
    }

    const sourceBytes = new Uint8Array(
      await sourceBlob.arrayBuffer()
    );

    const sourceBase64 = toBase64(sourceBytes);

    // Create pending design record.
    const { data: designRecord, error: insertError } =
      await supabase
        .from('design_previews')
        .insert({
          project_id,
          user_id: user.id,
          source_image_path,
          generated_image_path: '',
          design_style,
          makeover_preferences,
          user_instructions: user_instructions || null,
          generation_status: 'pending',
        })
        .select()
        .single();

    if (insertError || !designRecord) {
      console.error('Design record error:', insertError);

      return jsonResponse(
        { error: 'Failed to create design record.' },
        500
      );
    }

    designRecordId = designRecord.id;

    // Build AI makeover prompt.
    const prompt = `
You are an expert professional interior designer.

Transform the uploaded room photograph into a beautiful,
realistic interior design makeover.

DESIGN STYLE:
${design_style}

USER PREFERENCES:
${JSON.stringify(makeover_preferences)}

ADDITIONAL USER INSTRUCTIONS:
${user_instructions ||
  'Choose suitable furniture, decor, colors and lighting.'}

IMPORTANT REQUIREMENTS:

1. Use the uploaded photograph as the original reference.
2. Preserve the original room structure.
3. Preserve walls, doors, windows and camera perspective.
4. Maintain the original room dimensions and layout.
5. Change furniture, colors, lighting, decorations and finishes.
6. Follow the requested interior design style.
7. Make the result look like a real professional interior photograph.
8. Avoid unrealistic furniture and decorations.
9. Do not add text, labels, watermarks or explanations.
10. Return the redesigned room image only.
`;

    // Call Gemini GenerateContent API.
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiApiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: prompt,
                },
                {
                  inline_data: {
                    mime_type: sourceMimeType,
                    data: sourceBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
          },
        }),
      }
    );

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();

      console.error('Gemini API error:', errorText);

      throw new Error(
        `Gemini API returned ${geminiResponse.status}: ${errorText.slice(0, 1000)}`
      );
    }

    const geminiData = await geminiResponse.json();

    // Extract generated image.
    const generatedImage = getGeneratedImage(geminiData);

    if (!generatedImage) {
      console.error(
        'Gemini response:',
        JSON.stringify(geminiData).slice(0, 2000)
      );

      throw new Error(
        'Gemini did not return an image. Please try another prompt or photo.'
      );
    }

    // Decode generated image.
    const imageBytes = Uint8Array.from(
      atob(generatedImage.base64),
      (character) => character.charCodeAt(0)
    );

    const allowedOutputTypes = [
      'image/png',
      'image/jpeg',
      'image/webp',
    ];

    if (!allowedOutputTypes.includes(generatedImage.mimeType)) {
      throw new Error('Gemini returned an unsupported image format.');
    }

    const extension =
      generatedImage.mimeType === 'image/jpeg'
        ? 'jpg'
        : generatedImage.mimeType === 'image/webp'
          ? 'webp'
          : 'png';

    // Upload generated image to Supabase Storage.
    const generatedPath =
      `${user.id}/${project_id}/designs/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('room-photos')
      .upload(generatedPath, imageBytes, {
        contentType: generatedImage.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);

      throw new Error(
        `Failed to store generated image: ${uploadError.message}`
      );
    }

    // Generate temporary URL.
    const { data: generatedSignedUrl, error: genSignedError } =
      await supabase.storage
        .from('room-photos')
        .createSignedUrl(generatedPath, 3600);

    if (genSignedError || !generatedSignedUrl?.signedUrl) {
      throw new Error(
        'Failed to create URL for the generated image.'
      );
    }

    // Update database record.
    const { data: updated, error: updateError } =
      await supabase
        .from('design_previews')
        .update({
          generated_image_path: generatedPath,
          generation_status: 'completed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', designRecordId)
        .select()
        .single();

    if (updateError || !updated) {
      throw new Error(
        'Failed to save the generated design.'
      );
    }

    // Return successful response.
    return jsonResponse({
      success: true,
      design: updated,
      generated_image_url: generatedSignedUrl.signedUrl,
    });

  } catch (err) {
    console.error('Room makeover error:', err);

    const errorMessage =
      err instanceof Error
        ? err.message
        : 'Unknown server error.';

    // Update failed status.
    if (supabase && designRecordId) {
      await supabase
        .from('design_previews')
        .update({
          generation_status: 'failed',
          error_message: errorMessage.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq('id', designRecordId);
    }

    return jsonResponse(
      {
        error: 'Room makeover generation failed.',
        details: errorMessage,
      },
      500
    );
  }
});
