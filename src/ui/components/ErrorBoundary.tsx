import { Component, type ReactNode } from 'react';
import type { Game } from '../../game/game';

interface Props {
  game: Game;
  onExit: () => void;
  children: ReactNode;
}
interface State {
  error: Error | null;
  saved: string;
}

/** Keeps a HUD bug from taking the factory down: shows the error and offers to save, retry or exit. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, saved: '' };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error): void {
    console.error('[FORGE] UI error', error);
  }

  render() {
    const { error, saved } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="splash">
        <div className="logo">FORGE</div>
        <div className="error">Something went wrong in the interface: {error.message}</div>
        <div className="muted small">The simulation itself is intact. Save your factory before continuing.</div>
        <div className="row">
          <button
            className="btn primary"
            onClick={() =>
              this.props.game
                .save(this.props.game.saveName + ' (recovered)')
                .then(() => this.setState({ saved: 'Saved.' }))
                .catch((e: Error) => this.setState({ saved: `Save failed: ${e.message}` }))
            }
          >
            Save factory
          </button>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Try to continue
          </button>
          <button className="btn danger" onClick={this.props.onExit}>
            Exit to title
          </button>
        </div>
        {saved && <div className="small">{saved}</div>}
      </div>
    );
  }
}
