export type PrefetchStrategy = 'none' | 'all' | 'predictive';

export interface NavigationEvent {
  prevRoute: string;
  currentRoute: string;
  nextRoute: string;
  hits?: number;
}

export interface PrefetchGraph {
  bigrams: Record<string, Record<string, number>>;
  unigrams: Record<string, Record<string, number>>;
  moduleSizes: Record<string, number>;
}

export interface PrefetcherOptions {
  remoteEntryUrls: Record<string, string>;
  moduleSizes?: Record<string, number>;
  minProbability?: number;
  highProbabilityBypass?: number;
  maxStandardSizeKb?: number;
  fallbackSizeBytes?: number;
  idleTimeoutMs?: number;
  fallbackDelayMs?: number;
  respectNetworkConditions?: boolean;
  onPrefetch?: (route: string, url: string) => void;
}

export interface ScoredCandidate {
  route: string;
  probability: number;
  sizeKb: number;
  utilityScore: number;
}
