import { useEffect, useState } from "react";
import { HandSizeCheck } from "../handsize/HandSize";
import { KeyCheck } from "../keycheck/KeyCheck";
import { Practice } from "../practice/Practice";
import { useSettings } from "./settings";

type Route = "home" | "hand" | "keys" | "practice";
const routeOf = (full: string): Route => { const h = full.split("?")[0]; return (h === "#/hand" ? "hand" : h === "#/keys" ? "keys" : h === "#/practice" ? "practice" : "home"); };

export function App() {
  const [route, setRoute] = useState<Route>(routeOf(location.hash));
  const [settings, update] = useSettings();
  useEffect(() => {
    const on = () => setRoute(routeOf(location.hash));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return (
    <div className="app">
      <header className="top">
        <a href="#/" className="brand"><BrandIcon />Rubatone</a>
        <nav>
          <a href="#/hand" className={route === "hand" ? "on" : ""}>Hand size</a>
          <a href="#/keys" className={route === "keys" ? "on" : ""}>Keyboard check</a>
          <a href="#/practice" className={route === "practice" ? "on" : ""}>Practise</a>
        </nav>
        <div id="top-slot" className="top-slot" />
        <span className="seg handpick" role="radiogroup" aria-label="Hand size">
          {(["small", "medium", "large"] as const).map((s) => (
            <button key={s} role="radio" aria-checked={(settings.handSize ?? "medium") === s} className={(settings.handSize ?? "medium") === s ? "on" : ""} onClick={() => update({ handSize: s })}>{s[0]!.toUpperCase() + s.slice(1)}</button>
          ))}
        </span>
      </header>
      <main>
        {route === "home" && <Home handSize={settings.handSize} />}
        {route === "hand" && <HandSizeCheck settings={settings} update={update} />}
        {route === "keys" && <KeyCheck settings={settings} update={update} />}
        {route === "practice" && <Practice settings={settings} update={update} />}
      </main>
      <footer className="foot">Piano: Salamander Grand (CC BY 3.0). Scores: Mutopia Project, see the <a href="https://github.com/gitgithan/rubatone#license" target="_blank" rel="noreferrer">licence table</a>. Fonts: Space Grotesk, JetBrains Mono (OFL).</footer>
    </div>
  );
}

function Home({ handSize }: { handSize: string | null }) {
  return (
    <section className="home">
      <h1>Learn the real piece, <em>on the keyboard you already have.</em></h1>
      <p className="lead">Rubatone reads a printed score, thins it into layers you can actually play, fingers it for your hand, and trains you on your computer keyboard: one key for each finger.</p>
      <Stitch />
      <div className="cards">
        <a className="card" href="#/hand">
          <span className="step">1</span>
          <h2>Measure your hand</h2>
          <p>Lay your hand on real-size piano keys on your screen. Fingering adapts to an octave, ninth or tenth reach.</p>
          <span className="go">{handSize ? `Done: ${handSize}` : "Start"} →</span>
        </a>
        <a className="card" href="#/keys">
          <span className="step">2</span>
          <h2>Check your keyboard</h2>
          <p>Fingers play A S D F and J K L ; with both thumbs on Space. See whether your keyboard registers all nine together.</p>
          <span className="go">Start →</span>
        </a>
        <a className="card" href="#/practice">
          <span className="step">3</span>
          <h2>Practise a piece</h2>
          <p>Pick an example or upload a PDF. Start with fewer notes, see the fingering before you play, then play it and get a bar-by-bar report.</p>
          <span className="go">Start →</span>
        </a>
      </div>
    </section>
  );
}

/** The idea in one picture: ten fingers on piano keys, stitched to nine computer keys (the thumbs share Space). */
function Stitch() {
  // White keys C D E F G A B C D E; a black key follows C, D, F, G, A (and C, D again).
  const keys = ["A", "S", "D", "F", "␣", "␣", "J", "K", "L", ";"];
  const blackAfter = new Set([0, 1, 3, 4, 5, 7, 8]);
  return (
    <>
      <div className="stitch" aria-hidden="true">
        {keys.map((k, i) => (
          <span key={i} style={{ display: "contents" }}>
            <span className={`pk ${k === "␣" ? "thumb" : ""}`}><b>{k === "␣" ? "space" : k}</b></span>
            {blackAfter.has(i) && <span className="pk blk" />}
          </span>
        ))}
      </div>
      <p className="stitch-cap">left hand 5 4 3 2 · both thumbs on space · right hand 2 3 4 5</p>
    </>
  );
}

/** A note with a 1 above it: the finger. */
function BrandIcon() {
  return (
    <svg className="brandicon" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#7c6cf0" />
      <text x="16" y="12" textAnchor="middle" fontFamily="Space Grotesk Variable, system-ui, sans-serif" fontWeight="700" fontSize="12" fill="#fff">1</text>
      <ellipse cx="12" cy="25" rx="4.6" ry="3.4" transform="rotate(-20 12 25)" fill="#fff" />
      <path d="M15.8 24.2V14.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15.8 14.5c1.2 3.2 5.6 3.6 5.6 7.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
