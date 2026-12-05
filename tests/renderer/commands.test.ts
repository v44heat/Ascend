import { describe, expect, it } from 'vitest';
import { buildCommands, filterCommands } from '../../src/renderer/src/features/search/commands';
import { PAGES } from '../../src/renderer/src/navigation';

describe('search commands', () => {
  const commands = buildCommands();

  it('offers every page', () => {
    for (const page of PAGES) {
      expect(commands.some((command) => command.id === `page:${page.id}`)).toBe(true);
    }
  });

  it('matches all words in any order', () => {
    expect(filterCommands(commands, 'theme light')[0]?.id).toBe('theme:light');
  });

  it('ranks label matches above keyword matches', () => {
    expect(filterCommands(commands, 'habits')[0]?.id).toBe('page:habits');
  });

  it('returns nothing for unknown text', () => {
    expect(filterCommands(commands, 'zzzz')).toEqual([]);
  });
});
