/** Bind the profile editor to the raw input and width helpers shipped by Pi. */
import {
  decodeKittyPrintable, fuzzyFilter, isKeyRelease, parseKey, truncateToWidth, visibleWidth,
} from "@mariozechner/pi-tui";
import { rawPickerTui, type LoadPickerTui } from "./model-picker.js";

export const loadPiPickerTui: LoadPickerTui = () => rawPickerTui({
  truncateToWidth,
  visibleWidth,
  fuzzyFilter,
  parseKey,
  isKeyRelease,
  decodePrintableKey: decodeKittyPrintable,
});
