export interface Example { id: string; title: string; composer: string; level: "Easy" | "Middle" | "Harder"; file: string; source: string }
export const EXAMPLES: Example[] = [
  { id: "bach", title: "Minuet in B-flat, BWV Anh. 118", composer: "J. S. Bach", level: "Easy", file: "/examples/bach_minuet_anh118.musicxml", source: "Mutopia Project, public domain" },
  { id: "burgmuller", title: "L'Arabesque, Op. 100 No. 2", composer: "J. F. F. Burgmüller", level: "Middle", file: "/examples/burgmuller_arabesque_op100.musicxml", source: "Mutopia Project, public domain" },
  { id: "chopin", title: "Prelude in E minor, Op. 28 No. 4", composer: "F. Chopin", level: "Harder", file: "/examples/chopin_prelude_op28_4.musicxml", source: "Mutopia Project, public domain" },
];
