import type { KeyboardFit } from "../../core/keyneeds";
import { KEYMAP } from "../../core/keymap";

const names = (keys: string[]) => keys.map((k) => KEYMAP[k]?.label ?? k).join(" + ");
const testLink = (keys: string[]) => `#/keys?pin=${keys.join(",")}`;

/** Heads-up on whether this keyboard can register the key combinations a passage needs (R5.7). */
export function KeyboardFitView({ fit, max }: { fit: KeyboardFit; max: number | null }) {
  const checked = max !== null;
  if (fit.maxNeeded < 2) return <div className="kbfit ok">⌨ One key at a time: any keyboard works.</div>;
  const worst = fit.untested[0];
  if (!checked) return (
    <div className="kbfit">⌨ Needs up to <b>{fit.maxNeeded} keys</b> at once. Not checked on this keyboard yet. <a href={testLink(worst?.keys ?? [])}>Check now</a></div>
  );
  if (fit.overMax) return (
    <div className="kbfit bad">⌨ Needs <b>{fit.maxNeeded} keys</b> at once; your keyboard registered at most {max} in the check.
      <ul><li>Try a lower layer, or one hand at a time.</li><li>Or use an external keyboard with N-key rollover (most gaming keyboards).</li></ul>
      {worst && <a href={testLink(worst.keys)}>Test {names(worst.keys)}</a>}
    </div>
  );
  if (fit.untested.length > 0) return (
    <div className="kbfit warn">⌨ {fit.untested.length} key combination{fit.untested.length > 1 ? "s" : ""} not tested yet
      (bar{worst!.bars.length > 1 ? "s" : ""} {worst!.bars.slice(0, 4).join(", ")}): <a href={testLink(worst!.keys)}>test {names(worst!.keys)}</a>
    </div>
  );
  return <div className="kbfit ok">⌨ Up to {fit.maxNeeded} keys at once: all registered on your keyboard ✓</div>;
}
