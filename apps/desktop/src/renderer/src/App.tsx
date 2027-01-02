import { useEffect, useState } from 'react';
import type { WorkspaceState } from '@mochi/contracts';

type WorkspaceViewProps = {
  state: WorkspaceState;
  selecting: boolean;
  selectionError: string | null;
  onSelect: () => void;
};

function errorText(state: Extract<WorkspaceState, { status: 'unavailable' | 'error' }>): string {
  if (state.code === 'ERR_UNSUPPORTED_PLATFORM') {
    return 'Secure Workspace storage is not currently supported on this operating system.';
  }
  return state.message;
}

export function WorkspaceView({
  state,
  selecting,
  selectionError,
  onSelect,
}: WorkspaceViewProps) {
  const actionLabel = selecting
    ? 'Opening…'
    : state.status === 'ready'
      ? 'Change Workspace'
      : state.status === 'unavailable'
        ? 'Locate Workspace'
        : 'Choose Workspace';

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 'clamp(16px, 5vw, 32px)', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
        <div>
          <h1>Mochi</h1>
          <p>Local-first workspace for document review.</p>
        </div>
        {state.status === 'ready' && (
          <button type="button" onClick={onSelect} disabled={selecting}>
            {actionLabel}
          </button>
        )}
      </header>

      {state.status === 'unconfigured' && (
        <section>
          <h2>Set up your Workspace</h2>
          <p>Choose a directory once. Mochi will automatically reopen it next time.</p>
          <button type="button" onClick={onSelect} disabled={selecting}>
            {actionLabel}
          </button>
        </section>
      )}

      {state.status === 'ready' && (
        <section>
          <p><strong>Workspace:</strong> <code style={{ overflowWrap: 'anywhere' }}>{state.workspacePath}</code></p>
          {state.topics.length === 0 && <p>No Topics in this Workspace yet.</p>}
          <div>
            {state.topics.map((topic) => (
              <article key={topic.id} style={{ border: '1px solid currentColor', borderRadius: 8, padding: 16, marginTop: 16 }}>
                <h2>{topic.name}</h2>
                {topic.documents.length === 0 ? (
                  <p>No Documents</p>
                ) : (
                  <ul>
                    {topic.documents.map((document) => (
                      <li key={document.id} style={{ overflowWrap: 'anywhere' }}>{document.path}</li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
          {state.unavailableTopics.length > 0 && (
            <section aria-label="Unavailable Topics">
              <h2>Unavailable Topics</h2>
              <ul>
                {state.unavailableTopics.map((topic) => (
                  <li key={topic.topicId}>
                    {topic.directoryName}: {topic.reason === 'missing-directory' ? 'directory missing' : 'relink required'}
                    {topic.candidateDirectoryNames?.length
                      ? ` (candidates: ${topic.candidateDirectoryNames.join(', ')})`
                      : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      )}

      {state.status === 'unavailable' && (
        <section role="alert">
          <h2>Workspace unavailable</h2>
          <p><code>{state.workspacePath}</code></p>
          <p>{errorText(state)}</p>
          <button type="button" onClick={onSelect} disabled={selecting}>
            {actionLabel}
          </button>
        </section>
      )}

      {state.status === 'error' && (
        <section role="alert">
          <h2>Workspace settings error</h2>
          <p>{errorText(state)}</p>
          <button type="button" onClick={onSelect} disabled={selecting}>
            {actionLabel}
          </button>
        </section>
      )}

      {selectionError && <p role="alert">{selectionError}</p>}
    </main>
  );
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>({ status: 'unconfigured' });
  const [selecting, setSelecting] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let receivedStateUpdate = false;
    const unsubscribe = window.mochi.workspace.onStateChanged((nextState) => {
      receivedStateUpdate = true;
      if (mounted) setState(nextState);
    });

    void window.mochi.workspace
      .getState()
      .then((nextState) => {
        if (mounted && !receivedStateUpdate) setState(nextState);
      })
      .catch((error: unknown) => {
        if (mounted && !receivedStateUpdate) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  async function selectWorkspace(): Promise<void> {
    setSelecting(true);
    setSelectionError(null);
    try {
      setState(await window.mochi.workspace.select());
    } catch (error) {
      setSelectionError(error instanceof Error ? error.message : String(error));
    } finally {
      setSelecting(false);
    }
  }

  return (
    <WorkspaceView
      state={state}
      selecting={selecting}
      selectionError={selectionError}
      onSelect={() => void selectWorkspace()}
    />
  );
}
