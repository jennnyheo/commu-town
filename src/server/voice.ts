import { AccessToken, TrackSource } from "livekit-server-sdk";
import type { VoiceGrant } from "../shared/talk";
// .env를 먼저 읽는다.
import "./ports";

// 개발할 때는 이 PC의 음성 서버만 쓴다. 키는 scripts/voice-server.mjs와 같은 값이다.
// 배포할 때는 .env에 적은 LiveKit을 쓴다.
const production = process.env.NODE_ENV === "production";
const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
const url = production ? LIVEKIT_URL : null;
const apiKey = production ? LIVEKIT_API_KEY : "devkey";
const apiSecret = production ? LIVEKIT_API_SECRET : "metaverse-office-local-development-only";
export const voiceReady = !production || Boolean(url && apiKey && apiSecret);

/** 음성·화상 서버 입장권. 마이크, 카메라, 화면 공유만 보낼 수 있다. */
export async function createVoiceGrant(
  roomId: string,
  sessionId: string,
  name: string,
): Promise<VoiceGrant> {
  if (!voiceReady || !apiKey || !apiSecret) return { ok: false };
  const token = new AccessToken(apiKey, apiSecret, { identity: sessionId, name, ttl: "5m" });
  token.addGrant({
    room: `world-${roomId}`,
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [
      TrackSource.MICROPHONE,
      TrackSource.CAMERA,
      TrackSource.SCREEN_SHARE,
      TrackSource.SCREEN_SHARE_AUDIO,
    ],
    canPublishData: false,
  });
  return { ok: true, token: await token.toJwt(), url: url ?? null };
}
