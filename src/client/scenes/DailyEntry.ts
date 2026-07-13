import Phaser from 'phaser';
import type { DailyResponse, LeaderboardResponse, Nemesis } from '../../shared/api';
import { getDaily, getLeaderboard } from '../net/api';
import type { SectorBoardConfig } from '../ui/screens/viewModels';

type LiveBoards = {
  best: LeaderboardResponse;
  first: LeaderboardResponse;
  week: LeaderboardResponse;
};

function nemesisFromBestBoard(board: LeaderboardResponse): Nemesis | null {
  const own = board.ownRow;
  if (!own || own.time === undefined) return null;
  const ownIndex = board.rows.findIndex((row) => row.userId === own.userId);
  const rival = ownIndex > 0 ? board.rows[ownIndex - 1] : undefined;
  if (!rival || rival.time === undefined) return null;
  return {
    id: rival.userId,
    callsign: rival.callsign ?? 'UNKNOWN',
    isSquadron: Boolean(rival.isSquadron),
    time: rival.time,
    gap: Math.max(0, own.time - rival.time),
  };
}

export class DailyEntry extends Phaser.Scene {
  private loading = false;
  private statusObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('DailyEntry');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0a0e1a);
    void this.loadLiveBoard();
  }

  private async loadLiveBoard(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.renderStatus('ESTABLISHING UPLINK', 'REQUESTING DAILY SECTOR');

    const dailyResult = await getDaily();
    if (!dailyResult.ok) {
      this.loading = false;
      this.renderStatus('UPLINK LOST', 'DAILY SECTOR UNAVAILABLE', true);
      return;
    }

    this.renderStatus('SYNCING BOARDS', 'BEST · FIRST · WEEKLY');
    const [bestResult, firstResult, weekResult] = await Promise.all([
      getLeaderboard({ board: 'best' }),
      getLeaderboard({ board: 'first' }),
      getLeaderboard({ board: 'week' }),
    ]);
    this.loading = false;
    if (!bestResult.ok || !firstResult.ok || !weekResult.ok) {
      this.renderStatus('UPLINK LOST', 'BOARD DATA UNAVAILABLE', true);
      return;
    }

    const daily = dailyResult.data;
    const boards: LiveBoards = {
      best: bestResult.data,
      first: firstResult.data,
      week: weekResult.data,
    };
    this.registry.set('liveBoards', boards);
    this.startSectorBoard(daily, boards);
  }

  private startSectorBoard(daily: DailyResponse, boards: LiveBoards): void {
    const config: SectorBoardConfig = {
      daily,
      board: boards.best,
      nemesis: nemesisFromBestBoard(boards.best),
      onIgnition: () => this.scene.start('Game', { daily }),
    };
    this.scene.start('SectorBoard', config);
  }

  private renderStatus(label: string, detail: string, retry = false): void {
    this.statusObjects.forEach((object) => object.destroy());
    this.statusObjects = [];
    const style = {
      fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
      fontStyle: 'bold',
      letterSpacing: 1,
    } as const;
    this.statusObjects.push(
      this.add.text(190, 255, label, { ...style, fontSize: '24px', color: '#FFB300' }).setOrigin(0.5),
      this.add.text(190, 296, detail, { ...style, fontSize: '11px', color: '#00D4FF' }).setOrigin(0.5),
    );
    if (retry) {
      this.statusObjects.push(
        this.add
          .text(190, 350, 'RETRY', {
            ...style,
            fontSize: '17px',
            color: '#0A0E1A',
            backgroundColor: '#00D4FF',
            padding: { x: 24, y: 14 },
          })
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => void this.loadLiveBoard()),
      );
    }
  }
}
