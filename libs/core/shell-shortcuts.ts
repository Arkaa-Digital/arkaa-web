import { Injectable } from '@angular/core';
import { type ScreenShortcuts, type ShellShortcutActions, ShortcutMap } from './shortcuts';

/**
 * BR-SHL-06: the shell owns one ShortcutMap; screens register Ctrl+N / Ctrl+S handlers here
 * while they are active and call the returned function when they are destroyed.
 */
@Injectable({ providedIn: 'root' })
export class ShellShortcuts {
  private map: ShortcutMap | null = null;
  private readonly pending: ScreenShortcuts[] = [];

  /** Called once by the shell layout with its own actions. */
  attach(actions: ShellShortcutActions): ShortcutMap {
    this.map = new ShortcutMap(actions);
    for (const screen of this.pending.splice(0)) this.map.register(screen);
    return this.map;
  }

  register(screen: ScreenShortcuts): () => void {
    if (this.map) return this.map.register(screen);
    this.pending.push(screen);
    return () => {
      const index = this.pending.indexOf(screen);
      if (index >= 0) this.pending.splice(index, 1);
    };
  }
}
