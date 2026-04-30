import { OPTIONS } from "@/core/physics/options.ts";

const resourcePromiseCache = new Map<string, Promise<string>>();

export const fetchAndCacheResource = async (
  url: string,
  mimeType: string,
): Promise<string> => {
  const cacheKey = getResourceCacheKey(url, mimeType, OPTIONS.cacheBustingKey);

  const existing = resourcePromiseCache.get(cacheKey);

  if (existing) return existing;

  const fetchPromise = (async () => {
    try {
      let finalUrl = url;
      if (OPTIONS.cacheBust) {
        finalUrl += (/\?/.test(url) ? "&" : "?") + Date.now();
      }

      const response = await fetch(finalUrl, OPTIONS.fetchOptions);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const blob = await response.blob();

      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.error(`Failed to fetch resource: ${url}`, err);
      return OPTIONS.fallbackUrl || "";
    }
  })();

  resourcePromiseCache.set(cacheKey, fetchPromise);
  return fetchPromise;
};

const getResourceCacheKey = (
  url: string,
  mimeType: string,
  cacheKeyPrefix: string,
) => {
  let key = url.replace(/\?.*/, "");
  cacheKeyPrefix && (key = url);
  /ttf|otf|eot|woff2?/i.test(key) && (key = key.replace(/.*\//, ""));
  return mimeType ? `[${mimeType}]${key}` : key;
};

export const createImageFromDataUrl = (
  dataUrl: string,
): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decode = async () => resolve(image);
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.src = dataUrl;
  });
};
