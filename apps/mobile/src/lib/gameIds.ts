/**
 * What a player's ID looks like on each platform. Keep in step with clean_game_id() in the database, which has the last word.
 * The shape can be checked here; that the account is really theirs is confirmed when the game reports the same player.
 */
export const GAME_IDS: Record<string, { label: string; example: string; help: string; ok: RegExp }> = {
  steam: { label: 'Steam ID or profile link', example: 'e.g. 76561198000000000', help: 'Your 17-digit SteamID, custom profile name, or profile link.', ok: /^(7656119\d{10}|(?!\d{17}$)[A-Za-z0-9_-]{2,32})$/ },
  playstation: { label: 'PSN Online ID', example: 'e.g. xKiller99', help: '3 to 16 letters, numbers, - or _, starting with a letter.', ok: /^[A-Za-z][A-Za-z0-9_-]{2,15}$/ },
  xbox: { label: 'Gamertag', example: 'e.g. Major Nelson#1234', help: 'Up to 15 characters, with the # number if you have one.', ok: /^\p{L}[\p{L}\p{N} ]{0,14}(#\d{1,5})?$/u },
  nintendo_switch: { label: 'Friend code or Nintendo ID', example: 'e.g. SW-1234-5678-9012', help: 'The friend code on your Switch profile page.', ok: /^(?!SW[- ]?\d)[A-Za-z0-9][A-Za-z0-9_.-]{5,19}$/ },
  oculus_vr: { label: 'Meta Quest username', example: 'e.g. VRplayer1', help: '2 to 25 letters, numbers, dots, - or _.', ok: /^[A-Za-z0-9][A-Za-z0-9_.-]{1,24}$/ },
  android: { label: 'Player name or ID in the game', example: 'e.g. player_one', help: 'As shown in the game or your Google Play Games profile.', ok: /^[^\s<>][^<>]{1,59}$/ },
  ios: { label: 'Player name or ID in the game', example: 'e.g. player_one', help: 'As shown in the game or your Game Center profile.', ok: /^[^\s<>][^<>]{1,59}$/ },
  web: { label: 'Player name or ID in the game', example: 'e.g. player_one', help: 'The name you sign in to the game with.', ok: /^[^\s<>][^<>]{1,59}$/ },
};

/** What is wrong with an ID, or null when it fits the platform. */
export function gameIdProblem(platform: string, value: string): string | null {
  const rule = GAME_IDS[platform];
  let v = value.trim();
  if (!rule || !v) return null;
  if (platform === 'steam') v = v.match(/steamcommunity\.com\/(?:id|profiles)\/([^/?#]+)/)?.[1] ?? v;
  if (platform === 'nintendo_switch' && /^(SW[- ]?)?\d{4}[- ]?\d{4}[- ]?\d{4}$/i.test(v)) return null;
  return rule.ok.test(v) ? null : rule.help;
}

export const isGameCategory = (category?: string | null) => /^(gaming|games?)$/i.test((category ?? '').trim());

/** The platforms a game can be played on. All of them when its owner has not said. */
export function gamePlatforms(c: any): string[] {
  const on = [
    c.steam_url && 'steam', c.playstation_url && 'playstation', c.xbox_url && 'xbox', c.oculus_url && 'oculus_vr', c.nintendo_url && 'nintendo_switch',
    (c.android_url || c.android_package_name) && 'android', (c.ios_url || c.ios_bundle_id) && 'ios', c.web_url && 'web',
  ].filter(Boolean) as string[];
  return on.length ? on : Object.keys(GAME_IDS);
}

/** The server explains format and "already used" problems itself; this covers adding a second ID for one platform. */
export const gameAccountError = (e: any) =>
  e?.code === '23505' ? 'You already added an ID for this platform. Edit it instead.' : e?.message || 'Could not save your game ID';
