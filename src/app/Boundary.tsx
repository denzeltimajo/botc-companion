import { Component, lazy, useEffect, type ComponentType, type ReactNode } from 'react';
import { Cta } from '../ui/Controls';

/** Part of the app did not arrive. Reloading usually helps. */
class MissingFile extends Error {}

/** Like `lazy`, but a file that fails to load can be told apart from a mistake in the app. */
export const fetched = <P extends object>(load: () => Promise<ComponentType<P>>) =>
  lazy(() =>
    load().then(
      (component) => ({ default: component }),
      () => Promise.reject(new MissingFile()),
    ),
  );

/** Goes next to a page. Runs only once that page is really on screen. */
export function Arrived() {
  useEffect(() => window.belfry?.loaded(), []);
  return null;
}

/** Stands in for a page that could not be loaded or shown. The game itself is saved, so starting the page again is safe. */
export class Boundary extends Component<{ children: ReactNode }, { problem: 'none' | 'retrying' | 'missing' | 'broken' }> {
  override state = { problem: 'none' as const };

  static getDerivedStateFromError(error: unknown) {
    return { problem: error instanceof MissingFile ? (window.belfry?.again() ? 'retrying' : 'missing') : 'broken' };
  }

  override render() {
    const problem: string = this.state.problem;
    if (problem === 'none') return this.props.children;
    if (problem === 'retrying') return null;
    return (
      <main className="join-page grain">
        <h1 className="display join-page__title">
          <span>Lost</span> <span>the thread</span>
        </h1>
        <p role="alert">
          {problem === 'missing' ? 'This page did not load completely. Check your connection.' : 'Something went wrong on this page. Nothing is lost, the game is saved.'}
        </p>
        <div className="join-page__foot">
          <Cta icon="turn" onClick={() => window.belfry?.retry()}>
            Try again
          </Cta>
        </div>
      </main>
    );
  }
}
