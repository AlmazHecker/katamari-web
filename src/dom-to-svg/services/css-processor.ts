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
    const cssRules = await this.collectCSSRules(element);

    const styles = await Promise.all(
      cssRules.map((rule) =>
        CssProcessor.processUrlsInCss(rule as CSSStyleRule),
      ),
    );

    return styles.join("\n");
  }

  private async collectCSSRules(element: Element) {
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
    cssRule: CSSStyleRule,
  ): Promise<string> {
    if (cssRule instanceof CSSImportRule) return "";

    const baseUrl = cssRule.parentStyleSheet?.href || null;
    let resultText = cssRule.cssText;
    const style = cssRule.style;

    const tasks: Promise<{ original: string; replacement: string }>[] = [];

    const properties = [
      "backgroundImage",
      "background",
      "src",
      "cursor",
      "listStyleImage",
    ];

    for (const prop of properties) {
      const value = style.getPropertyValue(prop);
      if (!value || !value.includes("url(")) continue;

      const urlMatch = value.match(/url\(['"]?([^'"]+?)['"]?\)/);
      if (!urlMatch) continue;

      const originalUrl = urlMatch[1];
      const absoluteUrl = baseUrl
        ? new URL(originalUrl, baseUrl).href
        : originalUrl;

      tasks.push(
        (async () => {
          try {
            const mimeType = getMimeTypeFromUrl(absoluteUrl);
            const processedUrl = await fetchAndCacheResource(
              absoluteUrl,
              mimeType,
            );
            return { original: originalUrl, replacement: processedUrl };
          } catch (e) {
            return { original: originalUrl, replacement: originalUrl };
          }
        })(),
      );
    }

    const replacements = await Promise.all(tasks);

    for (const { original, replacement } of replacements) {
      resultText = resultText.split(original).join(replacement);
    }

    return resultText;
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
    if (!newStyleSheet) return null;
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
  private async fetchStyleSheet(url: string): Promise<CssTextCacheItem> {
    if (cssTextCache.get(url) != null) return cssTextCache.get(url)!;
    const response = await fetch(url);
    const text = await response.text();
    const result = { url, cssText: text };
    cssTextCache.set(url, result);

    return result;
  }

  async getStyleSheetFromUrl(url: string) {
    const { cssText } = await this.fetchStyleSheet(url);

    const doc = document.implementation.createHTMLDocument("");
    const style = doc.createElement("style");
    style.textContent = cssText;

    doc.body.appendChild(style);

    return style.sheet;
  }

  static async processStyleProperty(property: string, element: HTMLElement) {
    const value = element.style?.getPropertyValue(property);
    if (!value) return false;

    element.style.setProperty(
      property,
      value,
      element.style.getPropertyPriority(property),
    );
    return true;
  }
}
