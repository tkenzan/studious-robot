#!/usr/bin/env node
/**
 * update-velocity.js
 *
 * Calculates the learning velocity for a closed issue and updates
 * the learning_velocity_ema in .data/user_state.json.
 *
 * Usage:
 *   node scripts/update-velocity.js <issue_number> <created_at> <closed_at>
 *
 * Formula:
 *   velocity = KL / log(solve_time_minutes)
 *   ema_new  = alpha * velocity + (1 - alpha) * ema_old
 */

const fs = require('fs');
const path = require('path');

const STATE_FILE = path.join(__dirname, '..', '.data', 'user_state.json');

function main() {
  const [issueNumber, createdAt, closedAt] = process.argv.slice(2);

  if (!issueNumber || !createdAt || !closedAt) {
    console.error('Usage: node update-velocity.js <issue_number> <created_at> <closed_at>');
    process.exit(1);
  }

  const createdMs = new Date(createdAt).getTime();
  const closedMs = new Date(closedAt).getTime();
  const solveTimeMinutes = (closedMs - createdMs) / (1000 * 60);

  if (solveTimeMinutes <= 0) {
    console.error('solve_time must be positive (closed_at must be after created_at)');
    process.exit(1);
  }

  const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));

  const KL = state.kl_constant || 1.0;
  const alpha = state.ema_alpha || 0.3;

  // Enforce a minimum of 1 minute to keep velocity in a reasonable range.
  const effectiveMinutes = Math.max(solveTimeMinutes, 1);
  const velocity = KL / Math.log(effectiveMinutes + 1);

  const prevEma = state.learning_velocity_ema || 0;
  // Seed the EMA with the first velocity value; apply the EMA formula thereafter.
  const newEma = state.total_issues_closed === 0
    ? velocity
    : alpha * velocity + (1 - alpha) * prevEma;

  state.learning_velocity_ema = newEma;
  state.total_issues_closed = (state.total_issues_closed || 0) + 1;
  state.history = state.history || [];
  state.history.push({
    issue_number: Number(issueNumber),
    created_at: createdAt,
    closed_at: closedAt,
    solve_time_minutes: solveTimeMinutes,
    velocity: velocity,
    ema_after: newEma
  });

  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');

  console.log(`Issue #${issueNumber} closed`);
  console.log(`  solve_time : ${solveTimeMinutes.toFixed(2)} min`);
  console.log(`  velocity   : ${velocity.toFixed(6)}`);
  console.log(`  ema        : ${newEma.toFixed(6)}`);
}

main();
