import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { access, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { initializeWorkspaceStorage, openWorkspaceStorage, registerTopic } from '@mochi/storage';
import type { WorkspaceState } from '@mochi/contracts';
import { createWorkspaceManager } from './workspace-manager.js';

const linuxDescribe = describe.skipIf(process.platform !== 'linux');

linuxDescribe('createWorkspaceManager', () => {
  let root: string;
  let userDataPath: string;
  let selectedPath: string | undefined;
  let chooseDirectory: () => Promise<string | undefined>;
  let stateChanges: (state: WorkspaceState) => void;
  let manager: ReturnType<typeof createWorkspaceManager>;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mochi-workspace-manager-'));
    userDataPath = join(root, 'user-data');
    selectedPath = undefined;
    chooseDirectory = vi.fn(async () => selectedPath);
    stateChanges = vi.fn();
    manager = createWorkspaceManager({ userDataPath, chooseDirectory, onStateChanged: stateChanges });
  });

  afterEach(async () => {
    await manager.close();
    await rm(root, { recursive: true, force: true });
  });

  it('starts unconfigured when no application settings exist', async () => {
    await expect(manager.initialize()).resolves.toEqual({ status: 'unconfigured' });
  });

  it('initializes a newly selected directory and persists its canonical path', async () => {
    selectedPath = join(root, 'new-workspace');
    await mkdir(selectedPath);

    const state = await manager.selectWorkspace();

    expect(state).toMatchObject({
      status: 'ready',
      workspacePath: selectedPath,
      topics: [],
      unavailableTopics: [],
    });
    const settings = JSON.parse(
      await readFile(join(userDataPath, 'settings.json'), 'utf8'),
    ) as { schemaVersion: number; workspacePath: string };
    expect(settings).toEqual({ schemaVersion: 1, workspacePath: selectedPath });
    await expect(access(join(selectedPath, '.mochi', 'workspace.json'))).resolves.toBeUndefined();
  });

  it('restores a saved Workspace without opening the directory picker', async () => {
    const workspacePath = join(root, 'saved-workspace');
    await mkdir(workspacePath);
    const context = await initializeWorkspaceStorage(workspacePath);
    await context.close();
    await mkdir(userDataPath, { recursive: true });
    await writeFile(
      join(userDataPath, 'settings.json'),
      JSON.stringify({ schemaVersion: 1, workspacePath }),
    );

    const state = await manager.initialize();

    expect(state).toMatchObject({ status: 'ready', workspacePath });
    expect(chooseDirectory).not.toHaveBeenCalled();
  });

  it('rejects overlapping Workspace selections and keeps persisted and active paths consistent', async () => {
    let resolveSelection: (path: string | undefined) => void = () => undefined;
    vi.mocked(chooseDirectory).mockImplementation(
      () => new Promise<string | undefined>((resolve) => {
        resolveSelection = resolve;
      }),
    );

    const selectedWorkspacePath = join(root, 'selected-workspace');
    await mkdir(selectedWorkspacePath);
    const firstSelection = manager.selectWorkspace();

    await vi.waitFor(() => {
      expect(chooseDirectory).toHaveBeenCalledOnce();
    });

    await expect(manager.selectWorkspace()).rejects.toThrow(
      /workspace selection is already in progress/i,
    );
    expect(chooseDirectory).toHaveBeenCalledOnce();

    resolveSelection(selectedWorkspacePath);
    const state = await firstSelection;
    const settings = JSON.parse(
      await readFile(join(userDataPath, 'settings.json'), 'utf8'),
    ) as { schemaVersion: number; workspacePath: string };

    expect(state).toMatchObject({
      status: 'ready',
      workspacePath: selectedWorkspacePath,
    });
    expect(manager.getState()).toEqual(state);
    expect(settings).toEqual({
      schemaVersion: 1,
      workspacePath: selectedWorkspacePath,
    });
  });

  it('keeps first-run state unchanged when the native picker is cancelled', async () => {
    await expect(manager.selectWorkspace()).resolves.toEqual({ status: 'unconfigured' });
    await expect(access(userDataPath)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('reports a missing saved Workspace without opening the picker', async () => {
    const workspacePath = join(root, 'workspace-that-was-moved');
    await mkdir(userDataPath, { recursive: true });
    await writeFile(
      join(userDataPath, 'settings.json'),
      JSON.stringify({ schemaVersion: 1, workspacePath }),
    );

    const state = await manager.initialize();

    expect(state).toMatchObject({ status: 'unavailable', workspacePath });
    await expect(access(workspacePath)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(chooseDirectory).not.toHaveBeenCalled();
  });

  it('does not initialize Storage automatically when a saved Workspace loses its .mochi directory', async () => {
    const workspacePath = join(root, 'missing-storage');
    await mkdir(workspacePath);
    await mkdir(userDataPath, { recursive: true });
    await writeFile(
      join(userDataPath, 'settings.json'),
      JSON.stringify({ schemaVersion: 1, workspacePath }),
    );

    const state = await manager.initialize();

    expect(state).toMatchObject({
      status: 'unavailable',
      workspacePath,
      code: 'ERR_WORKSPACE_NOT_INITIALIZED',
    });
    await expect(access(join(workspacePath, '.mochi'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('refreshes Renderer state after the Storage watcher reconciles a Topic directory rename', async () => {
    const workspacePath = join(root, 'watched-workspace');
    await mkdir(workspacePath);
    selectedPath = workspacePath;
    await manager.selectWorkspace();

    const topicId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    const topicDirectory = join(workspacePath, 'topic-folder');
    await mkdir(topicDirectory);
    const context = await openWorkspaceStorage(workspacePath);
    try {
      await registerTopic(
        context,
        {
          schemaVersion: 1,
          id: topicId,
          name: 'Watcher integration',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        'topic-folder',
      );
    } finally {
      await context.close();
    }

    await rename(topicDirectory, join(workspacePath, 'renamed-topic'));

    await vi.waitFor(() => {
      expect(manager.getState()).toMatchObject({
        status: 'ready',
        topics: [{ id: topicId, name: 'Watcher integration' }],
      });
    }, { timeout: 5000 });
    expect(stateChanges).toHaveBeenCalled();
  });

  it('does not replace the active Workspace when a selected directory is invalid', async () => {
    const currentPath = join(root, 'current-workspace');
    await mkdir(currentPath);
    selectedPath = currentPath;
    const currentState = await manager.selectWorkspace();
    const settingsBefore = await readFile(join(userDataPath, 'settings.json'), 'utf8');

    const invalidPath = join(root, 'invalid-workspace');
    await mkdir(invalidPath);
    await writeFile(join(invalidPath, '.mochi'), 'not a directory');
    selectedPath = invalidPath;

    await expect(manager.selectWorkspace()).rejects.toThrow();
    expect(manager.getState()).toEqual(currentState);
    await expect(readFile(join(userDataPath, 'settings.json'), 'utf8')).resolves.toBe(
      settingsBefore,
    );
  });

  it('surfaces malformed settings without silently overwriting them', async () => {
    await mkdir(userDataPath, { recursive: true });
    const settingsPath = join(userDataPath, 'settings.json');
    const malformed = JSON.stringify({
      schemaVersion: 1,
      workspacePath: '/work/mochi',
      unexpected: true,
    });
    await writeFile(settingsPath, malformed);

    const state = await manager.initialize();

    expect(state).toMatchObject({ status: 'error' });
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(malformed);
  });
  it('keeps the active Workspace when replacing application settings fails', async () => {
    const currentPath = join(root, 'current-workspace');
    await mkdir(currentPath);
    selectedPath = currentPath;
    const currentState = await manager.selectWorkspace();
    const settingsPath = join(userDataPath, 'settings.json');
    const settingsBefore = await readFile(settingsPath, 'utf8');

    await rm(settingsPath);
    await mkdir(settingsPath);
    const replacementPath = join(root, 'replacement-workspace');
    await mkdir(replacementPath);
    selectedPath = replacementPath;

    await expect(manager.selectWorkspace()).rejects.toThrow(
      /unable to persist the selected mochi workspace/i,
    );
    expect(manager.getState()).toEqual(currentState);
    expect(await readdir(userDataPath)).toEqual(['settings.json']);

    await rm(settingsPath, { recursive: true });
    await writeFile(settingsPath, settingsBefore);
  });

  it('does not activate a Workspace when shutdown occurs while the native picker is open', async () => {
    let resolveSelection: (path: string | undefined) => void = () => undefined;
    chooseDirectory = vi.fn(
      () => new Promise<string | undefined>((resolve) => {
        resolveSelection = resolve;
      }),
    );
    const pendingSelection = manager.selectWorkspace();

    await manager.close();
    const selectedPathAfterClose = join(root, 'selected-after-close');
    resolveSelection(selectedPathAfterClose);

    await expect(pendingSelection).rejects.toThrow(/manager is closed/i);
    await expect(access(selectedPathAfterClose)).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('closes the active Workspace and rejects selection after shutdown', async () => {
    const workspacePath = join(root, 'workspace-before-close');
    await mkdir(workspacePath);
    selectedPath = workspacePath;
    await manager.selectWorkspace();

    await manager.close();

    await expect(manager.selectWorkspace()).rejects.toThrow(/manager is closed/i);
    expect(chooseDirectory).toHaveBeenCalledOnce();
  });

});
