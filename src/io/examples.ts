export interface Example { id: string; title: string; composer: string; level: "Easy" | "Middle" | "Harder"; file: string; source: string }
export const EXAMPLES: Example[] = [
  { id: "ode", title: "Ode to Joy", composer: "L. van Beethoven", level: "Easy", file: "/examples/ode_to_joy.musicxml", source: "Our arrangement (MIT) of a public-domain melody" },
  { id: "moonlight", title: "Moonlight Sonata, 1st movement", composer: "L. van Beethoven", level: "Middle", file: "/examples/moonlight_sonata_mvt1.musicxml", source: "Opening bars 1-6 · Mutopia Project, CC BY-SA 2.5" },
  { id: "clair", title: "Clair de Lune", composer: "C. Debussy", level: "Harder", file: "/examples/clair_de_lune.musicxml", source: "Opening bars 1-5 · Mutopia Project, public domain" },
];
