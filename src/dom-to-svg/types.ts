export interface ConversionOptions {
  /**
   * Include DOM elements styles
   * Can greatly affect performance if enabled,
   * because it uses getComputedStyle to obtain styles of the element
   */
  includeStyles?: boolean;
  // fontFormatPreference?: string;
  cacheBust?: boolean;
  fetchOptions?: RequestInit;
  fallbackUrl?: string;
  filter?: (element: Element) => boolean;

  width?: number;
  height?: number;
  [key: string]: any;
}

export interface ResourceCache {
  [key: string]: string;
}

export interface CssTextCache {
  [key: string]: { url: string; cssText: string };
}

export type CssTextCacheItem = CssTextCache[string];

export interface ElementHandler {
  clone(element: Element): Promise<Element>;
}
