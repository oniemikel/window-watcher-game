export const CONFIG = {
  // シフト・ルール設定
  SHIFT_DURATION: 75.0,
  MAX_MISTAKES: 3,
  SPAWN_INTERVAL: 1.05,
  ANOMALY_RATIO: 0.42,
  PERSON_SCALE: 0.78,

  // スコア配分
  SCORE_ANOMALY: 150,
  SCORE_CIVILIAN_PENALTY: -100,

  // 落下トラップ設定
  TRAP_DELAY: 0.85,
  TRAP_RADIUS: 2.2,
  PANIC_RADIUS: 8.5,

  // 小石誘導設定
  PEBBLE_RADIUS: 7.0,
  PEBBLE_COOLDOWN: 0.55,

  // サーモレンズ設定
  THERMO_DRAIN_RATE: 32,
  THERMO_RECHARGE_RATE: 22,

  // カメラ設定（斜めから横の広がりを見渡すワイド画角）
  CAMERA_POS: { x: 0, y: 14.5, z: 24.5 },
  CAMERA_LOOK: { x: 0, y: 0.4, z: -2.0 },
  FOV_NORMAL: 56,
  FOV_ZOOM: 20,
  HITSTOP_DURATION: 0.055,

  // 壁登りホラー設定（手前歩道の奥側ライン・狙いやすい位置）
  WALL_Z: 13.5,
  BREACH_HEIGHT: 14.2,
};
