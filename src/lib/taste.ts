/**
 * Taste: holders pick the better of two community designs. A design's score is its share of wins with one win and one
 * loss added (so two lucky wins don't beat forty good ones), and it is ranked once it has met at least MIN_GAMES others.
 */
export const MIN_GAMES = 3;
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const tasteScore = (wins: number, games: number) => (wins + 1) / (games + 2);
