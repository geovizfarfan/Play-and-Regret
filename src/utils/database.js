/**
 * src/utils/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * PostgreSQL database layer for Play & Regret.
 * Currency: sins
 * Exports: { db, economy, stats, initDB }
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('railway')
    ? { rejectUnauthorized: false }
    : false,
});

// ─── Raw query helpers ────────────────────────────────────────────────────────
const db = {
  async get(sql, params = []) {
    const { rows } = await pool.query(toPostgres(sql), params);
    return rows[0] || null;
  },
  async all(sql, params = []) {
    const { rows } = await pool.query(toPostgres(sql), params);
    return rows;
  },
  async run(sql, params = []) {
    let q = toPostgres(sql);
    // Only append RETURNING id for tables that have a serial id column
    // Tables using user_id or other PKs must not get this appended
    const hasSerialId = /INTO\s+(transactions|bets|bet_entries|jackpot_sessions|jackpot_entries|jackpot_history|shop_inventory|rs_inventory|rs_matches|rs_match_players|rs_schedules|rs_schedule_players)/i;
    if (/^\s*INSERT/i.test(q) && !/RETURNING/i.test(q) && hasSerialId.test(q)) {
      q += ' RETURNING id';
    }
    const { rows, rowCount } = await pool.query(q, params);
    return { rowCount, lastInsertRowid: rows[0]?.id ?? null };
  },
  async exec(sql) {
    await pool.query(sql);
  },
};

function toPostgres(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

// ─── Economy ──────────────────────────────────────────────────────────────────
const economy = {
  async getUser(userId, username) {
    await db.run(
      `INSERT INTO users (user_id, username) VALUES (?, ?)
       ON CONFLICT (user_id) DO UPDATE SET username = EXCLUDED.username`,
      [userId, username]
    );
    return db.get('SELECT * FROM users WHERE user_id = ?', [userId]);
  },

  async getBalance(userId) {
    const row = await db.get('SELECT balance FROM users WHERE user_id = ?', [userId]);
    return row ? Number(row.balance) : 0;
  },

  async addFunds(userId, amount, reason = '') {
    await db.run(
      `UPDATE users SET balance = balance + ?, total_earned = total_earned + ? WHERE user_id = ?`,
      [amount, amount, userId]
    );
    await db.run(
      'INSERT INTO transactions (user_id, amount, reason) VALUES (?, ?, ?)',
      [userId, amount, reason]
    );
  },

  async removeFunds(userId, amount, reason = '') {
    const bal = await this.getBalance(userId);
    if (bal < amount) return false;
    await db.run(
      `UPDATE users SET balance = balance - ?, total_spent = total_spent + ? WHERE user_id = ?`,
      [amount, amount, userId]
    );
    await db.run(
      'INSERT INTO transactions (user_id, amount, reason) VALUES (?, ?, ?)',
      [userId, -amount, reason]
    );
    return true;
  },

  async setFunds(userId, amount) {
    await db.run('UPDATE users SET balance = ? WHERE user_id = ?', [amount, userId]);
  },

  async transfer(fromId, toId, amount, reason = '') {
    const bal = await this.getBalance(fromId);
    if (bal < amount) return false;
    await db.run(
      'UPDATE users SET balance = balance - ?, total_spent = total_spent + ? WHERE user_id = ?',
      [amount, amount, fromId]
    );
    await db.run(
      'UPDATE users SET balance = balance + ?, total_earned = total_earned + ? WHERE user_id = ?',
      [amount, amount, toId]
    );
    return true;
  },

  async claimDaily(userId) {
    const row = await db.get('SELECT last_daily, daily_streak FROM users WHERE user_id = ?', [userId]);
    if (!row) return { success: false, reason: 'no_user' };

    const now      = Date.now();
    const last     = row.last_daily ? new Date(row.last_daily).getTime() : 0;
    const diff     = now - last;
    const cooldown = 24 * 3_600_000;

    if (diff < cooldown) {
      const remaining = cooldown - diff;
      return {
        success: false,
        reason:  'cooldown',
        hours:   Math.floor(remaining / 3_600_000),
        minutes: Math.floor((remaining % 3_600_000) / 60_000),
      };
    }

    const streak = diff < 48 * 3_600_000 ? (Number(row.daily_streak) || 0) + 1 : 1;
    const base   = 100;
    const bonus  = Math.min(streak - 1, 29) * 25; // +25 per streak day, tops out at day 30
    const amount = base + bonus;

    // Streak/cooldown tracking stays local — only balance moves to Veloura now,
    // so this no longer touches balance/total_earned. Callers must credit the
    // currency themselves via guildEconomy.addFunds after this returns.
    await db.run(
      `UPDATE users
       SET last_daily = NOW(), daily_streak = ?
       WHERE user_id = ?`,
      [streak, userId]
    );

    // Weekly gift — every 7th consecutive day
    let weeklyItem = null;
    if (streak > 0 && streak % 7 === 0) {
      const WEEKLY_POOL = ['sin_vacuum', 'shield', 'bomb', 'knife', 'roast', 'super_vacuum', 'detonator'];
      const WEEKLY_WEIGHTS = [25, 25, 20, 20, 20, 8, 7]; // rares (super_vacuum/detonator) are less common
      const total = WEEKLY_WEIGHTS.reduce((a, b) => a + b, 0);
      let roll = Math.random() * total;
      for (let i = 0; i < WEEKLY_POOL.length; i++) {
        roll -= WEEKLY_WEIGHTS[i];
        if (roll <= 0) { weeklyItem = WEEKLY_POOL[i]; break; }
      }
      await this.grantWeeklyItem(userId, weeklyItem, 1);
    }
    return { success: true, amount, streak, weeklyItem };
  },

  async getLeaderboard(limit = 10) {
    return db.all(
      'SELECT user_id, username, balance FROM users ORDER BY balance DESC LIMIT ?',
      [limit]
    );
  },

  async getRegret(userId) {
    const row = await db.get('SELECT regret FROM users WHERE user_id = ?', [userId]);
    return row ? Number(row.regret) : 0;
  },

  async addRegret(userId, amount) {
    await db.run('UPDATE users SET regret = GREATEST(0, regret + ?) WHERE user_id = ?', [amount, userId]);
    return this.getRegret(userId);
  },

  async setRegret(userId, amount) {
    await db.run('UPDATE users SET regret = GREATEST(0, ?) WHERE user_id = ?', [Math.max(0, amount), userId]);
  },

  // ── Weekly streak items ───────────────────────────────────────────────────
  async grantWeeklyItem(userId, itemId, qty = 1) {
    await db.run(
      `INSERT INTO weekly_items (user_id, item_id, qty) VALUES (?, ?, ?)
       ON CONFLICT (user_id, item_id) DO UPDATE SET qty = weekly_items.qty + ?`,
      [userId, itemId, qty, qty]
    );
  },
  async getWeeklyItems(userId) {
    return db.all('SELECT * FROM weekly_items WHERE user_id = ? AND qty > 0 ORDER BY item_id', [userId]);
  },
  async getWeeklyItemQty(userId, itemId) {
    const row = await db.get('SELECT qty FROM weekly_items WHERE user_id = ? AND item_id = ?', [userId, itemId]);
    return row?.qty || 0;
  },
  async useWeeklyItem(userId, itemId) {
    const row = await db.get('SELECT qty FROM weekly_items WHERE user_id = ? AND item_id = ?', [userId, itemId]);
    if (!row || row.qty < 1) return false;
    await db.run('UPDATE weekly_items SET qty = qty - 1 WHERE user_id = ? AND item_id = ?', [userId, itemId]);
    return true;
  },

  // ── Active effects (shield, detonator) ────────────────────────────────────
  async setEffect(userId, effectType, guildId, channelId, durationMs) {
    const expiresAt = durationMs ? new Date(Date.now() + durationMs) : null;
    await db.run(
      `INSERT INTO active_effects (user_id, effect_type, guild_id, channel_id, expires_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, effect_type) DO UPDATE SET guild_id = ?, channel_id = ?, expires_at = ?`,
      [userId, effectType, guildId, channelId, expiresAt, guildId, channelId, expiresAt]
    );
  },
  async getEffect(userId, effectType) {
    const row = await db.get('SELECT * FROM active_effects WHERE user_id = ? AND effect_type = ?', [userId, effectType]);
    if (!row) return null;
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      await this.clearEffect(userId, effectType);
      return null;
    }
    return row;
  },
  async clearEffect(userId, effectType) {
    await db.run('DELETE FROM active_effects WHERE user_id = ? AND effect_type = ?', [userId, effectType]);
  },

  // ── Active game tracking ──────────────────────────────────────────────────
  async trackGameEntry(userId, username, channelId, game, bet) {
    await db.run(
      'INSERT INTO active_game_players (user_id, username, channel_id, game, bet) VALUES ($1,$2,$3,$4,$5)',
      [userId, username, channelId, game, bet]
    ).catch(() => {});
  },
  async untrackGameEntry(userId, channelId) {
    await db.run('DELETE FROM active_game_players WHERE user_id=$1 AND channel_id=$2', [userId, channelId]).catch(() => {});
  },
  async untrackGameChannel(channelId) {
    await db.run('DELETE FROM active_game_players WHERE channel_id=$1', [channelId]).catch(() => {});
  },
  async getPendingRefunds() {
    return db.all('SELECT * FROM active_game_players ORDER BY joined_at ASC');
  },
  async run(sql, params) {
    return db.run(sql, params);
  },
};

// ─── Stats ────────────────────────────────────────────────────────────────────
const stats = {
  async get(userId) {
    let row = await db.get('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run('INSERT INTO user_stats (user_id) VALUES (?) ON CONFLICT DO NOTHING', [userId]);
      row = await db.get('SELECT * FROM user_stats WHERE user_id = ?', [userId]);
    }
    return row || {};
  },

  async increment(userId, field, amount = 1) {
    const allowed = [
      'cuarenta_wins','cuarenta_losses',
      'loteria_wins','loteria_losses',
      'tictactoe_wins','tictactoe_losses','tictactoe_draws',
      'blackjack_wins','blackjack_losses','blackjack_games',
      'cuy_wins','cuy_losses','cuy_games',
      'memory_wins','memory_losses',
      'rumble_wins','rumble_losses','rumble_participations',
    ];
    if (!allowed.includes(field)) return;
    await db.run(
      `INSERT INTO user_stats (user_id, ${field}) VALUES (?, ?)
       ON CONFLICT (user_id) DO UPDATE SET ${field} = user_stats.${field} + ?`,
      [userId, amount, amount]
    );
    if (field.endsWith('_wins'))   await this._updateStreak(userId, true);
    if (field.endsWith('_losses')) await this._updateStreak(userId, false);
  },

  async incrementStreak(userId) { await this._updateStreak(userId, true);  },
  async resetStreak(userId)     { await this._updateStreak(userId, false); },

  async getStreak(userId) {
    const row = await db.get('SELECT win_streak FROM user_stats WHERE user_id = ?', [userId]);
    return row?.win_streak || 0;
  },

  async _updateStreak(userId, won) {
    if (won) {
      await db.run(
        `INSERT INTO user_stats (user_id, win_streak, best_streak) VALUES (?, 1, 1)
         ON CONFLICT (user_id) DO UPDATE
           SET win_streak  = user_stats.win_streak + 1,
               best_streak = GREATEST(user_stats.best_streak, user_stats.win_streak + 1)`,
        [userId]
      );
    } else {
      await db.run(
        `INSERT INTO user_stats (user_id, win_streak) VALUES (?, 0)
         ON CONFLICT (user_id) DO UPDATE SET win_streak = 0`,
        [userId]
      );
    }
  },
};

// ─── Init ─────────────────────────────────────────────────────────────────────
async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      user_id       TEXT PRIMARY KEY,
      username      TEXT NOT NULL DEFAULT '',
      balance       BIGINT NOT NULL DEFAULT 0,
      total_earned  BIGINT NOT NULL DEFAULT 0,
      total_spent   BIGINT NOT NULL DEFAULT 0,
      last_daily    TIMESTAMPTZ,
      daily_streak  INT NOT NULL DEFAULT 0,
      regret        BIGINT NOT NULL DEFAULT 0,
      last_cleanse  TIMESTAMPTZ,
      last_confess  TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id         BIGSERIAL PRIMARY KEY,
      user_id    TEXT NOT NULL,
      amount     BIGINT NOT NULL,
      reason     TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_stats (
      user_id              TEXT PRIMARY KEY,
      cuarenta_wins        INT DEFAULT 0,
      cuarenta_losses      INT DEFAULT 0,
      loteria_wins         INT DEFAULT 0,
      loteria_losses       INT DEFAULT 0,
      tictactoe_wins       INT DEFAULT 0,
      tictactoe_losses     INT DEFAULT 0,
      tictactoe_draws      INT DEFAULT 0,
      blackjack_wins       INT DEFAULT 0,
      blackjack_losses     INT DEFAULT 0,
      rumble_wins          INT DEFAULT 0,
      rumble_losses        INT DEFAULT 0,
      rumble_participations INT DEFAULT 0,
      blackjack_games      INT DEFAULT 0,
      cuy_wins             INT DEFAULT 0,
      cuy_losses           INT DEFAULT 0,
      cuy_games            INT DEFAULT 0,
      memory_wins          INT DEFAULT 0,
      memory_losses        INT DEFAULT 0,
      win_streak           INT DEFAULT 0,
      best_streak          INT DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS bets (
      id          BIGSERIAL PRIMARY KEY,
      title       TEXT NOT NULL,
      description TEXT DEFAULT '',
      creator_id  TEXT NOT NULL,
      status      TEXT DEFAULT 'open',
      outcome     TEXT,
      total_pool  BIGINT DEFAULT 0,
      closes_at   TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bet_entries (
      id        BIGSERIAL PRIMARY KEY,
      bet_id    BIGINT NOT NULL,
      user_id   TEXT NOT NULL,
      username  TEXT NOT NULL,
      side      TEXT NOT NULL,
      amount    BIGINT NOT NULL,
      placed_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(bet_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS jackpot_draw_fund (
      id     INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      amount BIGINT DEFAULT 0
    );
    INSERT INTO jackpot_draw_fund (id, amount) VALUES (1, 0) ON CONFLICT DO NOTHING;

    CREATE TABLE IF NOT EXISTS jackpot_sessions (
      id         BIGSERIAL PRIMARY KEY,
      name       TEXT NOT NULL DEFAULT 'Jackpot',
      status     TEXT DEFAULT 'active',
      channel_id TEXT,
      pot        BIGINT DEFAULT 0,
      starts_at  TIMESTAMPTZ DEFAULT NOW(),
      ends_at    TIMESTAMPTZ NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jackpot_entries (
      id         BIGSERIAL PRIMARY KEY,
      session_id BIGINT NOT NULL,
      user_id    TEXT NOT NULL,
      username   TEXT NOT NULL,
      number     INT NOT NULL,
      entered_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(session_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS jackpot_history (
      id           BIGSERIAL PRIMARY KEY,
      session_id   BIGINT,
      session_name TEXT,
      winner_id    TEXT,
      winner_name  TEXT,
      winning_num  INT,
      amount_won   BIGINT,
      drawn_at     TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS shop_inventory (
      id        BIGSERIAL PRIMARY KEY,
      user_id   TEXT NOT NULL,
      token_id  TEXT NOT NULL,
      bought_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(user_id, token_id)
    );

    CREATE TABLE IF NOT EXISTS shop_equipped (
      user_id  TEXT NOT NULL,
      slot     TEXT NOT NULL,
      token_id TEXT NOT NULL,
      PRIMARY KEY (user_id, slot)
    );

    CREATE TABLE IF NOT EXISTS shop_items (
      user_id   TEXT NOT NULL,
      item_type TEXT NOT NULL,
      emoji     TEXT NOT NULL,
      equipped  INT DEFAULT 1,
      bought_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (user_id, item_type)
    );

    CREATE TABLE IF NOT EXISTS rs_players (
      user_id             TEXT PRIMARY KEY,
      username            TEXT NOT NULL DEFAULT '',
      emoji_tag           TEXT DEFAULT '',
      extra_emoji         TEXT DEFAULT '',
      xp                  INT DEFAULT 0,
      total_xp            INT DEFAULT 0,
      level               INT DEFAULT 1,
      power               INT DEFAULT 10,
      wins                INT DEFAULT 0,
      losses              INT DEFAULT 0,
      games_played        INT DEFAULT 0,
      equipped_weapon_id  TEXT DEFAULT NULL,
      backpacks_basic     INT DEFAULT 0,
      backpacks_royal     INT DEFAULT 0,
      backpacks_cursed    INT DEFAULT 0,
      rig_level           TEXT DEFAULT 'none',
      created_at          TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS rs_inventory (
      id           BIGSERIAL PRIMARY KEY,
      user_id      TEXT NOT NULL,
      item_id      TEXT NOT NULL,
      item_name    TEXT NOT NULL,
      item_type    TEXT NOT NULL,
      rarity       TEXT DEFAULT 'common',
      power_bonus  INT DEFAULT 0,
      effect       TEXT DEFAULT 'none',
      effect_value INT DEFAULT 0,
      description  TEXT DEFAULT '',
      acquired_at  TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS rs_settings (
      id            INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      rigrandom     BOOLEAN DEFAULT FALSE,
      riggedmode    TEXT DEFAULT 'hidden',
      staff_role_id TEXT DEFAULT NULL
    );
    INSERT INTO rs_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

    CREATE TABLE IF NOT EXISTS rs_matches (
      id           BIGSERIAL PRIMARY KEY,
      channel_id   TEXT NOT NULL,
      played_at    TIMESTAMPTZ DEFAULT NOW(),
      player_count INT NOT NULL DEFAULT 0,
      pot          BIGINT NOT NULL DEFAULT 0,
      winner_id    TEXT,
      winner_name  TEXT
    );

    CREATE TABLE IF NOT EXISTS rs_match_players (
      id           BIGSERIAL PRIMARY KEY,
      match_id     BIGINT NOT NULL REFERENCES rs_matches(id) ON DELETE CASCADE,
      user_id      TEXT NOT NULL,
      username     TEXT NOT NULL,
      finish_pos   INT NOT NULL,
      death_type   TEXT DEFAULT 'normal',
      sins_won     BIGINT DEFAULT 0,
      regret_added BIGINT DEFAULT 0,
      kills        INT DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS rs_rigged_roles (
      role_id   TEXT PRIMARY KEY,
      role_name TEXT NOT NULL,
      rig_level TEXT NOT NULL DEFAULT 'petty'
    );

    CREATE TABLE IF NOT EXISTS rs_schedules (
      id         BIGSERIAL PRIMARY KEY,
      channel_id TEXT NOT NULL,
      bet        INT NOT NULL DEFAULT 50,
      fire_at    TIMESTAMPTZ,
      host_id    TEXT NOT NULL,
      host_name  TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(channel_id)
    );

    CREATE TABLE IF NOT EXISTS rs_match_kills (
      id          BIGSERIAL PRIMARY KEY,
      match_id    BIGINT NOT NULL,
      kill_order  INT NOT NULL,
      killer_id   TEXT,
      killer_name TEXT,
      victim_id   TEXT NOT NULL,
      victim_name TEXT NOT NULL,
      kill_type   TEXT DEFAULT 'normal',
      round_num   INT DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS memory_leaderboard (
      id         BIGSERIAL PRIMARY KEY,
      user_id    TEXT NOT NULL,
      username   TEXT NOT NULL,
      size       TEXT NOT NULL,
      time_secs  INT NOT NULL,
      moves      INT DEFAULT 0,
      date       TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(user_id, size)
    );

    CREATE TABLE IF NOT EXISTS rs_bounties (
      id           BIGSERIAL PRIMARY KEY,
      channel_id   TEXT NOT NULL,
      type         TEXT NOT NULL,
      target_id    TEXT,
      target_name  TEXT,
      death_number INT,
      prize        TEXT NOT NULL,
      payee        TEXT,
      claimed_by   TEXT,
      claimed_name TEXT,
      claimed_at   TIMESTAMPTZ,
      match_id     BIGINT,
      created_at   TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS rs_schedule_players (
      id          BIGSERIAL PRIMARY KEY,
      schedule_id BIGINT NOT NULL REFERENCES rs_schedules(id) ON DELETE CASCADE,
      user_id     TEXT NOT NULL,
      username    TEXT NOT NULL,
      joined_at   TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(schedule_id, user_id)
    );
  `);

  // Migrations — safely add columns to existing tables
  const migrations = [
    // Match tracking tables (added v2.1)
    `CREATE TABLE IF NOT EXISTS rs_matches (
      id BIGSERIAL PRIMARY KEY, channel_id TEXT NOT NULL,
      played_at TIMESTAMPTZ DEFAULT NOW(), player_count INT DEFAULT 0,
      pot BIGINT DEFAULT 0, winner_id TEXT, winner_name TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS rs_match_players (
      id BIGSERIAL PRIMARY KEY, match_id BIGINT NOT NULL REFERENCES rs_matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL, username TEXT NOT NULL, finish_pos INT NOT NULL,
      death_type TEXT DEFAULT 'normal', sins_won BIGINT DEFAULT 0,
      regret_added BIGINT DEFAULT 0, kills INT DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS rs_match_kills (
      id BIGSERIAL PRIMARY KEY, match_id BIGINT NOT NULL,
      kill_order INT NOT NULL, killer_id TEXT, killer_name TEXT,
      victim_id TEXT NOT NULL, victim_name TEXT NOT NULL,
      kill_type TEXT DEFAULT 'normal', round_num INT DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS memory_leaderboard (
      id BIGSERIAL PRIMARY KEY, user_id TEXT NOT NULL, username TEXT NOT NULL,
      size TEXT NOT NULL, time_secs INT NOT NULL, moves INT DEFAULT 0,
      date TIMESTAMPTZ DEFAULT NOW(), UNIQUE(user_id, size)
    )`,
    `CREATE TABLE IF NOT EXISTS rs_bounties (
      id BIGSERIAL PRIMARY KEY, channel_id TEXT NOT NULL,
      type TEXT NOT NULL, target_id TEXT, target_name TEXT,
      death_number INT, prize TEXT NOT NULL, payee TEXT,
      claimed_by TEXT, claimed_name TEXT, claimed_at TIMESTAMPTZ,
      match_id BIGINT, created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    'ALTER TABLE rs_settings ADD COLUMN IF NOT EXISTS bounty_role_id TEXT DEFAULT NULL',
    'ALTER TABLE rs_settings ADD COLUMN IF NOT EXISTS log_channel_id TEXT DEFAULT NULL',
    `CREATE TABLE IF NOT EXISTS active_game_players (
      id          BIGSERIAL PRIMARY KEY,
      user_id     TEXT NOT NULL,
      username    TEXT NOT NULL,
      channel_id  TEXT NOT NULL,
      game        TEXT NOT NULL,
      bet         BIGINT NOT NULL DEFAULT 0,
      joined_at   TIMESTAMPTZ DEFAULT NOW()
    )`,
    'ALTER TABLE rs_settings ADD COLUMN IF NOT EXISTS log_channel_id TEXT DEFAULT NULL',
    'ALTER TABLE rs_bounties ADD COLUMN IF NOT EXISTS void_reason TEXT DEFAULT NULL',
    'ALTER TABLE rs_schedules ADD COLUMN IF NOT EXISTS message_id TEXT DEFAULT NULL',
    `CREATE TABLE IF NOT EXISTS rs_auto_config (
      channel_id       TEXT PRIMARY KEY,
      enabled          BOOLEAN DEFAULT true,
      interval_value   INT,
      interval_unit    TEXT,
      player_threshold INT,
      bet              INT NOT NULL,
      era              TEXT,
      mode             TEXT,
      role_restrict    TEXT,
      role_a           TEXT,
      role_b           TEXT,
      host_id          TEXT NOT NULL,
      host_name        TEXT NOT NULL,
      created_at       TIMESTAMPTZ DEFAULT NOW()
    )`,

    // ── Auto Drops (guild-wide random sins drops) ─────────────────────────────
    `CREATE TABLE IF NOT EXISTS auto_drop_config (
      guild_id     TEXT PRIMARY KEY,
      enabled      BOOLEAN DEFAULT true,
      min_amount   INT NOT NULL DEFAULT 50,
      max_amount   INT NOT NULL DEFAULT 500,
      min_minutes  INT NOT NULL DEFAULT 60,
      max_minutes  INT NOT NULL DEFAULT 180,
      next_drop_at TIMESTAMPTZ,
      host_id      TEXT NOT NULL,
      host_name    TEXT NOT NULL,
      created_at   TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS auto_drop_channels (
      guild_id   TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      PRIMARY KEY (guild_id, channel_id)
    )`,

    // ── Per-game entry fee toggle ──────────────────────────────────────────────
    `CREATE TABLE IF NOT EXISTS game_entry_fee (
      game_name TEXT PRIMARY KEY,
      enabled   BOOLEAN NOT NULL DEFAULT true,
      updated_by TEXT,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )`,

    // ── Shared regret log — powers the future /regrets stats breakdown by game ──
    `CREATE TABLE IF NOT EXISTS regret_log (
      id         BIGSERIAL PRIMARY KEY,
      user_id    TEXT NOT NULL,
      source_game TEXT NOT NULL,
      tier       TEXT NOT NULL,
      amount     INT NOT NULL,
      reason     TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,

    // ── FAFO ────────────────────────────────────────────────────────────────────
    `CREATE TABLE IF NOT EXISTS fafo_stats (
      user_id                TEXT PRIMARY KEY,
      games_played           INT DEFAULT 0,
      total_wagered          BIGINT DEFAULT 0,
      total_sins_won         BIGINT DEFAULT 0,
      total_sins_lost        BIGINT DEFAULT 0,
      regrets_earned         INT DEFAULT 0,
      fuck_arounds           INT DEFAULT 0,
      find_outs              INT DEFAULT 0,
      chicken_outs           INT DEFAULT 0,
      highest_round          INT DEFAULT 0,
      best_streak            INT DEFAULT 0,
      biggest_cash_out       BIGINT DEFAULT 0,
      biggest_pot_lost       BIGINT DEFAULT 0,
      biggest_wager_lost     BIGINT DEFAULT 0,
      final_fafo_attempts    INT DEFAULT 0,
      final_fafo_wins        INT DEFAULT 0
    )`,

    // ── Walkin Red Flag ─────────────────────────────────────────────────────────
    `CREATE TABLE IF NOT EXISTS redflag_stats (
      user_id               TEXT PRIMARY KEY,
      games_played          INT DEFAULT 0,
      games_won             INT DEFAULT 0,
      red_flags_received    INT DEFAULT 0,
      green_flags_used      INT DEFAULT 0,
      successful_defenses   INT DEFAULT 0,
      failed_defenses       INT DEFAULT 0,
      people_accused        INT DEFAULT 0,
      correct_accusations   INT DEFAULT 0,
      uno_reverses          INT DEFAULT 0,
      times_eliminated      INT DEFAULT 0,
      regrets_earned        INT DEFAULT 0
    )`,

    // ── Pick Me Pit ─────────────────────────────────────────────────────────────
    `CREATE TABLE IF NOT EXISTS pickme_stats (
      user_id            TEXT PRIMARY KEY,
      games_played       INT DEFAULT 0,
      games_won          INT DEFAULT 0,
      times_nominated    INT DEFAULT 0,
      times_eliminated   INT DEFAULT 0,
      votes_received     INT DEFAULT 0,
      powers_used        INT DEFAULT 0,
      regrets_earned     INT DEFAULT 0
    )`,

    // ── Confession Box ────────────────────────────────────────────────────────
    `CREATE TABLE IF NOT EXISTS confession_config (
      guild_id     TEXT PRIMARY KEY,
      channel_id   TEXT NOT NULL,
      next_number  INT DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS confessions (
      id           SERIAL PRIMARY KEY,
      guild_id     TEXT NOT NULL,
      number       INT NOT NULL,
      user_id      TEXT NOT NULL,
      message_id   TEXT,
      channel_id   TEXT,
      content      TEXT NOT NULL,
      created_at   TIMESTAMP DEFAULT NOW()
    )`,

    // ── Drop It Like It's Hot ────────────────────────────────────────────────────
    `CREATE TABLE IF NOT EXISTS dropzone_config (
      guild_id             TEXT PRIMARY KEY,
      enabled              BOOLEAN DEFAULT true,
      current_season       INT DEFAULT 1,
      exchange_channel_id  TEXT,
      ping_role_id         TEXT,
      timer_enabled        BOOLEAN DEFAULT false,
      min_spawn_minutes    INT DEFAULT 60,
      max_spawn_minutes    INT DEFAULT 180,
      next_timed_spawn_at  TIMESTAMPTZ
    )`,
    'ALTER TABLE dropzone_config ADD COLUMN IF NOT EXISTS ping_role_id TEXT',
    'ALTER TABLE dropzone_config ADD COLUMN IF NOT EXISTS timer_enabled BOOLEAN DEFAULT false',
    'ALTER TABLE dropzone_config ADD COLUMN IF NOT EXISTS min_spawn_minutes INT DEFAULT 60',
    'ALTER TABLE dropzone_config ADD COLUMN IF NOT EXISTS max_spawn_minutes INT DEFAULT 180',
    'ALTER TABLE dropzone_config ADD COLUMN IF NOT EXISTS next_timed_spawn_at TIMESTAMPTZ',
    `CREATE TABLE IF NOT EXISTS dropzone_spawn_channels (
      guild_id    TEXT NOT NULL,
      channel_id  TEXT NOT NULL,
      UNIQUE(guild_id, channel_id)
    )`,
    `CREATE TABLE IF NOT EXISTS dropzone_collections (
      user_id         TEXT NOT NULL,
      monster_id      TEXT NOT NULL,
      season          INT NOT NULL,
      quantity        INT DEFAULT 0,
      first_caught_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(user_id, monster_id, season)
    )`,
    `CREATE TABLE IF NOT EXISTS dropzone_spawns (
      id           SERIAL PRIMARY KEY,
      guild_id     TEXT NOT NULL,
      channel_id   TEXT NOT NULL,
      message_id   TEXT,
      monster_id   TEXT NOT NULL,
      season       INT NOT NULL,
      status       TEXT DEFAULT 'ACTIVE',
      spawn_type   TEXT DEFAULT 'NATURAL',
      expires_at   TIMESTAMP,
      caught_by    TEXT,
      created_at   TIMESTAMP DEFAULT NOW(),
      resolved_at  TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS dropzone_trades (
      id                SERIAL PRIMARY KEY,
      guild_id          TEXT NOT NULL,
      from_user         TEXT NOT NULL,
      to_user           TEXT NOT NULL,
      offer_monster_id  TEXT NOT NULL,
      offer_season      INT NOT NULL,
      request_monster_id TEXT NOT NULL,
      request_season    INT NOT NULL,
      status            TEXT DEFAULT 'PENDING',
      message_id        TEXT,
      channel_id        TEXT,
      created_at        TIMESTAMP DEFAULT NOW(),
      resolved_at       TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS dropzone_monster_overrides (
      monster_id  TEXT PRIMARY KEY,
      enabled     BOOLEAN NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS dropzone_admin_actions (
      id         SERIAL PRIMARY KEY,
      guild_id   TEXT NOT NULL,
      user_id    TEXT NOT NULL,
      action     TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
    `ALTER TABLE dropzone_admin_actions ADD COLUMN IF NOT EXISTS detail TEXT`,
    `CREATE INDEX IF NOT EXISTS idx_dz_admin_actions ON dropzone_admin_actions (guild_id, user_id, action, created_at)`,
    `CREATE TABLE IF NOT EXISTS dropzone_gift_permissions (
      guild_id  TEXT NOT NULL,
      user_id   TEXT NOT NULL,
      UNIQUE(guild_id, user_id)
    )`,
    `ALTER TABLE dropzone_gift_permissions ADD COLUMN IF NOT EXISTS collectors BOOLEAN DEFAULT false`,

    // ── Regret Games ───────────────────────────────────────────────────────────
    'CREATE TABLE IF NOT EXISTS rg_seasons (id SERIAL PRIMARY KEY, guild_id TEXT NOT NULL UNIQUE, arena_channel_id TEXT, votes_channel_id TEXT, entry_fee INTEGER DEFAULT 500, status TEXT DEFAULT \'setup\', current_day INTEGER DEFAULT 0, pot INTEGER DEFAULT 0, prize_pot INTEGER DEFAULT 0, vote_open INTEGER DEFAULT 0, created_at TIMESTAMP DEFAULT NOW())',
    'CREATE TABLE IF NOT EXISTS rg_players (id SERIAL PRIMARY KEY, season_id INTEGER NOT NULL, user_id TEXT NOT NULL, username TEXT, status TEXT DEFAULT \'alive\', regret INTEGER DEFAULT 0, sins_earned INTEGER DEFAULT 0, food INTEGER DEFAULT 1, has_shield INTEGER DEFAULT 0, title TEXT, elim_cause TEXT, elim_day INTEGER, UNIQUE(season_id, user_id))',
    'CREATE TABLE IF NOT EXISTS rg_alliances (id SERIAL PRIMARY KEY, season_id INTEGER NOT NULL, user_a TEXT NOT NULL, username_a TEXT, user_b TEXT NOT NULL, username_b TEXT, status TEXT DEFAULT \'active\', created_at TIMESTAMP DEFAULT NOW())',
    'CREATE TABLE IF NOT EXISTS rg_votes (id SERIAL PRIMARY KEY, season_id INTEGER NOT NULL, voter_id TEXT NOT NULL, voter_name TEXT, target_id TEXT NOT NULL, target_name TEXT, day INTEGER NOT NULL, created_at TIMESTAMP DEFAULT NOW())',
    'CREATE TABLE IF NOT EXISTS rg_inventory (id SERIAL PRIMARY KEY, season_id INTEGER NOT NULL, user_id TEXT NOT NULL, item_id TEXT NOT NULL, qty INTEGER DEFAULT 1, UNIQUE(season_id, user_id, item_id))',
    'ALTER TABLE jackpot_sessions ADD COLUMN IF NOT EXISTS live_message_id TEXT DEFAULT NULL',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS regret BIGINT NOT NULL DEFAULT 0',
    'ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS blackjack_games INT DEFAULT 0',
    'ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS cuy_wins INT DEFAULT 0',
    'ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS cuy_losses INT DEFAULT 0',
    'ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS cuy_games INT DEFAULT 0',
    'ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS memory_wins INT DEFAULT 0',
    'ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS memory_losses INT DEFAULT 0',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS last_cleanse TIMESTAMPTZ',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS last_confess TIMESTAMPTZ',
    'ALTER TABLE bets ADD COLUMN IF NOT EXISTS options TEXT[] DEFAULT NULL',
    'ALTER TABLE bets ADD COLUMN IF NOT EXISTS message_id TEXT DEFAULT NULL',
    'ALTER TABLE bets ADD COLUMN IF NOT EXISTS channel_id TEXT DEFAULT NULL',
    'ALTER TABLE bets ADD COLUMN IF NOT EXISTS creator_name TEXT DEFAULT NULL',
    'CREATE TABLE IF NOT EXISTS rr_channel_config (channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, winner_role_id TEXT, ping_role1_id TEXT, ping_role2_id TEXT, ping_role3_id TEXT, next_channel_id TEXT, announce_channel_id TEXT, reward_amount BIGINT DEFAULT 0, battle_message TEXT, battle_image TEXT, embed_color TEXT DEFAULT \'#cab2fb\', total_games INT DEFAULT 0, total_players INT DEFAULT 0)',
    'ALTER TABLE rr_channel_config ADD COLUMN IF NOT EXISTS last_host TEXT DEFAULT NULL',
    'CREATE TABLE IF NOT EXISTS rr_stats (id SERIAL PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT, user_id TEXT NOT NULL, username TEXT, wins INT DEFAULT 0, losses INT DEFAULT 0, games INT DEFAULT 0, UNIQUE(guild_id, user_id))',

    // ── Weekly streak items ────────────────────────────────────────────────────
    'CREATE TABLE IF NOT EXISTS weekly_items (user_id TEXT NOT NULL, item_id TEXT NOT NULL, qty INTEGER DEFAULT 0, PRIMARY KEY(user_id, item_id))',
    'CREATE TABLE IF NOT EXISTS active_effects (user_id TEXT NOT NULL, effect_type TEXT NOT NULL, guild_id TEXT, channel_id TEXT, expires_at TIMESTAMP, PRIMARY KEY(user_id, effect_type))',
  ];
  for (const m of migrations) {
    await pool.query(m).catch(() => {});
  }

  console.log('[DB] All tables ready.');
}

module.exports = { db, economy, stats, initDB };
