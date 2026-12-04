// Credits for every bundled asset: author, licence, link and changes made (CC BY / CC BY-SA attribution).
const ASSETS = [
  { name: "Rubatone source code", author: "The Rubatone authors", licence: "MIT", licenceUrl: "https://opensource.org/license/mit", link: "", linkText: "", changes: "Original work." },
  { name: "Ode to Joy (example piece)", author: "Melody by L. van Beethoven (public domain); arrangement by the Rubatone authors", licence: "MIT", licenceUrl: "https://opensource.org/license/mit", link: "", linkText: "", changes: "Simplified to a Grade 1-3 sight-reading arrangement in C five-finger position." },
  { name: "Moonlight Sonata, 1st movement, bars 1-6 (example piece)", author: "L. van Beethoven; Mutopia Project piece 276, maintained by Stewart Holmes (source: Berners 1908)", licence: "CC BY-SA 2.5", licenceUrl: "https://creativecommons.org/licenses/by-sa/2.5/", link: "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=276", linkText: "Mutopia Project", changes: "Shortened to the opening bars and converted from MIDI to MusicXML with note timings snapped to a 1/24-beat grid. This file stays under CC BY-SA 2.5; the app code is a separate work under MIT." },
  { name: "Clair de Lune, bars 1-5 (example piece)", author: "C. Debussy; Mutopia Project piece 1778, maintained by Keith OHara (source: E. Fromont 1905)", licence: "Public domain", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/", link: "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1778", linkText: "Mutopia Project", changes: "Shortened to the opening bars and converted from MIDI to MusicXML with note timings snapped to a 1/24-beat grid." },
  { name: "Salamander Grand Piano V3 (piano sounds)", author: "Alexander Holm", licence: "CC BY 3.0", licenceUrl: "https://creativecommons.org/licenses/by/3.0/", link: "https://archive.org/details/SalamanderGrandPianoV3", linkText: "archive.org", changes: "A subset (every minor third, A0 to C8) in MP3 format as hosted by Tone.js; pitch-shifted in your browser to reach the notes in between." },
];

export function Credits() {
  return (
    <section className="panel credits">
      <h1>Credits and licences</h1>
      <p>Rubatone's code is MIT licensed. The assets below keep their own licences.</p>
      <table>
        <thead><tr><th>Asset</th><th>Author</th><th>Licence</th><th>Link</th><th>Changes</th></tr></thead>
        <tbody>
          {ASSETS.map((a) => (
            <tr key={a.name}>
              <td>{a.name}</td>
              <td>{a.author}</td>
              <td><a href={a.licenceUrl} target="_blank" rel="noreferrer">{a.licence}</a></td>
              <td>{a.link ? <a href={a.link} target="_blank" rel="noreferrer">{a.linkText}</a> : "This repository"}</td>
              <td>{a.changes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
