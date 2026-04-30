import { ConversionOptions } from "@/dom-to-svg/types";

export const OPTIONS: ConversionOptions = {
  pixelRatio: window.devicePixelRatio,
  backgroundColor: getComputedStyle(document.body).backgroundColor,
  // backgroundColor: "rgb(30,30,30)", // need to change this to use inverted color

  includeStyles: false,
};
