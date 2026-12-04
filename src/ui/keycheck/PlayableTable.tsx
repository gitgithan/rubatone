import { useEffect, useState } from "react";
import { EXAMPLES } from "../../io/examples";
import { parseMusicXML } from "../../core/score";
import { makeLayer } from "../../core/layers";
import { fingerPiece, forNotes } from "../../core/transfer";
import { assessKeyboard, keyCombos, type KeyboardFit } from "../../core/keyneeds";
import type { LayerLevel, Score } from "../../core/types";
import type { Settings } from "../app/settings";

const LEVELS: LayerLevel[] = [1, 2, 3, 4];

/** Which demo pieces and layers this keyboard can play, from what the keyboard check saved (R5.7). */
export function PlayableTable({ settings }: { settings: Settings }) {
  const [scores, setScores] = useState<{ id: string; title: string; score: Score }[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(EXAMPLES.map(async (e) => ({ id: e.id, title: e.title, score: parseMusicXML(await (await fetch(e.file)).text(), e.title) })))
      .then((xs) => live && setScores(xs)).catch(() => {});
    return () => { live = false; };
  }, []);
  const size = settings.handSize ?? "medium";
  const cell = (fit: KeyboardFit, key: number) => {
    if (fit.maxNeeded < 2) return <td key={key} className="pt-ok">✓ 1 key</td>;
    if (!settings.keyboard) return <td key={key}>{fit.maxNeeded} keys</td>;
    if (fit.overMax) return <td key={key} className="pt-bad">✗ needs {fit.maxNeeded} keys</td>;
    if (fit.untested.length) return <td key={key} className="pt-maybe" title={`${fit.untested.length} key combinations not tried yet`}>? {fit.maxNeeded} keys</td>;
    return <td key={key} className="pt-ok">✓ {fit.maxNeeded} keys</td>;
  };
  if (scores.length === 0) return null;
  return (
    <div className="playable">
      <h3>What you can play on this keyboard</h3>
      <p className="muted">Most keys held at once in each piece and layer (both hands, {size} hand). ✓ registered together in your check · ? not tried yet · ✗ more keys than your keyboard registered. Holding all nine game keys together once, if it registers, makes every piece ✓.</p>
      <table>
        <thead><tr><th>Piece</th>{LEVELS.map((l) => <th key={l}>Layer {l}</th>)}</tr></thead>
        <tbody>
          {scores.map(({ id, title, score }) => {
            const piece = fingerPiece(score, size, {});
            return (
              <tr key={id}><td>{title}</td>{LEVELS.map((l) => {
                const notes = makeLayer(score, l, "both").notes;
                return cell(assessKeyboard(keyCombos(notes, forNotes(piece, notes, size).fingers), settings.keyboard), l);
              })}</tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
