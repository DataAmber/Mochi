import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { WorkspaceState } from '@mochi/contracts';
import { WorkspaceView } from './App.js';

function render(state: WorkspaceState, selecting = false, selectionError: string | null = null): string {
  return renderToStaticMarkup(
    createElement(WorkspaceView, {
      state,
      selecting,
      selectionError,
      onSelect: vi.fn(),
    }),
  );
}

describe('WorkspaceView', () => {
  it('uses compact, wrapping layout styles that remain usable in a narrow mobile window', () => {
    const html = render({ status: 'unconfigured' });
    expect(html).toContain('padding:clamp(16px, 5vw, 32px)');
    expect(html).toContain('flex-wrap:wrap');
  });

  it('explains that first-run Workspace selection is persistent', () => {
    const html = render({ status: 'unconfigured' });
    expect(html).toContain('Set up your Workspace');
    expect(html).toContain('automatically reopen it next time');
    expect(html).toContain('Choose Workspace');
  });

  it('shows the active Workspace, Topics, and Document paths', () => {
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    const state: WorkspaceState = {
      status: 'ready',
      workspacePath: '/work/mochi',
      topics: [{
        id,
        name: 'Release preparation',
        documents: [{ id, path: 'spec.md', format: 'markdown' }],
      }],
      unavailableTopics: [],
    };
    const html = render(state);
    expect(html).toContain('/work/mochi');
    expect(html).toContain('Release preparation');
    expect(html).toContain('spec.md');
    expect(html).toContain('Change Workspace');
  });

  it('shows an explicit recovery action for an unavailable saved Workspace', () => {
    const html = render({
      status: 'unavailable',
      workspacePath: '/work/moved',
      message: 'Workspace directory is missing',
      code: 'ENOENT',
    });
    expect(html).toContain('Workspace unavailable');
    expect(html).toContain('Locate Workspace');
    expect(html).toContain('Workspace directory is missing');
  });

  it('explains unsupported secure Storage platforms without suggesting a fallback', () => {
    const html = render({
      status: 'unavailable',
      workspacePath: '/work/mochi',
      message: 'Secure Workspace storage requires Linux descriptor-relative filesystem operations',
      code: 'ERR_UNSUPPORTED_PLATFORM',
    });
    expect(html).toContain('not currently supported on this operating system');
  });
  it('disables selection while pending and reports a failed selection', () => {
    const html = render(
      { status: 'unconfigured' },
      true,
      'The selected directory could not be opened',
    );
    expect(html).toContain('Opening…');
    expect(html).toContain('disabled=""');
    expect(html).toContain('The selected directory could not be opened');
  });
});
