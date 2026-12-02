import type { ReactNode } from 'react';
import type { DebugInfo } from '../game/core/GameEngine';

export function DebugOverlay(props: { info: DebugInfo }): ReactNode {
  const d = props.info;
  return (
    <div className="debug-overlay" data-testid="debug-overlay">
      <div>FPS {d.fps.toFixed(0)}</div>
      <div>Frame {d.frameMs.toFixed(1)} ms</div>
      <div>Tick {d.tick}</div>
      <div>Entities {d.entities}</div>
      <div>Bodies {d.bodies}</div>
      <div>Particles {d.particles}</div>
      <div>Collisions {d.collisions}</div>
      <div>Memory {d.memoryMb === null ? 'unavailable' : `${d.memoryMb.toFixed(1)} MB`}</div>
      <div className="bot-states">
        {d.botStates.map((s) => (
          <div key={s}>{s}</div>
        ))}
      </div>
    </div>
  );
}
