export type BoardTab = 'first' | 'best';

/** Small Phaser-free state core shared by tactical overlays and node tests. */
export class OverlayState {
  private openState = false;
  private tabState: BoardTab = 'first';

  get isOpen(): boolean {
    return this.openState;
  }

  get tab(): BoardTab {
    return this.tabState;
  }

  open(initialTab: BoardTab = 'first'): void {
    this.openState = true;
    this.tabState = initialTab;
  }

  selectTab(tab: BoardTab): void {
    if (!this.openState) return;
    this.tabState = tab;
  }

  close(): void {
    this.openState = false;
  }
}

export function boardEmptyMessage(rowCount: number): string | null {
  return rowCount === 0 ? 'NO RUNS LOGGED — FLY THE SECTOR TO CLAIM RANK 1' : null;
}
