import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { WorkspaceState } from '@mochi/contracts';
import { WorkspaceView } from './App.js';

function render(state: WorkspaceState): string {
  return renderToStaticMarkup(
    createElement(WorkspaceView, {
      state,
      selecting: false,
      selectionError: null,
      onSelect: vi.fn(),
    }),
  );
}

describe('WorkspaceView', () => {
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
});
