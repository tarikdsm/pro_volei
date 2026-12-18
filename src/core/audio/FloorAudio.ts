interface FootPlayer {
  readonly velocity: { x: number; z: number };
  readonly pos: { z: number };
  readonly jumpY: number;
}
export type FootContact = 'start' | 'brake' | 'land';
interface FloorSink {
  footstep(pan: number, intensity: number, contact: FootContact): void;
}

/** Som no arranque, na freada e na aterrissagem. Só o movimento mais forte dispara
 * em cada intervalo, mesmo quando a equipe inteira muda de formação ao mesmo tempo. */
export class FloorAudio {
  private readonly previous = new WeakMap<FootPlayer, { fast: boolean; air: boolean }>();
  private cooldown = 0;
  constructor(private readonly sink: FloorSink) {}

  update(players: readonly FootPlayer[], dt: number, active: boolean): void {
    if (dt <= 0) return;
    this.cooldown = Math.max(0, this.cooldown - dt);
    let pan = 0;
    let intensity = 0;
    let contact: FootContact = 'start';
    for (const player of players) {
      const speed = Math.hypot(player.velocity.x, player.velocity.z);
      const old = this.previous.get(player);
      const fast = speed > (old?.fast ? 1.3 : 3.5);
      const air = player.jumpY > (old?.air ? 0.02 : 0.15);
      if (old) {
        const landed = old.air && !air;
        const turned = old.fast !== fast && !air;
        const amount = landed ? 1 : turned ? (fast ? 0.71 : 0.52) : 0;
        if (amount > intensity) {
          intensity = amount;
          pan = player.pos.z / 6;
          contact = landed ? 'land' : fast ? 'start' : 'brake';
        }
        old.fast = fast;
        old.air = air;
      } else this.previous.set(player, { fast, air });
    }
    if (!active || this.cooldown > 0 || intensity === 0) return;
    this.cooldown = 0.26;
    this.sink.footstep(pan, intensity, contact);
  }
}
