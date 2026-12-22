import type {
  NormalizedMediaResult,
  PlatformId,
  RequestedFormat,
} from "@/types/media";

export interface ProviderExtractInput {
  url: string;
  platform: Exclude<PlatformId, "unknown">;
  requestId: string;
  requestedFormat?: RequestedFormat;
  signal?: AbortSignal;
}

export interface MediaProvider {
  readonly name: string;
  extract(input: ProviderExtractInput): Promise<NormalizedMediaResult>;
}
