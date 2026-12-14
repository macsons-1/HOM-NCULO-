export interface GraphicsLifecycleCallbacks {
  onPause: () => void;
  onResume: () => void;
  onContextLost: (event: Event) => void;
  onContextRestored: () => void;
}

export class GraphicsLifecycleManager {
  private isPaused = false;
  private isContextLost = false;
  private disposed = false;
  private canvas: HTMLCanvasElement | null = null;
  private callbacks: GraphicsLifecycleCallbacks;

  constructor(callbacks: GraphicsLifecycleCallbacks) {
    this.callbacks = callbacks;
    if (typeof document !== 'undefined') {
      this.isPaused = Boolean(document.hidden);
    }
  }

  public attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.handleWindowBlur);
      window.addEventListener('focus', this.handleWindowFocus);
    }
    if (this.canvas) {
      this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
      this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    }
  }

  public isSuspended(): boolean {
    return this.disposed || this.isPaused || this.isContextLost;
  }

  public setVisibilityStateForTest(hidden: boolean): void {
    if (hidden && !this.isPaused) {
      this.isPaused = true;
      this.callbacks.onPause();
    } else if (!hidden && this.isPaused) {
      this.isPaused = false;
      if (!this.isContextLost && !this.disposed) {
        this.callbacks.onResume();
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.handleWindowBlur);
      window.removeEventListener('focus', this.handleWindowFocus);
    }
    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }
    this.canvas = null;
  }

  private handleVisibilityChange = (): void => {
    if (this.disposed || typeof document === 'undefined') return;
    if (document.hidden) {
      if (!this.isPaused) {
        this.isPaused = true;
        this.callbacks.onPause();
      }
    } else if (this.isPaused) {
      this.isPaused = false;
      if (!this.isContextLost) {
        this.callbacks.onResume();
      }
    }
  };

  private handleWindowBlur = (): void => {
    if (this.disposed || typeof document === 'undefined') return;
    if (document.hidden && !this.isPaused) {
      this.isPaused = true;
      this.callbacks.onPause();
    }
  };

  private handleWindowFocus = (): void => {
    if (this.disposed || typeof document === 'undefined') return;
    if (!document.hidden && this.isPaused) {
      this.isPaused = false;
      if (!this.isContextLost) {
        this.callbacks.onResume();
      }
    }
  };

  private handleContextLost = (event: Event): void => {
    if (this.disposed) return;
    event.preventDefault();
    this.isContextLost = true;
    this.callbacks.onContextLost(event);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.isContextLost = false;
    if (!this.isPaused) {
      this.callbacks.onContextRestored();
    }
  };
}
