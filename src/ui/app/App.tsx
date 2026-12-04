import { useEffect, useState } from "react";
import { HandSizeCheck } from "../handsize/HandSize";
import { KeyCheck } from "../keycheck/KeyCheck";
import { useSettings } from "./settings";

type Route = "home" | "hand" | "keys";
const routeOf = (h: string): Route => (h === "#/hand" ? "hand" : h === "#/keys" ? "keys" : "home");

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
        <a href="#/" className="brand">Rubatone</a>
        <nav>
          <a href="#/hand" className={route === "hand" ? "on" : ""}>Hand size</a>
          <a href="#/keys" className={route === "keys" ? "on" : ""}>Keyboard check</a>
        </nav>
        <span className="chip">{settings.handSize ? `Hand: ${settings.handSize}` : "Hand size not set"}</span>
      </header>
      <main>
        {route === "home" && <Home handSize={settings.handSize} />}
        {route === "hand" && <HandSizeCheck settings={settings} update={update} />}
        {route === "keys" && <KeyCheck />}
      </main>
    </div>
  );
}

function Home({ handSize }: { handSize: string | null }) {
  return (
    <section className="home">
      <h1>Get a piece into your hands faster.</h1>
      <p className="lead">Rubatone reads a score, thins it out into layers you can actually play, shows a fingering that fits your hand before you start, and trains rhythm and finger order on your computer keyboard.</p>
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
      </div>
    </section>
  );
}
