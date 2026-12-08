export interface ServiceProvider {
  get(name: string): unknown;
}

export function getService<T = any>(provider: ServiceProvider, name: string): T {
  return provider.get(name) as T;
}