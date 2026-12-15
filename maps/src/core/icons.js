// core/icons.js — the icon library (icons/icons.json, baked by tools/bake-icons.js) behind one lookup.
import { must } from "./errors.js";

export function makeIconLib(json) {
  must(json && json.format === 1 && Array.isArray(json.icons), "not an icon library of format 1", { format: json && json.format });
  const byId = new Map(), groups = new Map(json.groups.map(g => [g.id, g]));
  for (const ic of json.icons) {
    const b = ic.bbox, g = groups.get(ic.group);
    must(g, "an icon names a group the library does not list", { icon: ic.id, group: ic.group });
    const extent = Math.max(b[2] - b[0], b[3] - b[1]);
    byId.set(ic.id, {
      id: ic.id, group: ic.group, name: ic.name, word: ic.word, bbox: b, variants: ic.variants,
      extent,                                                            // the icon's longest side, in its own units
      trueSize: g.metresPerUnit ? extent * g.metresPerUnit : null        // metres, where the old project drew it at a real size
    });
  }
  return {
    pens: json.pens, palettes: json.palettes, groups: json.groups,
    has: id => byId.has(id),
    get(id) { const ic = byId.get(id); must(ic, "unknown icon", { icon: id }); return ic; },
    inGroup: group => [...byId.values()].filter(i => i.group === group)
  };
}
