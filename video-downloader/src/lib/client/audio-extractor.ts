import { sanitizeFilename } from "@/lib/client/formatters";

export const MAX_CLIENT_MEDIA_BYTES = 40 * 1024 * 1024; // 40 MB

export type ExtractionStage = "fetching" | "encoding" | "downloading";

export interface AudioExtractionProgress {
  stage: ExtractionStage;
  label: string;
  percent: number; // 0..100
}

export interface AudioExtractionResult {
  filename: string;
  format: "mp3" | "wav";
  sizeBytes: number;
}

function floatToInt16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[i] ?? 0));
    output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return output;
}

function encodeWavFallback(audioBuffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch]?.[i] ?? 0));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

async function encodeMp3WithLame(
  audioBuffer: AudioBuffer,
  onEncodePercent: (percent: number) => void
): Promise<Blob> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const channels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const sampleRate = audioBuffer.sampleRate;
  const kbps = 128;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const leftPcm = floatToInt16(audioBuffer.getChannelData(0));
  const rightPcm =
    channels > 1 ? floatToInt16(audioBuffer.getChannelData(1)) : undefined;

  const blockSize = 1152;
  const totalSamples = leftPcm.length;
  const chunks: Uint8Array[] = [];

  for (let i = 0; i < totalSamples; i += blockSize) {
    const leftChunk = leftPcm.subarray(i, i + blockSize);
    const rightChunk = rightPcm?.subarray(i, i + blockSize);
    const mp3buf =
      channels > 1 && rightChunk
        ? encoder.encodeBuffer(leftChunk, rightChunk)
        : encoder.encodeBuffer(leftChunk);

    if (mp3buf.length > 0) {
      chunks.push(new Uint8Array(mp3buf));
    }

    // Yield periodically to keep mobile UI responsive
    if ((i / blockSize) % 40 === 0) {
      const ratio = Math.min(1, i / Math.max(1, totalSamples));
      onEncodePercent(Math.round(ratio * 100));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const endBuf = encoder.flush();
  if (endBuf.length > 0) {
    chunks.push(new Uint8Array(endBuf));
  }

  onEncodePercent(100);
  return new Blob(chunks as BlobPart[], { type: "audio/mpeg" });
}

async function fetchMediaBytesWithLimit(
  proxyToken: string,
  onProgress: (percent: number) => void
): Promise<ArrayBuffer> {
  const response = await fetch(
    `/api/v1/media-proxy?token=${encodeURIComponent(proxyToken)}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );

  if (!response.ok) {
    let message = "Gagal mengambil media dari proxy.";
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string };
      };
      if (errJson?.error?.message) {
        message = errJson.error.message;
      }
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }

  const contentLengthHeader = response.headers.get("content-length");
  const totalBytes = contentLengthHeader
    ? Number.parseInt(contentLengthHeader, 10)
    : 0;
  if (Number.isFinite(totalBytes) && totalBytes > MAX_CLIENT_MEDIA_BYTES) {
    throw new Error(
      "Ukuran video melebihi batas maksimal 40 MB untuk ekstraksi audio."
    );
  }

  if (!response.body) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_CLIENT_MEDIA_BYTES) {
      throw new Error(
        "Ukuran video melebihi batas maksimal 40 MB untuk ekstraksi audio."
      );
    }
    onProgress(100);
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      received += value.byteLength;
      if (received > MAX_CLIENT_MEDIA_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error(
          "Ukuran video melebihi batas maksimal 40 MB untuk ekstraksi audio."
        );
      }
      chunks.push(value);
      if (totalBytes > 0) {
        onProgress(Math.min(99, Math.round((received / totalBytes) * 100)));
      }
    }
  }

  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onProgress(100);
  return merged.buffer;
}

/**
 * Extracts audio track directly in the browser from a signed proxy video stream.
 * Encodes to MP3 using @breezystack/lamejs (no SharedArrayBuffer / COOP-COEP required),
 * with pure-TypeScript WAV fallback if MP3 encoding fails.
 */
export async function extractAndDownloadAudio(options: {
  proxyToken: string;
  title: string;
  onProgress: (progress: AudioExtractionProgress) => void;
}): Promise<AudioExtractionResult> {
  const { proxyToken, title, onProgress } = options;

  onProgress({
    stage: "fetching",
    label: "Mengambil media...",
    percent: 5,
  });

  const videoBuffer = await fetchMediaBytesWithLimit(proxyToken, (pct) => {
    onProgress({
      stage: "fetching",
      label: "Mengambil media...",
      percent: Math.round(5 + pct * 0.4), // 5..45
    });
  });

  onProgress({
    stage: "encoding",
    label: "Mengekstrak audio MP3...",
    percent: 48,
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Browser ini tidak mendukung Web Audio API untuk ekstraksi audio.");
  }

  const audioContext = new AudioCtx();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await audioContext.decodeAudioData(videoBuffer.slice(0));
  } catch {
    throw new Error(
      "Trek audio tidak ditemukan atau codec video tidak didukung oleh browser."
    );
  } finally {
    await audioContext.close().catch(() => {});
  }

  let outputBlob: Blob;
  let outputFormat: "mp3" | "wav" = "mp3";

  try {
    outputBlob = await encodeMp3WithLame(audioBuffer, (pct) => {
      onProgress({
        stage: "encoding",
        label: "Mengekstrak audio MP3...",
        percent: Math.round(50 + pct * 0.45), // 50..95
      });
    });
  } catch {
    // Fallback to pure-TS WAV encoder if MP3 encoding fails
    outputFormat = "wav";
    outputBlob = encodeWavFallback(audioBuffer);
  }

  onProgress({
    stage: "downloading",
    label: "Mengunduh...",
    percent: 98,
  });

  const filename = sanitizeFilename(title, outputFormat);
  const blobUrl = URL.createObjectURL(outputBlob);

  try {
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Release memory promptly right after triggering download
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1_000);
  }

  onProgress({
    stage: "downloading",
    label: "Mengunduh...",
    percent: 100,
  });

  return {
    filename,
    format: outputFormat,
    sizeBytes: outputBlob.size,
  };
}
