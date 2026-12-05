// Pussels egna låtar (originalmusik): lugna och glada, för att pyssla i lugn och ro.
// Samma format som ../yatzy/songs.js och spelas av shared/music.js. '.' = paus, '-' = håll kvar tonen.
export const SONGS = {
  // Som en speldosa: harpa och ljus melodi.
  speldosa: {
    name: 'Speldosan',
    bpm: 84,
    chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'C'],
    lead: `E5 - G5 - C6 - G5 -
           A5 - - - E5 - C5 -
           F5 - A5 - C6 - A5 -
           G5 - - - D5 - B4 -
           E5 - G5 - C6 - D6 -
           E6 - D6 - C6 - A5 -
           F5 - G5 - A5 - G5 F5
           E5 - - - C5 - - -`,
    leadWave: 'sine', leadVol: 0.08, arp: 'harp', bass: 'long', echo: 0.5,
  },
  // Glad och studsig, men lugn: som att gunga en solig dag.
  gunga: {
    name: 'Gungan',
    bpm: 92,
    chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C'],
    lead: `A4 - C5 - F5 - E5 C5
           G4 - - - C5 - E5 -
           D5 - F5 - A5 - G5 F5
           D5 - - - Bb4 - - -
           A4 - C5 - F5 - A5 -
           G5 - E5 - C5 - E5 -
           D5 - C5 - Bb4 - D5 -
           C5 - - - - - . .`,
    leadWave: 'triangle', leadVol: 0.075, arp: 'pluck', bass: 'long', pad: true, echo: 0.4,
  },
};
export const FIRST_SONG = 'speldosa';
