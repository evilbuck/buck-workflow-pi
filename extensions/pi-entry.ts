/** Pi manifest entry: keep the legacy Pi TUI outside OMP's extension import graph. */
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { loadPiPickerTui } from "./buck-models/pi-tui.js";
import { wireExtensions } from "./index.js";

export default function (pi: ExtensionAPI): void {
  wireExtensions(pi, loadPiPickerTui);
}
