export interface Example { id: string; title: string; composer: string; level: string; file: string; source: string }
export const EXAMPLES: Example[] = [
  { id: "minuet", title: "Minuet in G", composer: "C. Petzold (Anna Magdalena Bach notebook)", level: "Easy · Baroque", file: "/examples/minuet_in_g.musicxml", source: "Opening bars 1-8 · Mutopia Project, public domain" },
  { id: "moonlight", title: "Moonlight Sonata, 1st movement", composer: "L. van Beethoven", level: "Middle · Classical", file: "/examples/moonlight_sonata_mvt1.musicxml", source: "Opening bars 1-6 · Mutopia Project, CC BY-SA 2.5" },
  { id: "nocturne", title: "Nocturne in E-flat, Op. 9 No. 2", composer: "F. Chopin", level: "Middle-Harder · Romantic", file: "/examples/chopin_nocturne_op9_2.musicxml", source: "Opening bars 1-4 · Mutopia Project, CC BY-SA 3.0" },
  { id: "clair", title: "Clair de Lune", composer: "C. Debussy", level: "Harder · 20th century", file: "/examples/clair_de_lune.musicxml", source: "Opening bars 1-5 · Mutopia Project, public domain" },
  { id: "octaves", title: "Octave Climb", composer: "Hand-size demo", level: "Study · compare small and large hands", file: "/examples/octave_climb.musicxml", source: "4 bars written for Rubatone (MIT). A large hand takes black-key octaves with 1-4; a small hand needs 1-5." },
];
