import {
  CHROMIUM_FULL_VERSION,
  SEC_MS_GEC_VERSION_V2,
  TRUSTED_CLIENT_TOKEN,
  generateSecMsGecToken_V2,
} from "node-edge-tts/dist/drm.js";

const endpoint = "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
const format = "audio-24khz-48kbitrate-mono-mp3";
const maxAudioBytes = 2_000_000;
const decoder = new TextDecoder();
const xmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&apos;", '"': "&quot;" };

function requestId() {
  return crypto.randomUUID().replace(/-/g, "");
}

export async function synthesizeSentence(text: string, voice: string, requestSignal: AbortSignal) {
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(20_000)]);
  const version = CHROMIUM_FULL_VERSION.split(".")[0];
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    TrustedClientToken: TRUSTED_CLIENT_TOKEN,
    ConnectionId: requestId(),
    "Sec-MS-GEC": generateSecMsGecToken_V2(),
    "Sec-MS-GEC-Version": SEC_MS_GEC_VERSION_V2,
  }).toString();

  const response = await fetch(url, {
    headers: {
      Upgrade: "websocket",
      "Sec-WebSocket-Version": "13",
      "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36 Edg/${version}.0.0.0`,
      "Accept-Language": "en-US,en;q=0.9",
      Cookie: `muid=${requestId()};`,
    },
    redirect: "manual",
    signal,
  });
  const socket = response.webSocket;
  if (!socket) throw new Error(`Edge TTS upgrade returned HTTP ${response.status}`);

  const timestamp = new Date().toISOString();
  const locale = voice.slice(0, 5);
  const voiceName = `Microsoft Server Speech Text to Speech Voice (${locale}, ${voice.slice(6)})`;
  const escaped = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, " ")
    .replace(/[&<>"']/g, character => xmlEntities[character]);
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${voiceName}"><prosody pitch="+0Hz" rate="+0%" volume="+0%">${escaped}</prosody></voice></speak>`;
  const config = JSON.stringify({
    context: { synthesis: { audio: {
      outputFormat: format,
      metadataoptions: { sentenceBoundaryEnabled: "false", wordBoundaryEnabled: "false" },
    } } },
  });

  return new Promise<Blob>((resolve, reject) => {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let bytes = 0;
    let completed = false;
    const finish = (error?: Error) => {
      if (completed) return;
      completed = true;
      signal.removeEventListener("abort", abort);
      if (socket.readyState === WebSocket.OPEN) socket.close(1000);
      if (error || !bytes) reject(error ?? new Error("Edge TTS returned no audio"));
      else resolve(new Blob(chunks, { type: "audio/mpeg" }));
    };
    const abort = () => finish(new Error("Edge TTS request was cancelled or timed out"));

    socket.binaryType = "arraybuffer";
    socket.addEventListener("message", ({ data }) => {
      if (completed) return;
      if (typeof data === "string") {
        if (/^Path:turn\.end\r?$/im.test(data.split("\r\n\r\n", 1)[0])) finish();
        return;
      }
      if (!(data instanceof ArrayBuffer) || data.byteLength < 2) {
        finish(new Error("Invalid Edge TTS frame"));
        return;
      }
      const offset = 2 + new DataView(data).getUint16(0);
      if (offset > data.byteLength) {
        finish(new Error("Truncated Edge TTS frame"));
        return;
      }
      const headers = decoder.decode(new Uint8Array(data, 2, offset - 2));
      if (!/^Path:audio\r?$/im.test(headers) || !/^Content-Type:audio\/mpeg\r?$/im.test(headers)) return;
      bytes += data.byteLength - offset;
      if (bytes > maxAudioBytes) finish(new Error("Edge TTS response is too large"));
      else chunks.push(new Uint8Array(data, offset));
    });
    socket.addEventListener("close", () => finish(new Error("Edge TTS closed before the sentence completed")));
    socket.addEventListener("error", () => finish(new Error("Edge TTS connection failed")));
    signal.addEventListener("abort", abort, { once: true });
    try {
      socket.accept();
      if (signal.aborted) {
        abort();
        return;
      }
      socket.send(`X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${config}\r\n`);
      socket.send(`X-RequestId:${requestId()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}\r\nPath:ssml\r\n\r\n${ssml}`);
    } catch {
      finish(new Error("Could not send Edge TTS request"));
    }
  });
}
