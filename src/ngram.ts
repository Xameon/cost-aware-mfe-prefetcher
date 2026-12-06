import type { NavigationEvent, PrefetchGraph } from './types.js';

export class NGramModel {
  private readonly bigramCounts = new Map<string, Map<string, number>>();
  private readonly unigramCounts = new Map<string, Map<string, number>>();
  private readonly moduleSizes: Record<string, number>;

  constructor(moduleSizes: Record<string, number> = {}) {
    this.moduleSizes = { ...moduleSizes };
  }

  public record(event: NavigationEvent): void {
    const weight = event.hits ?? 1;
    const bigramKey = `${event.prevRoute}->${event.currentRoute}`;
    this.increment(this.bigramCounts, bigramKey, event.nextRoute, weight);
    this.increment(
      this.unigramCounts,
      event.currentRoute,
      event.nextRoute,
      weight,
    );
  }

  public recordMany(events: ReadonlyArray<NavigationEvent>): void {
    for (const event of events) {
      this.record(event);
    }
  }

  public setModuleSizes(sizes: Record<string, number>): void {
    Object.assign(this.moduleSizes, sizes);
  }

  public buildGraph(): PrefetchGraph {
    return {
      bigrams: this.normalize(this.bigramCounts),
      unigrams: this.normalize(this.unigramCounts),
      moduleSizes: { ...this.moduleSizes },
    };
  }

  public reset(): void {
    this.bigramCounts.clear();
    this.unigramCounts.clear();
  }

  private increment(
    table: Map<string, Map<string, number>>,
    contextKey: string,
    nextRoute: string,
    weight = 1,
  ): void {
    let bucket = table.get(contextKey);
    if (!bucket) {
      bucket = new Map<string, number>();
      table.set(contextKey, bucket);
    }
    bucket.set(nextRoute, (bucket.get(nextRoute) ?? 0) + weight);
  }

  private normalize(
    table: Map<string, Map<string, number>>,
  ): Record<string, Record<string, number>> {
    const result: Record<string, Record<string, number>> = {};

    for (const [contextKey, bucket] of table.entries()) {
      let total = 0;
      for (const count of bucket.values()) {
        total += count;
      }
      if (total <= 0) continue;

      const probabilities: Record<string, number> = {};
      for (const [nextRoute, count] of bucket.entries()) {
        probabilities[nextRoute] = Number((count / total).toFixed(4));
      }
      result[contextKey] = probabilities;
    }

    return result;
  }
}
