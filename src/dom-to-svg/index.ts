import { ConversionOptions } from "./types";
import { getElementDimensions } from "./utils/dom";
import { ElementCloner } from "./services/element-cloner";
import { CssProcessor } from "./services/css-processor";
import { SvgGenerator } from "./services/svg-generator";

const cssProcessor = new CssProcessor();
const elementCloner = new ElementCloner();
const svgGenerator = new SvgGenerator();
export async function convertElementToSvgDataUrl(
  element: HTMLElement,
  options: ConversionOptions,
): Promise<string> {
  const isDev = import.meta.env.DEV;

  const start = isDev ? performance.now() : 0;

  const { width, height } = getElementDimensions(element, options);

  const t1 = isDev ? performance.now() : 0;
  const clonedElement = await elementCloner.clone(element, options, true);
  const t2 = isDev ? performance.now() : 0;

  await cssProcessor.processStyles(clonedElement!, options);
  const t3 = isDev ? performance.now() : 0;

  await svgGenerator.processElement(clonedElement!, options);
  svgGenerator.applyStylesToClone(clonedElement!, options);
  const t4 = isDev ? performance.now() : 0;

  const result = await svgGenerator.createSvgWithForeignObject(
    clonedElement as HTMLElement,
    width,
    height,
  );

  const end = isDev ? performance.now() : 0;

  if (isDev) {
    console.table({
      "DOM Dimensions": `${(t1 - start).toFixed(2)}ms`,
      "Element Cloning": `${(t2 - t1).toFixed(2)}ms`,
      "CSS Processing": `${(t3 - t2).toFixed(2)}ms`,
      "SVG Generation/Styling": `${(t4 - t3).toFixed(2)}ms`,
      "Data URL Creation": `${(end - t4).toFixed(2)}ms`,
      "Total Execution": `${(end - start).toFixed(2)}ms`,
    });
  }

  return result;
}
