import type { NormalizedMediaResult, PlatformId } from "@/types/media";

export interface ProviderExtractInput {
  url: string;
  platform: Exclude<PlatformId, "unknown">;
  requestId: string;
  signal?: AbortSignal;
}

export interface MediaProvider {
  readonly name: string;
  extract(input: ProviderExtractInput): Promise<NormalizedMediaResult>;
}
