import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

interface LiveKitGrant {
  roomJoin: boolean;
  room: string;
  canPublish: boolean;
  canSubscribe: boolean;
  canPublishData: boolean;
  roomAdmin?: boolean;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signLiveKitJwt(
  apiKey: string,
  apiSecret: string,
  identity: string,
  displayName: string,
  video: LiveKitGrant,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: apiKey,
    sub: identity,
    name: displayName,
    nbf: now - 10,
    exp: now + 60 * 60 * 2, // 2-hour token lifetime
    video,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(apiSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    const livekitApiKey = Deno.env.get('LIVEKIT_API_KEY');
    const livekitApiSecret = Deno.env.get('LIVEKIT_API_SECRET');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Supabase environment variables are not configured.' }, 500);
    }

    if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
      return jsonResponse(
        { error: 'LiveKit credentials (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are missing.' },
        500,
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Missing Authorization header.' }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid or expired user session.' }, 401);
    }

    const { roomId } = (await req.json().catch(() => ({}))) as { roomId?: string };
    if (!roomId) {
      return jsonResponse({ error: 'roomId is required.' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const userId = userData.user.id;

    const [{ data: profile }, { data: room }] = await Promise.all([
      adminClient
        .from('profiles')
        .select('id, display_name, username, role, is_suspended')
        .eq('id', userId)
        .maybeSingle(),
      adminClient
        .from('live_rooms')
        .select('id, host_id, status, is_subscriber_only, max_participants, livekit_room_name')
        .eq('id', roomId)
        .maybeSingle(),
    ]);

    if (!profile || profile.is_suspended) {
      return jsonResponse({ error: 'Account is suspended or profile unavailable.' }, 403);
    }

    if (!room) {
      return jsonResponse({ error: 'Live room not found.' }, 404);
    }

    if (room.status === 'ended') {
      return jsonResponse({ error: 'This live room has already ended.' }, 410);
    }

    const isHost = room.host_id === userId;
    const isModOrAdmin = profile.role === 'admin' || profile.role === 'moderator';

    if (room.is_subscriber_only && !isHost && !isModOrAdmin) {
      const nowIso = new Date().toISOString();
      const [{ data: activeSub }, { data: activeTrial }] = await Promise.all([
        adminClient
          .from('subscriptions')
          .select('id')
          .eq('user_id', userId)
          .eq('status', 'active')
          .gt('expires_at', nowIso)
          .limit(1)
          .maybeSingle(),
        adminClient
          .from('user_trials')
          .select('id')
          .eq('user_id', userId)
          .gt('expires_at', nowIso)
          .limit(1)
          .maybeSingle(),
      ]);

      if (!activeSub && !activeTrial) {
        return jsonResponse(
          { error: 'An active subscription or 30-minute trial is required for this room.' },
          403,
        );
      }
    }

    const { data: participant } = await adminClient
      .from('room_participants')
      .select('role')
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .is('left_at', null)
      .maybeSingle();

    const effectiveRole = isHost ? 'host' : (participant?.role ?? 'listener');
    const canPublish = effectiveRole === 'host' || effectiveRole === 'speaker';

    const token = await signLiveKitJwt(
      livekitApiKey,
      livekitApiSecret,
      userId,
      profile.display_name || profile.username || 'Member',
      {
        roomJoin: true,
        room: room.livekit_room_name,
        canPublish,
        canSubscribe: true,
        canPublishData: true,
        roomAdmin: isHost || isModOrAdmin,
      },
    );

    return jsonResponse({
      token,
      wsUrl: livekitUrl,
      roomName: room.livekit_room_name,
      role: effectiveRole,
      canPublish,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse({ error: message }, 500);
  }
});
