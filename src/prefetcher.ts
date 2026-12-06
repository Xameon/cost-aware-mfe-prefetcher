import type {
  PrefetcherOptions,
  PrefetchGraph,
  PrefetchStrategy,
  ScoredCandidate,
} from './types.js';

type ResolvedPrefetcherOptions = Required<
  Omit<PrefetcherOptions, 'onPrefetch'>
> &
  Pick<PrefetcherOptions, 'onPrefetch'>;

const DEFAULT_OPTIONS: Omit<
  Required<Omit<PrefetcherOptions, 'onPrefetch'>>,
  'remoteEntryUrls'
> = {
  moduleSizes: {},
  minProbability: 0.25,
  highProbabilityBypass: 0.75,
  maxStandardSizeKb: 300,
  fallbackSizeBytes: 100_000,
  idleTimeoutMs: 300,
  fallbackDelayMs: 30,
  respectNetworkConditions: true,
};

export class CostAwarePrefetcher {
  private readonly options: ResolvedPrefetcherOptions;
  private readonly injectedUrls = new Set<string>();

  constructor(options: PrefetcherOptions) {
    this.options = {
      ...DEFAULT_OPTIONS,
      ...options,
      moduleSizes: {
        ...DEFAULT_OPTIONS.moduleSizes,
        ...options.moduleSizes,
      },
    };
  }

  public evaluateCandidates(
    graph: PrefetchGraph,
    prevRoute: string,
    currentRoute: string,
  ): ScoredCandidate[] {
    const bigramKey = `${prevRoute}->${currentRoute}`;
    const candidates =
      graph.bigrams[bigramKey] ?? graph.unigrams[currentRoute] ?? {};
    const scored: ScoredCandidate[] = [];

    for (const [route, probability] of Object.entries(candidates)) {
      if (!(route in this.options.remoteEntryUrls) || route === currentRoute) {
        continue;
      }

      const sizeBytes =
        graph.moduleSizes[route] ??
        this.options.moduleSizes[route] ??
        this.options.fallbackSizeBytes;
      const sizeKb = sizeBytes / 1024;
      const utilityScore = probability / Math.log10(sizeKb + 10);

      scored.push({ route, probability, sizeKb, utilityScore });
    }

    return scored
      .filter(({ probability, sizeKb }) => {
        const meetsProb = probability >= this.options.minProbability;
        const withinBudget =
          sizeKb <= this.options.maxStandardSizeKb ||
          probability >= this.options.highProbabilityBypass;
        return meetsProb && withinBudget;
      })
      .sort((a, b) => b.utilityScore - a.utilityScore);
  }

  public prefetch(
    strategy: PrefetchStrategy,
    graph: PrefetchGraph | undefined,
    prevRoute: string,
    currentRoute: string,
  ): string[] {
    if (strategy === 'none') {
      return [];
    }

    if (this.options.respectNetworkConditions && this.isConstrainedNetwork()) {
      return [];
    }

    if (strategy === 'all') {
      const targets = Object.keys(this.options.remoteEntryUrls).filter(
        (route) => route !== currentRoute,
      );
      this.schedule(() => targets.forEach((route) => this.injectLink(route)));
      return targets;
    }

    if (!graph) {
      return [];
    }

    const targets = this.evaluateCandidates(graph, prevRoute, currentRoute).map(
      (item) => item.route,
    );
    this.schedule(() => targets.forEach((route) => this.injectLink(route)));
    return targets;
  }

  public reset(): void {
    this.injectedUrls.clear();
    if (typeof document === 'undefined') {
      return;
    }

    document
      .querySelectorAll('link[rel="prefetch"][data-mfe-prefetch="true"]')
      .forEach((el) => el.remove());
  }

  private injectLink(route: string): void {
    if (typeof document === 'undefined') {
      return;
    }

    const href = this.options.remoteEntryUrls[route];
    if (!href || this.injectedUrls.has(href)) {
      return;
    }

    this.injectedUrls.add(href);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'script';
    link.crossOrigin = 'anonymous';
    link.dataset.mfePrefetch = 'true';
    link.dataset.mfeRoute = route;
    link.href = href;
    document.head.appendChild(link);

    this.options.onPrefetch?.(route, href);
  }

  private schedule(task: () => void): void {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(task, { timeout: this.options.idleTimeoutMs });
      return;
    }
    setTimeout(task, this.options.fallbackDelayMs);
  }

  private isConstrainedNetwork(): boolean {
    if (typeof navigator === 'undefined') {
      return false;
    }
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    return Boolean(
      nav.connection?.saveData || nav.connection?.effectiveType === '2g',
    );
  }
}
