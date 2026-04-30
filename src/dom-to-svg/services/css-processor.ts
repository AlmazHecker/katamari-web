import { urlRegex, fontSrcRegex, fontUrlFormatRegex } from "../utils/regex";
import { isDataUrl } from "../utils/dom";
import { cssTextCache } from "../utils/cache";
import { CssTextCacheItem } from "../types";
import { fetchAndCacheResource } from "../utils/resource.ts";
import { getMimeTypeFromUrl } from "../utils/MIME-type.ts";
import { OPTIONS } from "@/core/physics/options.ts";

export class CssProcessor {
  async processStyles(element: Element) {
    let processedCss: string | null = null;

    if (OPTIONS.includeStyles) {
      processedCss = await this.getProcessedStyles(element);
    }

    if (processedCss) {
      const styleElement = document.createElement("style");
      styleElement.appendChild(document.createTextNode(processedCss));
      element.firstChild
        ? element.insertBefore(styleElement, element.firstChild)
        : element.appendChild(styleElement);
    }
  }

  private async getProcessedStyles(element: Element) {
    const styleSheets = await this.collectStyleSheets(element);

    const styles = await Promise.all(
      styleSheets.map((sheet) =>
        CssProcessor.processUrlsInCss(
          sheet.cssText,
          sheet.parentStyleSheet?.href || null,
        ),
      ),
    );
    return styles.join("\n");
  }

  private async collectStyleSheets(element: Element) {
    if (!element.ownerDocument) throw Error("No owner document");

    const cssRules: CSSRule[] = [];

    const styleSheets = element.ownerDocument.styleSheets;
    for (let i = 0, length = styleSheets.length; i < length; i++) {
      const rules = await this.processStyleSheet(styleSheets[i]);
      cssRules.push(...rules);
    }
    return cssRules;
  }

  private static async processUrlsInCss(
    cssText: string,
    baseUrl: string | null,
  ) {
    if (cssText.search(urlRegex) === -1) return cssText;
    const filteredCss = this.filterFontSources(
      cssText,
      OPTIONS.fontFormatPreference!,
    );
    return await this.extractUrlsFromCss(filteredCss).reduce(
      (promise, url) =>
        promise.then((currentCss) =>
          this.replaceUrlInCss(currentCss, url, baseUrl),
        ),
      Promise.resolve(filteredCss),
    );
  }

  private static async replaceUrlInCss(
    cssText: string,
    originalUrl: string,
    baseUrl: string | null,
  ) {
    try {
      const absoluteUrl = baseUrl
        ? new URL(originalUrl, baseUrl).toString()
        : originalUrl;
      const mimeType = getMimeTypeFromUrl(originalUrl);
      const processedUrl = await fetchAndCacheResource(absoluteUrl, mimeType);
      return cssText.replace(
        new RegExp(
          `(url\\(['"]?)(${originalUrl.replace(/([.*+?^${}()|\[\]\/\\])/g, "\\$1")})(['"]?\\))`,
          "g",
        ),
        `$1${processedUrl}$3`,
      );
    } catch {
      return cssText;
    }
  }

  private async processStyleSheet(sheet: CSSStyleSheet) {
    // In future we probably can use <template> with style to isolate it.
    let MOUNT_POINT: CSSStyleSheet = null!;
    for (let i = 0; i < document.styleSheets.length; i++) {
      MOUNT_POINT = document.styleSheets.item(i)!;
      if (MOUNT_POINT.href == null) break;
    }

    if (!MOUNT_POINT) throw Error("No mount point");
    try {
      // <link rel='stylesheet' crossorigin > case.
      if (sheet.href && !cssTextCache.has(sheet.href)) {
        await this.initializeCSSStyleSheet(MOUNT_POINT, sheet.href);
        return MOUNT_POINT.cssRules;
      }

      // <style> tag @import statement case
      const tasks: Promise<unknown>[] = [];
      for (let i = 0; i < sheet.cssRules.length; i++) {
        // Accessing cssRules here might throw error because of CORS in the
        // catch statement we are downloading that css file manually
        const rule = sheet.cssRules[i];

        if (rule instanceof CSSImportRule && !cssTextCache.has(rule.href)) {
          tasks.push(this.initializeCSSStyleSheet(MOUNT_POINT, rule.href));
        }
      }

      await Promise.all(tasks);
      return sheet.cssRules;
    } catch {
      // <link rel='stylesheet'> case.
      if (sheet.href && !cssTextCache.has(sheet.href)) {
        await this.initializeCSSStyleSheet(MOUNT_POINT, sheet.href);
      }
      return MOUNT_POINT.cssRules;
    }
  }

  private async initializeCSSStyleSheet(
    mountPoint: CSSStyleSheet,
    newStyleSheetHref: string,
  ) {
    const newStyleSheet = await this.getStyleSheetFromUrl(newStyleSheetHref);
    if (!newStyleSheet) return null; // maybe some exception for easier debugging
    for (let i = 0; i < newStyleSheet.cssRules.length; i++) {
      try {
        const rule = newStyleSheet.cssRules[i];
        // If it's import rule, first check if it's already inserted
        if (rule instanceof CSSImportRule && !cssTextCache.has(rule.href)) {
          // This should be recursive. But for now, just skip.
          console.log("SKIPPING IMPORT RULE", rule);
          continue;
        }

        mountPoint.insertRule(rule.cssText, mountPoint.cssRules.length);
      } catch (e) {
        console.log(e);
      }
    }
  }

  // If CSS is restricted e.g. CORS, try to fetch it and parse manually.
  async fetchStyleSheet(url: string): Promise<CssTextCacheItem> {
    if (cssTextCache.get(url) != null) return cssTextCache.get(url)!;
    const response = await fetch(url);
    const text = await response.text();
    const result = { url, cssText: text };
    cssTextCache.set(url, result);

    return result;
  }

  // async processImportedCss(cssInfo: CssTextCache[number]) {
  //   let css = cssInfo.cssText;
  //   const urlRegex = /url\(["']?([^"')]+)["']?\)/g;
  //   const matches = css.match(/url\([^)]+\)/g) || [];

  //   const promises = matches.map(async (match) => {
  //     let rawUrl = match.replace(urlRegex, "$1");
  //     if (!rawUrl.startsWith("https://")) {
  //       rawUrl = new URL(rawUrl, cssInfo.url).href;
  //     }

  //     const { result: newUrl } = await fetchWithOptions(
  //       rawUrl,
  //       OPTIONS.fetchOptions!,
  //       ({ result }) => ({ result }),
  //     );

  //     css = css.replace(match, `url(${newUrl})`);
  //     return [match, newUrl];
  //   });

  //   await Promise.all(promises);
  //   return css;
  // }

  async getStyleSheetFromUrl(url: string) {
    // 1. Get the text (already cached in your fetchStyleSheet)
    const { cssText } = await this.fetchStyleSheet(url);

    // 2. Create an isolated parser context
    const doc = document.implementation.createHTMLDocument("");
    const style = doc.createElement("style");
    style.textContent = cssText;

    // 3. Attach to the virtual doc to activate the CSSOM
    doc.body.appendChild(style);

    return style.sheet;
  }
  // parseCssRules(cssText: string) {
  //   const doc = document.implementation.createHTMLDocument("");
  //   const styleElement = doc.createElement("style");

  //   styleElement.textContent = cssText;
  //   doc.body.appendChild(styleElement);

  //   doc.body.removeChild(styleElement);

  //   return styleElement.sheet?.cssRules;
  // }

  private static filterFontSources(
    cssText: string,
    preferredFormat: string | null,
  ) {
    return preferredFormat
      ? cssText.replace(fontSrcRegex, (match) => {
          for (;;) {
            const [fullMatch, , format] = fontUrlFormatRegex.exec(match) || [],
              urlMatch = fullMatch,
              fontFormat = format;
            if (!fontFormat) return "";
            if (fontFormat === preferredFormat) return `src: ${urlMatch};`;
          }
        })
      : cssText;
  }

  private static extractUrlsFromCss(cssText: string): string[] {
    const urls: string[] = [];
    cssText.replace(urlRegex, (match: string, _quote: string, url: string) => {
      urls.push(url);
      return match;
    });
    return urls.filter((url) => !isDataUrl(url));
  }

  static async processStyleProperty(property: string, element: HTMLElement) {
    const value = element.style?.getPropertyValue(property);
    if (!value) return false;
    const result = await this.processUrlsInCss(value, null);
    element.style.setProperty(
      property,
      result,
      element.style.getPropertyPriority(property),
    );
    return true;
  }
}
