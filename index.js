/**
 * Play & Regret — index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Currency: sins | Prefix: ! | Bot: Play & Regret#1851
 * ─────────────────────────────────────────────────────────────────────────────
 */

require('dotenv').config();

const {
  Client, GatewayIntentBits, EmbedBuilder,
  REST, Routes, SlashCommandBuilder,
} = require('discord.js');

const { initDB }      = require('./src/utils/database');
const E               = require('./src/utils/emojis');
const shopUtil        = require('./src/utils/shop');
const jackpotUtil     = require('./src/utils/jackpot');

// ── Modules ───────────────────────────────────────────────────────────────────
const economyModule   = require('./src/economy/boardbucks');
const dailyModule     = require('./src/economy/daily');
const bettingModule   = require('./src/economy/betting');
const itemsModule     = require('./src/economy/items');
const gambleModule    = require('./src/economy/gamble');
const dropsModule     = require('./src/economy/drops');
const autodropModule  = require('./src/economy/autodrop');
const riggedNumbersModule = require('./src/games/riggednumbers');
const fafoModule = require('./src/games/fafo');
const redflagModule = require('./src/games/redflag');
const pickmeModule = require('./src/games/pickme');
const confessModule = require('./src/economy/confess');
const dropzoneModule = require('./src/games/dropzone');
const { SEASON_NAMES: DZ_SEASON_NAMES } = require('./src/games/dropzone/config');
// Optional season dropdown shared by the card commands (one choice per season in SEASON_NAMES).
const dzSeasonOption = o => o.setName('season').setDescription('Which season (default: current)')
  .addChoices(...Object.entries(DZ_SEASON_NAMES).map(([n, name]) => ({ name: `Season ${n} - ${name}`, value: Number(n) })));
const rgModule        = require('./src/games/regretgames');
const jackpotModule   = require('./src/economy/jackpot');

const blackjackModule = require('./src/games/blackjack');
const cuarentaModule  = require('./src/games/cuarenta');
const guineaModule    = require('./src/games/guineapig');
const redlightModule  = require('./src/games/redlight/redlight');
const squidModule     = require('./src/games/squid/manager');
const guildEconomy    = require('./src/utils/guildEconomy');
const { economy }     = require('./src/utils/database');
const loteriaModule   = require('./src/games/loteria');
const memoryModule    = require('./src/games/memory');
const tttModule       = require('./src/games/tictactoe/tictactoe');
const shopModule      = require('./src/games/tictactoe/shop');

const rsModule        = require('./src/events/rumbleslaughter');

// ── Client ────────────────────────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages,
  ],
});

// ── Slash commands ────────────────────────────────────────────────────────────
const slashCommands = [
  // Economy
  new SlashCommandBuilder().setName('sins').setDescription('Check your sins balance')
    .addUserOption(o => o.setName('user').setDescription('User to check')),
  new SlashCommandBuilder().setName('daily').setDescription('Claim your daily sins'),
  new SlashCommandBuilder().setName('transfer').setDescription('Send sins to another player')
    .addUserOption(o => o.setName('user').setDescription('Who to send to').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('beg').setDescription('Beg for sins (1hr cooldown)'),
  new SlashCommandBuilder().setName('leaderboard').setDescription('Top 10 players')
    .addStringOption(o => o.setName('type').setDescription('What to rank (default: Sins)').addChoices({ name: 'Sins', value: 'sins' }, { name: 'Regrets', value: 'regrets' })),
  new SlashCommandBuilder().setName('profile').setDescription('View player stats and balance')
    .addUserOption(o => o.setName('user').setDescription('User to view')),
  new SlashCommandBuilder().setName('give').setDescription('Admin: Give sins to a user')
    .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('take').setDescription('Admin: Remove sins from a user')
    .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('grantsins').setDescription('Owner: Grant sins to a user (minted, untaxed, no balance deduction)')
    .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount to grant').setRequired(true).setMinValue(1)),

  // Betting
  new SlashCommandBuilder().setName('createbet').setDescription('Create a custom-outcome bet')
    .addStringOption(o => o.setName('title').setDescription('Bet title').setRequired(true))
    .addStringOption(o => o.setName('options').setDescription('Comma-separated outcomes, e.g. Ecuador, Mexico, Draw').setRequired(true))
    .addStringOption(o => o.setName('description').setDescription('Description'))
    .addIntegerOption(o => o.setName('hours').setDescription('Hours until close').setMinValue(1)),
  new SlashCommandBuilder().setName('bet').setDescription('Place a bet')
    .addIntegerOption(o => o.setName('id').setDescription('Bet ID').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(10)),
  new SlashCommandBuilder().setName('bets').setDescription('List open bets'),
  new SlashCommandBuilder().setName('betinfo').setDescription('Get bet details')
    .addIntegerOption(o => o.setName('id').setDescription('Bet ID').setRequired(true)),
  new SlashCommandBuilder().setName('mybets').setDescription('Your betting history'),
  new SlashCommandBuilder().setName('resolvebet').setDescription('Admin: Resolve a bet')
    .addIntegerOption(o => o.setName('id').setDescription('Bet ID').setRequired(true)),
  new SlashCommandBuilder().setName('cancelbet').setDescription('Admin: Cancel a bet and refund everyone')
    .addIntegerOption(o => o.setName('id').setDescription('Bet ID').setRequired(true)),
  new SlashCommandBuilder().setName('polymarket').setDescription('Browse Polymarket markets'),

  // Drops
  new SlashCommandBuilder().setName('bigbag').setDescription('Throw a big bag of sins!')
    .addIntegerOption(o => o.setName('amount').setDescription('Total sins to throw').setRequired(true).setMinValue(10)),
  new SlashCommandBuilder().setName('drop').setDescription('Drop sins — first to click wins!')
    .addIntegerOption(o => o.setName('amount').setDescription('Amount to drop').setRequired(true).setMinValue(1)),

  // Jackpot
  new SlashCommandBuilder().setName('richpot').setDescription('View the Rich Pot!'),
  new SlashCommandBuilder().setName('lotteryjoin').setDescription('Enter the lottery — 400 sins, pick 1-100')
    .addIntegerOption(o => o.setName('number').setDescription('Your number (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName('jackpotdraw').setDescription('Admin: Trigger lottery draw'),
  new SlashCommandBuilder().setName('jackpothistory').setDescription('Past lottery winners'),
  new SlashCommandBuilder().setName('jackpotentries').setDescription('See who has entered'),
  new SlashCommandBuilder().setName('jackpotstart').setDescription('Admin: Start the jackpot')
    .addStringOption(o => o.setName('name').setDescription('Pot name').setRequired(false))
    .addStringOption(o => o.setName('mode').setDescription('Duration').setRequired(false).addChoices(
      {name:'Weekly (7 days)',value:'weekly'},
      {name:'Biweekly (15 days)',value:'biweekly'},
      {name:'Monthly (30 days)',value:'monthly'},
    ))
    .addStringOption(o => o.setName('pingrole').setDescription('Role to ping').setRequired(false))
    .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(false))
    .addIntegerOption(o => o.setName('entrycost').setDescription('Entry cost in sins (owner only)').setRequired(false).setMinValue(1)),
  new SlashCommandBuilder().setName('jackpotstop').setDescription('Admin: Stop the jackpot'),

  // Tic-Tac-Bruh + Shop
  new SlashCommandBuilder().setName('tictacbruh').setDescription('Play Tic-Tac-Bruh!')
    .addIntegerOption(o => o.setName('bet').setDescription('Bet in sins').setRequired(true).setMinValue(10))
    .addUserOption(o => o.setName('opponent').setDescription('Challenge a specific player'))
    .addBooleanOption(o => o.setName('vsbot').setDescription('Play against the bot'))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on')),
  new SlashCommandBuilder().setName('buy').setDescription('Buy a token')
    .addStringOption(o => o.setName('token').setDescription('Token ID (leave blank to browse)').setRequired(false)),
  new SlashCommandBuilder().setName('inventory').setDescription('View and equip your tokens'),

  // Blackjack
  new SlashCommandBuilder().setName('blackjack').setDescription('Start a Blackjack game!')
    .addIntegerOption(o => o.setName('bet').setDescription('Bet in sins (default 50)').setMinValue(10))
    .addStringOption(o => o.setName('mode').setDescription('Solo or Multiplayer').addChoices(
      {name:'Solo — you vs dealer',value:'solo'},
      {name:'Multiplayer — everyone vs dealer',value:'multi'},
    ))
    .addStringOption(o => o.setName('duration').setDescription('Signup window (multiplayer)').addChoices(
      {name:'30 seconds',value:'30s'},{name:'1 minute',value:'1m'},
      {name:'2 minutes',value:'2m'},{name:'5 minutes',value:'5m'},
    ))
    .addIntegerOption(o => o.setName('timer').setDescription('Custom signup time in seconds').setMinValue(10).setMaxValue(600))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on')),

  // Lotería
  new SlashCommandBuilder().setName('loteria').setDescription('Start a Lotería game')
    .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in Sins (10% goes to jackpot)').setMinValue(10))
    .addStringOption(o => o.setName('mode').setDescription('Auto or Manual').addChoices(
      {name:'Auto (you view board, see called cards)',value:'auto'},
      {name:'Manual (you click to mark your board)',value:'manual'},
    ))
    .addStringOption(o => o.setName('timestamp').setDescription('Optional: Discord timestamp to auto-start <t:...:F>').setRequired(false))
    .addIntegerOption(o => o.setName('speed').setDescription('Seconds between cards (5-60, default 10)').setMinValue(5).setMaxValue(60))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on')),

  // Cuarenta
  new SlashCommandBuilder().setName('cuarenta').setDescription('Start a Cuarenta game')
    .addStringOption(o => o.setName('mode').setDescription('Game mode').addChoices({name:'1v1',value:'1v1'},{name:'2v2',value:'2v2'}))
    .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in sins').setMinValue(10))
    .addBooleanOption(o => o.setName('vsbot').setDescription('Play against the bot'))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on')),

  // Find the Cuy
  new SlashCommandBuilder().setName('findthecuy').setDescription('Find the hidden cuy to win!')
    .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in sins (default 50)').setMinValue(10))
    .addIntegerOption(o => o.setName('target').setDescription('Cuys needed to win (default 5)').setMinValue(1).setMaxValue(50))
    .addIntegerOption(o => o.setName('points').setDescription('Points per find (default 1)').setMinValue(1).setMaxValue(100))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on')),

  // Red Light, Green Light (Squid Games)
  new SlashCommandBuilder().setName('redlight').setDescription('Host Red Light, Green Light — type to run, freeze on red!')
    .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in sins (default 50)').setMinValue(10))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on'))
    .addStringOption(o => o.setName('start').setDescription('Optional scheduled start, e.g. 30m, 2h, 3d, 1w (default: open until you press Start)'))
    .addIntegerOption(o => o.setName('signup').setDescription('Optional: auto-start after N seconds (use "start" for longer)').setMinValue(15).setMaxValue(600))
    .addIntegerOption(o => o.setName('steps').setDescription('Finish line in steps (default: auto by player count)').setMinValue(10).setMaxValue(200)),

  // Squid Games — tournament + standalone games
  (() => {
    const games = [
      { name: 'Full Tournament', value: 'tournament' }, { name: 'Red Light, Green Light', value: 'redlight' },
      { name: 'Mingle', value: 'mingle' }, { name: 'Glass Bridge', value: 'glassbridge' }, { name: 'The Final Regret (Roulette)', value: 'roulette' },
    ];
    return new SlashCommandBuilder().setName('squid').setDescription('Play & Regret Squid Games — Red Light, Mingle, Glass Bridge, The Final Regret')
      .addSubcommand(sc => sc.setName('host').setDescription('Host a Squid Games tournament or a single game (Event Hosts)')
        .addStringOption(o => o.setName('game').setDescription('What to host (default: Full Tournament)').addChoices(...games))
        .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in sins (default 50)').setMinValue(10))
        .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on'))
        .addIntegerOption(o => o.setName('prize').setDescription('Extra prize YOU fund for the winner, in sins').setMinValue(0))
        .addStringOption(o => o.setName('start').setDescription('Scheduled start: 30m, 2h, 3d, 1w (default: open until you press Start)'))
        .addIntegerOption(o => o.setName('signup').setDescription('Optional: auto-start after N seconds (use "start" for longer)').setMinValue(30).setMaxValue(600))
        .addIntegerOption(o => o.setName('min').setDescription('Minimum players (default 2)').setMinValue(2).setMaxValue(50))
        .addIntegerOption(o => o.setName('max').setDescription('Maximum players (default 50)').setMinValue(2).setMaxValue(100))
        .addBooleanOption(o => o.setName('auto').setDescription('Tournament: auto-start the next game? Default: yes (host can pause)')))
      .addSubcommand(sc => sc.setName('status').setDescription('Show the Squid Games session in this channel'))
      .addSubcommand(sc => sc.setName('leaderboard').setDescription('Squid Games champions'))
      .addSubcommand(sc => sc.setName('rules').setDescription('How a Squid Game works').addStringOption(o => o.setName('game').setDescription('Which game').addChoices(...games)))
      .addSubcommand(sc => sc.setName('cancel').setDescription('Cancel the Squid Games session here and refund everyone (host/admin)'));
  })(),

  // Memory Game
  new SlashCommandBuilder().setName('memory').setDescription('Play the Memory Game!')
    .addIntegerOption(o => o.setName('bet').setDescription('Bet in sins (default 50)').setMinValue(10))
    .addStringOption(o => o.setName('mode').setDescription('Solo or Multiplayer').addChoices(
      {name:'Solo — you vs the clock',value:'solo'},
      {name:'Multiplayer — take turns',value:'multi'},
    ))
    .addStringOption(o => o.setName('size').setDescription('Board size').addChoices(
      {name:'3×4 Small (6 pairs)',value:'small'},
      {name:'4×4 Medium (8 pairs)',value:'medium'},
      {name:'4×5 Large (10 pairs)',value:'large'},
    ))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on')),

  // Rumble Slaughter
  new SlashCommandBuilder().setName('rumbleslaughter').setDescription('Start Rumble Slaughter: You Thought You Ate')
    .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in sins').setRequired(true).setMinValue(10))
    .addStringOption(o => o.setName('timestamp').setDescription('Discord timestamp to schedule <t:...:F>').setRequired(false))
    .addStringOption(o => o.setName('era').setDescription('Choose an era for this game').setRequired(false).addChoices(
      { name: 'Default', value: 'default' },
      { name: 'Gut Feeling Era', value: 'gut feeling era' },
      { name: 'Darling I Bite', value: 'darling i bite' },
      { name: 'Baddie Body Count', value: 'baddie body count' },
      { name: 'Kiss Then Kill', value: 'kiss then kill' },
      { name: 'Eat or Be Eaten', value: 'eat or be eaten' },
      { name: 'Blood Buffet', value: 'blood buffet' },
      { name: 'Served You Wrong', value: 'served you wrong' },
      { name: 'No Survivors Era', value: 'no survivors era' },
      { name: 'You Thought Wrong', value: 'you thought wrong' },
      { name: 'Delulu Destroyer', value: 'delulu destroyer' },
      { name: 'Eat Dirt Era', value: 'eat dirt era' },
      { name: 'Cat Fight Era', value: 'cat fight era' },
    ))
    .addStringOption(o => o.setName('mode').setDescription('Match mode').setRequired(false).addChoices(
      {name:'Staff vs Members',value:'staffvsmembers'},
      {name:'Role vs Role',value:'rolevrole'},
    ))
    .addRoleOption(o => o.setName('rolerestrict').setDescription('Restrict to this role only').setRequired(false))
    .addRoleOption(o => o.setName('rolea').setDescription('Team A role (Role vs Role mode)').setRequired(false))
    .addRoleOption(o => o.setName('roleb').setDescription('Team B role (Role vs Role mode)').setRequired(false))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on').setRequired(false)),
  new SlashCommandBuilder().setName('rsauto').setDescription('Set up recurring Rumble Slaughter matches for this channel')
    .addIntegerOption(o => o.setName('bet').setDescription('Entry fee in sins').setRequired(true).setMinValue(10))
    .addIntegerOption(o => o.setName('interval_value').setDescription('Recurring interval — pair with interval_unit').setRequired(false))
    .addStringOption(o => o.setName('interval_unit').setDescription('Unit for the interval').setRequired(false).addChoices(
      {name:'Hours',value:'hours'},{name:'Days',value:'days'},
    ))
    .addIntegerOption(o => o.setName('player_threshold').setDescription('Auto-fire once this many players join').setRequired(false))
    .addStringOption(o => o.setName('era').setDescription('Era to use for every auto-fired match').setRequired(false).addChoices(
      { name: 'Default', value: 'default' },
      { name: 'Gut Feeling Era', value: 'gut feeling era' },
      { name: 'Darling I Bite', value: 'darling i bite' },
      { name: 'Baddie Body Count', value: 'baddie body count' },
      { name: 'Kiss Then Kill', value: 'kiss then kill' },
      { name: 'Eat or Be Eaten', value: 'eat or be eaten' },
      { name: 'Blood Buffet', value: 'blood buffet' },
      { name: 'Served You Wrong', value: 'served you wrong' },
      { name: 'No Survivors Era', value: 'no survivors era' },
      { name: 'You Thought Wrong', value: 'you thought wrong' },
      { name: 'Delulu Destroyer', value: 'delulu destroyer' },
      { name: 'Eat Dirt Era', value: 'eat dirt era' },
      { name: 'Cat Fight Era', value: 'cat fight era' },
    ))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: on').setRequired(false)),
  new SlashCommandBuilder().setName('rsautostop').setDescription('Turn off recurring Rumble Slaughter matches for this channel'),
  new SlashCommandBuilder().setName('autodrop').setDescription('Guild-wide automatic random sins drops')
    .addSubcommand(sc => sc.setName('setup').setDescription('Enable and configure auto-drops')
      .addIntegerOption(o => o.setName('min_amount').setDescription('Minimum sins per drop').setRequired(true).setMinValue(1))
      .addIntegerOption(o => o.setName('max_amount').setDescription('Maximum sins per drop').setRequired(true).setMinValue(1))
      .addIntegerOption(o => o.setName('min_minutes').setDescription('Minimum minutes between drops').setRequired(true).setMinValue(1))
      .addIntegerOption(o => o.setName('max_minutes').setDescription('Maximum minutes between drops').setRequired(true).setMinValue(1)))
    .addSubcommand(sc => sc.setName('stop').setDescription('Turn off auto-drops for this server'))
    .addSubcommand(sc => sc.setName('status').setDescription('View current auto-drop config'))
    .addSubcommand(sc => sc.setName('addchannel').setDescription('Allow auto-drops in a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to allow').setRequired(true)))
    .addSubcommand(sc => sc.setName('removechannel').setDescription('Disallow auto-drops in a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to remove').setRequired(true)))
    .addSubcommand(sc => sc.setName('channels').setDescription('List channels allowed for auto-drops')),
  new SlashCommandBuilder().setName('riggednumbers').setDescription('Pick a secret number, first correct guess wins')
    .addIntegerOption(o => o.setName('min').setDescription('Lowest possible number').setRequired(true))
    .addIntegerOption(o => o.setName('max').setDescription('Highest possible number').setRequired(true)),
  new SlashCommandBuilder().setName('fafo').setDescription('Admin: open a FAFO lobby — Fuck Around & Find Out'),
  new SlashCommandBuilder().setName('redflag').setDescription('Admin: open a Walkin Red Flag lobby')
    .addIntegerOption(o => o.setName('prize').setDescription('Optional sins prize for the winner').setMinValue(1))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: off').setRequired(false)),
  new SlashCommandBuilder().setName('pickme').setDescription('Admin: open a Pick Me Pit lobby')
    .addIntegerOption(o => o.setName('prize').setDescription('Optional sins prize for the winner').setMinValue(1))
    .addBooleanOption(o => o.setName('fee').setDescription('Charge an entry fee? Default: off').setRequired(false)),
  new SlashCommandBuilder().setName('confession').setDescription('Anonymously confess something — nobody will know it was you')
    .addStringOption(o => o.setName('text').setDescription('Your confession').setRequired(true).setMaxLength(1000)),
  new SlashCommandBuilder().setName('confessionchannel').setDescription('Admin: set where anonymous confessions get posted')
    .addChannelOption(o => o.setName('channel').setDescription('Channel for confessions').setRequired(true)),
  new SlashCommandBuilder().setName('confessiondelete').setDescription('Admin: delete a confession by number')
    .addIntegerOption(o => o.setName('number').setDescription('Confession number to delete').setRequired(true)),
  new SlashCommandBuilder().setName('cards').setDescription('Drop It Like It\'s Hot — your card collection')
    .addSubcommand(sc => sc.setName('book').setDescription('View a card book')
      .addUserOption(o => o.setName('user').setDescription('Whose book to view'))
      .addIntegerOption(dzSeasonOption))
    .addSubcommand(sc => sc.setName('missing').setDescription('See what you\'re missing (admins can check a member)')
      .addIntegerOption(dzSeasonOption)
      .addUserOption(o => o.setName('user').setDescription('Admins: check another member\'s missing cards')))
    .addSubcommand(sc => sc.setName('view').setDescription('Inspect a card you own')
      .addStringOption(o => o.setName('card').setDescription('Which card').setRequired(true).setAutocomplete(true)))
    .addSubcommand(sc => sc.setName('trade').setDescription('Propose a 1-for-1 trade with another member')
      .addUserOption(o => o.setName('user').setDescription('Who to trade with').setRequired(true))
      .addStringOption(o => o.setName('offer').setDescription('Card you\'re offering').setRequired(true).setAutocomplete(true))
      .addStringOption(o => o.setName('request').setDescription('Card you want from them').setRequired(true).setAutocomplete(true)))
    .addSubcommand(sc => sc.setName('exchange').setDescription('Trade duplicates for sins — all of them, or just one card')
      .addStringOption(o => o.setName('card').setDescription('Exchange just this card\'s spares (leave blank for all duplicates)').setAutocomplete(true))
      .addIntegerOption(o => o.setName('amount').setDescription('How many spares to exchange (only used with card, default: all spares)').setMinValue(1))
      .addIntegerOption(dzSeasonOption))
    .addSubcommand(sc => sc.setName('duplicates').setDescription('See your duplicates and how many spares of each')
      .addIntegerOption(dzSeasonOption))
    .addSubcommand(sc => sc.setName('gift').setDescription('Approved gifters only: give a card to a member (Collector cards only if allowed) — 1 per 24 hours')
      .addUserOption(o => o.setName('user').setDescription('Who to gift it to').setRequired(true))
      .addStringOption(o => o.setName('card').setDescription('Which card to give').setRequired(true).setAutocomplete(true))
      .addIntegerOption(dzSeasonOption))
    .addSubcommand(sc => sc.setName('leaderboard').setDescription('Top collectors this season')
      .addStringOption(o => o.setName('mode').setDescription('Ranking type').addChoices(
        { name: 'Unique Cards', value: 'unique' },
        { name: 'Total Catches', value: 'catches' },
        { name: 'Legendary+ Catches', value: 'rare' },
      ))),
  new SlashCommandBuilder().setName('cards-admin').setDescription('Admin: Drop It Like It\'s Hot controls')
    .addSubcommand(sc => sc.setName('remove').setDescription('Remove card copies from a member')
      .addUserOption(o => o.setName('user').setDescription('Who to remove from').setRequired(true))
      .addStringOption(o => o.setName('card').setDescription('Which card').setRequired(true).setAutocomplete(true))
      .addIntegerOption(o => o.setName('quantity').setDescription('How many (default 1)').setMinValue(1))
      .addIntegerOption(dzSeasonOption))
    .addSubcommand(sc => sc.setName('missing').setDescription('Which cards members are missing the most')
      .addIntegerOption(dzSeasonOption))
    .addSubcommand(sc => sc.setName('spawn').setDescription('Force a manual spawn')
      .addStringOption(o => o.setName('card').setDescription('Specific card (leave blank for random)').setAutocomplete(true))
      .addChannelOption(o => o.setName('channel').setDescription('Where to spawn it (default: the drop channel)')))
    .addSubcommand(sc => sc.setName('enable').setDescription('Enable a drop for natural drops')
      .addStringOption(o => o.setName('card').setDescription('Which card').setRequired(true).setAutocomplete(true)))
    .addSubcommand(sc => sc.setName('disable').setDescription('Disable a drop from natural drops')
      .addStringOption(o => o.setName('card').setDescription('Which card').setRequired(true).setAutocomplete(true)))
    .addSubcommand(sc => sc.setName('spawnchannel').setDescription('Allow or disallow natural spawns in a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))
      .addStringOption(o => o.setName('state').setDescription('Allow or remove').setRequired(true).addChoices(
        { name: 'Allow', value: 'on' }, { name: 'Remove', value: 'off' },
      )))
    .addSubcommand(sc => sc.setName('exchangechannel').setDescription('Set where member trades get posted')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(sc => sc.setName('pingrole').setDescription('Role to ping on every drop (leave blank to clear)')
      .addRoleOption(o => o.setName('role').setDescription('Role to ping')))
    .addSubcommand(sc => sc.setName('spawnlog').setDescription('Owner only: see which admins spawned or gifted cards, and when'))
    .addSubcommand(sc => sc.setName('giftlist').setDescription('Owner only: see who is on the card gifting list'))
    .addSubcommand(sc => sc.setName('giftpermission').setDescription('Owner only: approve or remove a member for /cards gift (1 gift per 24h)')
      .addUserOption(o => o.setName('user').setDescription('Which member').setRequired(true))
      .addStringOption(o => o.setName('state').setDescription('Add or remove').setRequired(true).addChoices(
        { name: 'Add', value: 'on' }, { name: 'Remove', value: 'off' },
      ))
      .addBooleanOption(o => o.setName('collectors').setDescription('Can they gift Collector cards? True = yes, False = no (default false)')))
    .addSubcommand(sc => sc.setName('timer').setDescription('Time-based spawns — fires on a schedule even with no chat activity')
      .addStringOption(o => o.setName('state').setDescription('On or off').setRequired(true).addChoices(
        { name: 'On', value: 'on' }, { name: 'Off', value: 'off' },
      ))
      .addIntegerOption(o => o.setName('min_minutes').setDescription('Minimum minutes between spawns').setMinValue(1))
      .addIntegerOption(o => o.setName('max_minutes').setDescription('Maximum minutes between spawns').setMinValue(1)))
    .addSubcommand(sc => sc.setName('toggle').setDescription('Turn Drop It Like It\'s Hot on or off for this server')
      .addStringOption(o => o.setName('state').setDescription('On or off').setRequired(true).addChoices(
        { name: 'On', value: 'on' }, { name: 'Off', value: 'off' },
      )))
    .addSubcommand(sc => sc.setName('stats').setDescription('View season stats')),
  new SlashCommandBuilder().setName('openbackpack').setDescription('Open one of your backpacks')
    .addStringOption(o => o.setName('type').setDescription('Backpack type').setRequired(true).addChoices(
      {name:'Basic',value:'basic'},{name:'Royal',value:'royal'},{name:'Cursed',value:'cursed'},
    )),
  new SlashCommandBuilder().setName('rsinventory').setDescription('View your Rumble Slaughter inventory'),
  new SlashCommandBuilder().setName('rsjoin').setDescription('Join the open Rumble Slaughter game'),
  new SlashCommandBuilder().setName('rskick').setDescription('Remove a player from the current Rumble Slaughter signup and refund them')
    .addUserOption(o => o.setName('user').setDescription('Player to remove').setRequired(true)),
  new SlashCommandBuilder().setName('setemoji').setDescription('Set your Rumble Slaughter emoji tag')
    .addStringOption(o => o.setName('emoji').setDescription('Emoji').setRequired(true)),
  new SlashCommandBuilder().setName('pickemoji').setDescription('Pick your animated arena emoji from the server pool (level 10+)'),
  new SlashCommandBuilder().setName('addemoji').setDescription('Add second emoji tag (level 20+)')
    .addStringOption(o => o.setName('emoji').setDescription('Emoji').setRequired(true)),
  new SlashCommandBuilder().setName('rig').setDescription('Admin: rig a player')
    .addUserOption(o => o.setName('user').setDescription('Target').setRequired(true))
    .addStringOption(o => o.setName('level').setDescription('Rig level').setRequired(true).addChoices(
      {name:'Petty',value:'petty'},{name:'Favorite',value:'favorite'},
      {name:'Main Character',value:'maincharacter'},{name:'None',value:'none'},
    )),
  new SlashCommandBuilder().setName('unrig').setDescription('Admin: remove rig from player')
    .addUserOption(o => o.setName('user').setDescription('Target').setRequired(true)),
  new SlashCommandBuilder().setName('staffrole').setDescription('Admin: set Staff vs Members role')
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)),
  new SlashCommandBuilder().setName('riggedmode').setDescription('Admin: set rigged mode visibility')
    .addStringOption(o => o.setName('mode').setDescription('Mode').setRequired(true).addChoices(
      {name:'Public',value:'public'},{name:'Hidden',value:'hidden'},
    )),
  new SlashCommandBuilder().setName('rigrandom').setDescription('Admin: toggle secret chosen menace')
    .addStringOption(o => o.setName('state').setDescription('on or off').setRequired(true).addChoices(
      {name:'On',value:'on'},{name:'Off',value:'off'},
    )),
  // ── Regret Games ───────────────────────────────────────────────────────────
  new SlashCommandBuilder().setName('rg').setDescription('The Regret Games commands')
    // Host commands
    .addSubcommand(s => s.setName('go').setDescription('Start the game when ready (after signups)'))
    .addSubcommand(s => s.setName('startgame').setDescription('Open signups and start the game')
      .addIntegerOption(o => o.setName('fee').setDescription('Entry fee in sins').setRequired(false).setMinValue(1))
      .addStringOption(o => o.setName('time').setDescription('Optional start timestamp <t:...:F>').setRequired(false)))

    // Player commands
    .addSubcommand(s => s.setName('join').setDescription('Join the Regret Games'))
    .addSubcommand(s => s.setName('vote').setDescription('Cast your vote'))
    .addSubcommand(s => s.setName('steal').setDescription('Steal sins from another player')
      .addUserOption(o => o.setName('user').setDescription('Target').setRequired(true)))
    .addSubcommand(s => s.setName('betray').setDescription('Betray your alliance partner')
      .addUserOption(o => o.setName('user').setDescription('Target').setRequired(true)))
    .addSubcommand(s => s.setName('ally').setDescription('Form an alliance')
      .addUserOption(o => o.setName('user').setDescription('Ally').setRequired(true)))
    .addSubcommand(s => s.setName('breakally').setDescription('Break your alliance'))
    .addSubcommand(s => s.setName('buy').setDescription('Buy an item from the shop'))
    .addSubcommand(s => s.setName('status').setDescription('View current game status'))
    .addSubcommand(s => s.setName('recap').setDescription('View elimination timeline, votes and betrayals')),

  new SlashCommandBuilder().setName('eras').setDescription('List all available Rumble Slaughter eras'),
  new SlashCommandBuilder().setName('shop').setDescription('Open the game shop'),
  new SlashCommandBuilder().setName('rsmatchstats').setDescription('See the last Rumble Slaughter match recap'),
  new SlashCommandBuilder().setName('rshalloffame').setDescription('Rumble Slaughter Hall of Fame — most wins, wall of shame'),
  new SlashCommandBuilder().setName('givebackpack').setDescription('Admin: give backpacks')
    .addUserOption(o => o.setName('user').setDescription('Target').setRequired(true))
    .addStringOption(o => o.setName('type').setDescription('Type').setRequired(true).addChoices(
      {name:'Basic',value:'basic'},{name:'Royal',value:'royal'},{name:'Cursed',value:'cursed'},
    ))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)),

  // Help
  new SlashCommandBuilder().setName('cleanse').setDescription('Attempt to reduce your regret (12h cooldown — may backfire 💀)'),
  new SlashCommandBuilder().setName('confess').setDescription('Gamble your regret for chaotic outcomes (6h cooldown 😈)'),
  new SlashCommandBuilder().setName('cancel').setDescription('Cancel any active game in this channel and refund players'),
  new SlashCommandBuilder().setName('leave').setDescription('Leave the game you\'re currently in and get refunded'),
  new SlashCommandBuilder().setName('gamble').setDescription('Bet sins on a risk tier — safe, risky, or reckless')
    .addIntegerOption(o => o.setName('amount').setDescription('How much to bet').setRequired(true))
    .addStringOption(o => o.setName('tier').setDescription('Risk tier').setRequired(true).addChoices(
      {name:'Safe Bet (65% win, 1.45x)',value:'safe'},
      {name:'Risky Bet (40% win, 2.3x)',value:'risky'},
      {name:'Reckless Bet (20% win, 4.4x)',value:'reckless'},
    )),
  new SlashCommandBuilder().setName('items').setDescription('View your weekly streak items'),
  new SlashCommandBuilder().setName('use').setDescription('Use one of your weekly streak items')
    .addStringOption(o => o.setName('item').setDescription('Which item').setRequired(true).addChoices(
      {name:'Sin Vacuum',value:'sinvacuum'},{name:'Shield',value:'shield'},{name:'Bomb',value:'bomb'},
      {name:'Knife',value:'knife'},{name:'Roast',value:'roast'},{name:'Super Vacuum',value:'supervacuum'},{name:'Detonator',value:'detonator'},
    ))
    .addUserOption(o => o.setName('target').setDescription('Who to use it on (not needed for Shield/Super Vacuum)')),
  new SlashCommandBuilder().setName('help').setDescription('Show all commands, or look up a specific game\'s rules')
    .addStringOption(o => o.setName('rules').setDescription('View a specific game\'s rules').setRequired(false).addChoices(
      { name: 'Cuarenta', value: 'cuarenta' },
      { name: 'Lotería', value: 'loteria' },
      { name: 'Rumble Slaughter', value: 'rumbleslaughter' },
      { name: 'Blackjack', value: 'blackjack' },
      { name: 'Memory', value: 'memory' },
      { name: 'Find the Cuy', value: 'findthecuy' },
      { name: 'Red Light, Green Light', value: 'redlight' },
      { name: 'Squid Games', value: 'squid' },
      { name: 'Tic-Tac-Bruh', value: 'tictactoe' },
      { name: 'Rigged Numbers', value: 'riggednumbers' },
      { name: 'FAFO', value: 'fafo' },
      { name: 'Walkin Red Flag', value: 'redflag' },
      { name: 'Regret Games', value: 'regretgames' },
      { name: 'Pick Me Pit', value: 'pickme' },
      { name: 'Drop It Like It\'s Hot', value: 'stickers' },
    )),
].map(cmd => cmd.toJSON());

// ── Ready ─────────────────────────────────────────────────────────────────────
client.once('clientReady', async () => {
  console.log(`<:checkmark:1495666088417956002> Play & Regret is online as ${client.user.tag}`);
  client.user.setActivity('/help | Play & Regret', { type: 4 });

  rsModule.init(client);
  autodropModule.init(client);

  // ── Squid Games / Red Light — bring every saved lobby & in-progress game back after a restart ──
  try { await squidModule.restore(client); } catch (e) { console.error('[Squid] restore failed', e); }

  // ── Drop It Like It's Hot — load enable/disable overrides, resolve any spawns left mid-flight ──
  const { db: dzDb } = require('./src/utils/database');
  try {
    await dropzoneModule.loadOverrides(dzDb);
  } catch (e) { console.error('[Drop It Like It\'s Hot] loadOverrides failed', e); }
  try {
    await dropzoneModule.reconcileOnStartup(client);
  } catch (e) { console.error('[Drop It Like It\'s Hot] reconcileOnStartup failed', e); }
  try {
    await dropzoneModule.initTimer(client);
    console.log('[Drop It Like It\'s Hot] initTimer completed');
    dropzoneModule.initSeasons();
  } catch (e) { console.error('[Drop It Like It\'s Hot] initTimer failed', e); }

  // ── Startup refund — refund any players stuck in games from before restart ──
  try {
    const { economy: econ } = require('./src/utils/database');
    const pending = await econ.getPendingRefunds();
    if (pending.length > 0) {
      console.log(`[Startup] Refunding ${pending.length} players from crashed games...`);
      for (const p of pending) {
        try {
          if (p.bet > 0) {
            // Refund into the SERVER wallet (guild_balances) — the one every game charges from
            const ch = await client.channels.fetch(p.channel_id).catch(() => null);
            const guildId = ch?.guild?.id || process.env.GUILD_ID;
            if (!guildId) { console.error(`[Startup] No guild for refund to ${p.username} (${p.game}) — left pending`); continue; }
            await guildEconomy.addFunds(guildId, p.user_id, p.username, p.bet, `Refund — ${p.game} interrupted by restart`);
            console.log(`[Startup] Refunded ${p.bet} sins to ${p.username} (${p.game})`);
            if (ch) await ch.send(`<:checkmark:1495666088417956002> **${p.username}** — refunded **${p.bet.toLocaleString()} Sins** from ${p.game} (bot restarted).`).catch(() => {});
          }
          await econ.untrackGameEntry(p.user_id, p.channel_id);   // only clear a row once it was actually handled
        } catch (err) { console.error(`[Startup] Refund failed for ${p.username}:`, err.message); }
      }
      console.log('[Startup] All pending refunds processed.');
    } else {
      console.log('[Startup] No pending refunds.');
    }
  } catch(e) {
    console.error('[Startup] Refund error:', e.message);
  }

  // ── Give confirm/cancel buttons ──────────────────────────────────────────────
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton()) return;
    if (interaction.customId.startsWith('give_confirm:')) {
      const [, senderId, targetId, amountStr] = interaction.customId.split(':');
      if (interaction.user.id !== senderId)
        return interaction.reply({ content: '<:wrong:1495666083594502174> This is not your transaction.', ephemeral: true });
      await interaction.deferUpdate();
      await economyModule.executeGive(senderId, targetId, parseInt(amountStr),
        async (data) => interaction.editReply({ embeds: typeof data === 'string' ? [] : data.embeds, content: typeof data === 'string' ? data : undefined, components: [] }),
        client, interaction.guild.id
      );
    }
    if (interaction.customId.startsWith('give_cancel:')) {
      const [, senderId] = interaction.customId.split(':');
      if (interaction.user.id !== senderId)
        return interaction.reply({ content: '<:wrong:1495666083594502174> This is not your transaction.', ephemeral: true });
      await interaction.update({ embeds: [
        new EmbedBuilder().setColor('#333333').setDescription('Transfer cancelled.')
      ], components: [] });
    }
  });
  rgModule.init(client);

  // Clear stuck RG season — admin/owner only
  client.on('messageCreate', async msg => {
    if (msg.author?.bot) return;
    if (msg.content?.trim() !== '!rgreset') return;
    try {
      const { db: resetDb } = require('./src/utils/database');
      await resetDb.run("UPDATE rg_seasons SET status = 'ended' WHERE status IN ('signup', 'active')");
      await msg.reply('<:checkmark:1495666088417956002> Regret Games cleared. You can now run `/rg startgame`.');
    } catch(e) {
      await msg.reply('<:wrong:1495666083594502174> Failed: ' + e.message);
    }
  });

  // ── Unified shop picker ──────────────────────────────────────────────────────
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isStringSelectMenu()) return;
    if (!interaction.customId.startsWith('shop_picker:')) return;
    try {
    const userId = interaction.customId.split(':')[1];
    if (interaction.user.id !== userId)
      return interaction.reply({ content: '<:wrong:1495666083594502174> This menu is not for you.', ephemeral: true }).catch(()=>{});

    await interaction.deferUpdate().catch(() => {});

    if (interaction.values[0] === 'rs') {
      // Show RS inventory/shop
      const fakeMsg = {
        channel: interaction.channel,
        author: interaction.user,
        member: interaction.member,
        guild: interaction.guild,
        reply: async (data) => interaction.followUp(typeof data === 'string' ? { content: data, ephemeral: true } : { ...data, ephemeral: true }),
        mentions: { users: { first: () => null } },
      };
      return rsModule.handleCommand(fakeMsg, [], 'rsinventory');
    }

    if (interaction.values[0] === 'rg') {
      return rgModule.shop(interaction);
    }
    if (interaction.values[0] === 'ttb') {
      const fakeMsg = {
        channel: interaction.channel,
        author: interaction.user,
        member: interaction.member,
        guild: interaction.guild,
        reply: async (data) => interaction.followUp(typeof data === 'string' ? { content: data, ephemeral: true } : { ...data, ephemeral: true }),
        mentions: { users: { first: () => null } },
      };
      return shopModule.handleCommand(fakeMsg, [], 'shop');
    }
    } catch(e) { console.error('[shop picker error]', e.message); }
  });
  jackpotModule.initScheduler(client);
  jackpotModule._client = client;

  try {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

    // One-time cleanup: wipe old guild-specific commands from when GUILD_ID was set,
    // so they don't show up as duplicates alongside the new global ones.
    const LEGACY_GUILD_ID = '1359027847418740838'; // The Board Princess
    await rest.put(Routes.applicationGuildCommands(client.user.id, LEGACY_GUILD_ID), { body: [] }).catch(() => {});

    await rest.put(Routes.applicationCommands(client.user.id), { body: slashCommands });
    console.log('<:checkmark:1495666088417956002> Slash commands registered globally');
  } catch (err) {
    console.error('<:wrong:1495666083594502174> Failed to register slash commands:', err.message);
  }
});

// ── Slash handler ─────────────────────────────────────────────────────────────
client.on('interactionCreate', async (interaction) => {
  if (interaction.isAutocomplete()) {
    try {
      if (interaction.commandName === 'cards') return await dropzoneModule.handleAutocomplete(interaction);
      if (interaction.commandName === 'cards-admin') return await dropzoneModule.handleAdminAutocomplete(interaction);
    } catch (e) { console.error('[autocomplete error]', e); }
    return;
  }
  if (interaction.isModalSubmit()) {
    if (interaction.customId.startsWith('oops_rich_modal:') ||
        interaction.customId.startsWith('sins_rich_modal:')) {
      return jackpotModule.handleModal(interaction);
    }
    if (interaction.customId.startsWith('bet_cmodal_')) {
      return bettingModule.handleModal(interaction);
    }
    if (interaction.customId.startsWith('rn_modal:')) {
      return riggedNumbersModule.handleModal(interaction);
    }
    return;
  }
  if (interaction.isStringSelectMenu()) {
    if (interaction.customId.startsWith('shop:')) return shopModule.handleSelect(interaction);
    const richMenus = ['richpot_view','richpot_draw','richpot_stop','richpot_entries','richpot_live'];
    if (richMenus.some(id => interaction.customId.startsWith(id))) return jackpotModule.handleSelect(interaction);
    return;
  }
  if (interaction.isButton()) {
    if (interaction.customId.startsWith('oops_rich_join:') ||
        interaction.customId.startsWith('sins_rich_join:')) {
      return jackpotModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('lot_')) {
      return loteriaModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('rn_setup:')) {
      return riggedNumbersModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('rn_join:') || interaction.customId.startsWith('rn_viewmembers:') || interaction.customId.startsWith('rn_start:')) {
      return riggedNumbersModule.handleLobbyButton(interaction);
    }
    if (interaction.customId.startsWith('fafo_join:') || interaction.customId.startsWith('fafo_cancel:') || interaction.customId.startsWith('fafo_startearly:')) {
      return fafoModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('rf_join:') || interaction.customId.startsWith('rf_viewmembers:') || interaction.customId.startsWith('rf_start:')) {
      return redflagModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('pm_join:') || interaction.customId.startsWith('pm_viewmembers:') || interaction.customId.startsWith('pm_start:')) {
      return pickmeModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('dz_catch:') || interaction.customId.startsWith('dz_trade_accept:') || interaction.customId.startsWith('dz_trade_decline:') || interaction.customId.startsWith('dz_book_page:') || interaction.customId.startsWith('dz_book_back:') || interaction.customId.startsWith('dz_collector:') || interaction.customId.startsWith('dz_lb_page:')) {
      return dropzoneModule.handleButton(interaction);
    }
    if (interaction.customId.startsWith('bet_resolve_') || interaction.customId.startsWith('bet_quick_') || interaction.customId.startsWith('bet_amt_') || interaction.customId.startsWith('bet_custom_') || interaction.customId.startsWith('bet_pick_') || interaction.customId.startsWith('bet_select_') || interaction.customId.startsWith('bet_cancel_')) {
      try {
        return await bettingModule.handleButton(interaction);
      } catch (err) {
        console.error('[Betting button error]', err);
        if (!interaction.replied && !interaction.deferred) {
          return interaction.reply({ content: 'Something went wrong with that bet action.', ephemeral: true }).catch(() => {});
        }
      }
    }
    return;
  }
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;
  try {
    // Economy
    if (['daily','cleanse','confess'].includes(commandName))
      return await dailyModule.handleSlash(interaction, commandName);
    if (commandName === 'shop') {
      const { StringSelectMenuBuilder, ActionRowBuilder } = require('discord.js');
      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`shop_picker:${interaction.user.id}`)
          .setPlaceholder('Which shop?')
          .addOptions([
            { label: '⚔️ Rumble Slaughter', value: 'rs', description: 'Backpacks, items and inventory' },
            { label: '☠️ Regret Games',     value: 'rg', description: 'Power-ups, shields and tricks' },
            { label: '<:conroller:1511532204415778897> Tic-Tac-Bruh',     value: 'ttb', description: 'Token store for TTB customization' },
          ])
      );
      return interaction.reply({ embeds: [
        new EmbedBuilder().setColor('#C9B1FF')
          .setTitle('<:pd_zPurple_Pin:1495665628672037046> Game Shop')
          .setDescription('Pick a game to view its shop:')
      ], components: [row], ephemeral: true });
    }
    if (commandName === 'rg') {
      const sub = interaction.options.getSubcommand();
      switch(sub) {
        // Host
        case 'startgame':   return await rgModule.startGame(interaction);
        case 'go':          return await rgModule.go(interaction);
        // Player
        case 'join':        return await rgModule.join(interaction);
        case 'vote':        return await rgModule.vote(interaction);
        case 'steal':       return await rgModule.steal(interaction);
        case 'betray':      return await rgModule.betray(interaction);
        case 'ally':        return await rgModule.ally(interaction);
        case 'breakally':   return await rgModule.breakAlly(interaction);
        case 'buy':         return await rgModule.buy(interaction);
        case 'status':      return await rgModule.status(interaction);
        case 'recap':       return await rgModule.recap(interaction);
      }
    }
    if (['sins','transfer','beg','leaderboard','profile','give','take','grantsins'].includes(commandName))
      return await economyModule.handleSlash(interaction, commandName);

    // Betting
    if (['createbet','bet','bets','betinfo','mybets','resolvebet','cancelbet','polymarket'].includes(commandName))
      return await bettingModule.handleSlash(interaction, commandName);

    // Drops
    if (['bigbag','drop'].includes(commandName))
      return await dropsModule.handleSlash(interaction, commandName);

    // Jackpot
    if (['richpot','lotteryjoin','jackpotdraw','jackpothistory','jackpotstart','jackpotstop','jackpotentries'].includes(commandName))
      return await jackpotModule.handleSlash(interaction);

    // TTB + Shop
    if (['tictacbruh','ttt'].includes(commandName))
      return await tttModule.handleSlash(interaction);
    if (['buy','inventory'].includes(commandName))
      return await shopModule.handleSlash(interaction);

    // Blackjack
    if (['blackjack'].includes(commandName))
      return await blackjackModule.handleSlash(interaction, commandName);

    // Lotería
    if (commandName === 'loteria')
      return await loteriaModule.handleSlash(interaction, commandName);

    // Cuarenta
    if (commandName === 'cuarenta')
      return await cuarentaModule.handleSlash(interaction, commandName);

    // Find the Cuy
    if (commandName === 'findthecuy')
      return await guineaModule.handleSlash(interaction, commandName);

    // Squid Games
    if (commandName === 'squid')
      return await squidModule.handleSlash(interaction);

    // Red Light, Green Light
    if (commandName === 'redlight')
      return await redlightModule.handleSlash(interaction);

    // Memory
    if (commandName === 'memory')
      return await memoryModule.handleSlash(interaction, commandName);

    // Rumble Slaughter
    if (['rumbleslaughter','openbackpack','rsinventory',
         'rsjoin','rskick','eras','rsmatchstats','rshalloffame','rsauto','rsautostop',
         'setemoji','addemoji','pickemoji','rig','unrig','staffrole','riggedmode','rigrandom','givebackpack'].includes(commandName))
      return await rsModule.handleSlash(interaction, commandName);

    // Help
    if (commandName === 'cancel') return await handleUniversalCancel(interaction);
    if (commandName === 'leave')  return await handleUniversalLeave(interaction);

    if (commandName === 'gamble') {
      const amount = interaction.options.getInteger('amount');
      const tier   = interaction.options.getString('tier');
      await interaction.deferReply();
      const fakeMsg = { author: interaction.user, reply: (d) => interaction.editReply(d) };
      return await gambleModule.gamble(fakeMsg, [String(amount), tier]);
    }
    if (commandName === 'autodrop') {
      const sub = interaction.options.getSubcommand();
      await interaction.deferReply({ ephemeral: sub !== 'setup' && sub !== 'status' && sub !== 'channels' });
      const targetChannel = interaction.options.getChannel?.('channel');
      const fakeMsg = {
        author: interaction.user, member: interaction.member, guild: interaction.guild,
        client: interaction.client, channel: interaction.channel,
        mentions: { channels: { first: () => targetChannel || null, values: () => (targetChannel ? [targetChannel] : []) } },
        reply: (d) => interaction.editReply(d),
      };
      const args = [sub];
      if (sub === 'setup') {
        args.push(
          String(interaction.options.getInteger('min_amount')),
          String(interaction.options.getInteger('max_amount')),
          String(interaction.options.getInteger('min_minutes')),
          String(interaction.options.getInteger('max_minutes')),
        );
      }
      return await autodropModule.handleCommand(fakeMsg, args, 'autodrop');
    }
    if (commandName === 'riggednumbers') {
      return await riggedNumbersModule.handleSlash(interaction, commandName);
    }
    if (commandName === 'fafo') {
      return await fafoModule.handleSlash(interaction, commandName);
    }
    if (commandName === 'redflag') {
      return await redflagModule.handleSlash(interaction, commandName);
    }
    if (commandName === 'pickme') {
      return await pickmeModule.handleSlash(interaction, commandName);
    }
    if (['confession','confessionchannel','confessiondelete'].includes(commandName)) {
      return await confessModule.handleSlash(interaction, commandName);
    }
    if (commandName === 'cards' || commandName === 'cards-admin') {
      return await dropzoneModule.handleSlash(interaction, commandName);
    }
    if (commandName === 'items') {
      await interaction.deferReply({ ephemeral: true });
      const fakeSource = { reply: (d) => interaction.editReply(d) };
      return await itemsModule.showItems(fakeSource, interaction.user.id, interaction.user.username);
    }
    if (commandName === 'use') {
      const itemArg = interaction.options.getString('item');
      const target  = interaction.options.getUser('target');
      await interaction.deferReply();
      const fakeMsg = {
        author: interaction.user, guild: interaction.guild, channel: interaction.channel,
        mentions: { users: { first: () => target || null } },
        reply: (d) => interaction.editReply(d),
      };
      return await itemsModule.useItem(fakeMsg, [itemArg]);
    }

    if (commandName === 'help') return await sendHelpSlash(interaction);

  } catch (err) {
    console.error(`Error in /${commandName}:`, err);
    const reply = { content: '<:wrong:1495666083594502174> Something went wrong! Please try again.', ephemeral: true };
    if (interaction.replied || interaction.deferred) interaction.followUp(reply).catch(() => {});
    else interaction.reply(reply).catch(() => {});
  }
});

// ── Prefix handler ─────────────────────────────────────────────────────────────
const PREFIX = process.env.PREFIX || '!';
// ── Detonator effect — deletes a detonated user's messages for their active window ──
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (itemsModule.isDetonated(message.author.id, message.channel.id)) {
    await message.delete().catch(() => {});
  }
});

// ── Red Light, Green Light — live typing race (steps on green, eliminated on red) ──
client.on('messageCreate', (message) => {
  if (message.author.bot) return;
  try { redlightModule.onMessage(message); } catch (err) { console.error('[redlight onMessage]', err); }
});

// ── Rigged Numbers guesses — plain numbers typed in a channel with an active game ──
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!riggedNumbersModule.activeGames.has(message.channel.id)) return;
  await riggedNumbersModule.handleGuess(message).catch(() => {});
});

// ── Drop It Like It's Hot — passive activity tracking toward natural spawns ──
client.on('messageCreate', async (message) => {
  if (message.author.bot || message.webhookId) return;
  if (!message.guild) return;
  await dropzoneModule.handleActivityMessage(message).catch(err => console.error('[Drop It Like It\'s Hot] activity error', err));
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;
  const args    = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift().toLowerCase();

  try {
    if (['daily','cleanse','confess'].includes(command))
      return await dailyModule.handleCommand(message, args, command);
    if (['balance','bal','sins','give','take','transfer','beg','leaderboard','lb','stats','profile','grantsins','richest','history','guide','faq','help'].includes(command))
      return await economyModule.handleCommand(message, args, command);

    if (command === 'gamble')
      return await gambleModule.gamble(message, args);
    if (command === 'items')
      return await itemsModule.showItems(message, message.author.id, message.author.username);
    if (command === 'use')
      return await itemsModule.useItem(message, args);

    if (['createbet','bet','bets','resolvebet','betinfo','cancelbet','mybets','polymarket'].includes(command))
      return await bettingModule.handleCommand(message, args, command);

    if (['bigbag','drop'].includes(command))
      return await dropsModule.handleCommand(message, args, command);

    if (command === 'autodrop')
      return await autodropModule.handleCommand(message, args, command);

    if (['riggednumbers','rignum'].includes(command))
      return await riggedNumbersModule.handleCommand(message, args, command);

    if (command === 'fafo')
      return await fafoModule.handleCommand(message, args, command);

    if (command === 'redflag')
      return await redflagModule.handleCommand(message, args, command);

    if (command === 'pickme')
      return await pickmeModule.handleCommand(message, args, command);

    if (['confession','confessionchannel','confessiondelete'].includes(command))
      return await confessModule.handleCommand(message, args, command);

    if (['jackpot','richpot','lottery','enter','lotteryenter','jackpotdraw','jackpothistory',
         'jackpotstart','jackpotstop','jackpotentries','potentries'].includes(command))
      return await jackpotModule.handleCommand(message, args, command);

    if (['ttt','tictactoe','tictacbruh'].includes(command))
      return await tttModule.handleCommand(message, args, command);

    if (['buy','myitems','inventory'].includes(command))
      return await shopModule.handleCommand(message, args, command);

    if (['blackjack','bj'].includes(command))
      return await blackjackModule.handleCommand(message, args, command);

    if (['loteria','loteria-manual','join','loteria-rules','loteriarules','loteria-go','loteriago','loteriamanugo','loteria-draw','loteriadraw'].includes(command))
      return await loteriaModule.handleCommand(message, args, command);

    if (['cuarenta','cuarenta-rules','cuarentarules','table','hand'].includes(command))
      return await cuarentaModule.handleCommand(message, args, command);

    if (command === 'findthecuy') return await guineaModule.handleCommand(message, args);

    if (['memory','memoryleaderboard'].includes(command))
      return await memoryModule.handleCommand(message, args, command);

    if (['rumbleslaughter','rs','rsjoin','rsenter','rskick','rsprofile','rsp','rsleaderboard','rslb','rsstats',
         'openbackpack','rsbag','rsinventory','rsinv','rschedule',
         'eras','rseras','rsmatchstats','rsrecap','rshalloffame','rshof',
         'rig','unrig','rigrole','rigrandom','riggedmode','staffrole','givebackpack',
         'setemoji','addemoji','pickemoji','animemoji','startgame','autorumble'].includes(command))
      return await rsModule.handleCommand(message, args, command);

    if (command === 'cancel') return await handleUniversalCancelMsg(message);
    if (command === 'leave')  return await handleUniversalLeaveMsg(message);
    // Regret Games prefix shortcuts
    if (command === 'rg') {
      const sub = args[0];
      const subArgs = args.slice(1);
      if (sub === 'startgame') return await rgModule.startGame({ ...message, options: { getInteger: (k) => k === 'fee' ? parseInt(subArgs.find(a => a.startsWith('fee:'))?.split(':')[1]) || 500 : null, getString: () => null }, guild: message.guild, channel: message.channel, member: message.member, user: message.author, reply: async (d) => message.reply(d), client: client });
      if (sub === 'go')        return await rgModule.go({ guild: message.guild, channel: message.channel, member: message.member, user: message.author, reply: async (d) => message.reply(d), client: client });
      if (sub === 'status')    return await rgModule.status({ guild: message.guild, channel: message.channel, member: message.member, user: message.author, reply: async (d) => message.reply(d) });
      if (sub === 'recap')     return await rgModule.recap({ guild: message.guild, channel: message.channel, member: message.member, user: message.author, reply: async (d) => message.reply(d) });
    }
    if (command === 'help' || command === 'commands')
      return await sendHelp(message, args);

  } catch (err) {
    console.error(`Error in !${command}:`, err);
    message.reply('<:wrong:1495666083594502174> Something went wrong!').catch(() => {});
  }
});

// ── Help ──────────────────────────────────────────────────────────────────────
const GAME_RULES = {
  cuarenta: () => cuarentaModule.getRulesText(),
  loteria: () => loteriaModule.getRulesText(),
  rumbleslaughter: () => `<:sword_tbp:1532592707548090559> **Rumble Slaughter — How to Play**\nHost opens the arena, players join by wagering the entry fee. Once started, it's a randomized battle royale — every round, players are matched up in duels (weighted by power/rig/weapons), losers get eliminated, chaos events can strike at random. Last one standing wins the pot. Earn XP and level up your emoji, collect backpacks with weapon gear, and pick an era for flavor. Auto-scheduling and role-restricted matches available via \`/rsauto\` and \`role:\` options.`,
  blackjack: () => `<a:cards:1511530261551124561> **Blackjack — How to Play**\nStandard blackjack rules. Everyone antes the entry fee, cards are dealt, hit or stand to get as close to 21 without going over. Beat the dealer's hand to win your bet back plus more. Solo mode plays just you vs the dealer; Multiplayer lets several people join the same table.`,
  memory: () => `<a:brain:1511530555588612126> **Memory Game — How to Play**\nA grid of face-down emoji cards. Flip two at a time trying to find a matching pair. Solo mode races the clock; Multiplayer takes turns — whoever finds the most pairs by the end wins the pot.`,
  findthecuy: () => `<a:GuineaPig_tbpbots:1544900084410490910> **Find the Cuy — How to Play**\nA cuy hides in one of 9 cells each round. Click the cell you think it's in — whoever finds it first scores. A wrong click locks you out for that round. Rounds keep going until someone reaches the target number of cuys and wins the pot.`,
  squid: () => `😈 **Play & Regret — Squid Games**\nHosts run \`/squid host\`: a **Full Tournament** (🚦 Red Light, Green Light → 🎠 Mingle → 🌉 Glass Bridge → 🎰 The Final Regret, one champion) or any single game.\nRegister with the Join button once — survivors advance automatically. Use \`/squid rules\` for each game's rules.`,
  redlight: () => `😈 **Red Light, Green Light — How to Play**\n🟢 GREEN: every *original* message you type is 1 step (max 1 per second). Repeats, copy-paste and tiny edits don't count.\n🔴 RED: send *anything* and you're eliminated.\nFirst to the finish line wins the pot; if rounds run out, most steps wins.`,
  tictactoe: () => `⚔️ **Tic-Tac-Bruh — How to Play**\nClassic tic-tac-toe, wagered. Challenge a specific player or open it up for anyone to accept. Get three in a row to win the bet — or play against the bot if nobody's around.`,
  riggednumbers: () => `<a:guess:1542348901217075200> **Rigged Numbers — How to Play**\nHost sets a number range and privately picks a secret number nobody else sees. Once the host clicks Start, anyone can guess by typing a number in chat. Wrong guesses get a higher/lower hint reaction — first correct guess wins.`,
  fafo: () => `<a:devil:1544848380805513266> **FAFO (Fuck Around & Find Out) — How to Play**\nWager your sins. Each round, decide to Cash Out (lock in your current pot safely) or Fuck Around (push your luck for a bigger pot, with a real chance of losing it all). The risk climbs every round. If you get caught, you lose your original wager and gain regret — but you keep whatever you already cashed out. Last player standing gets an optional Final FAFO for a bonus jackpot.`,
  redflag: () => `<a:redflag:1545091812924858469> **Walkin Red Flag — How to Play**\nEach round, 2-4 random players get accused of a fictional red-flag scenario. Everyone else votes who to flag; the accused can defend themselves (or use a collected ability to fight back). Collect 3 red flags and you're eliminated. Last two players face a Final Background Check — come out looking less shady to win.`,
  regretgames: () => `<:play_regret_bot:1521042618744700938> **Regret Games — How to Play**\nA multi-day survival season, staff-hosted. Everyone pays entry, then over several days the arena runs story beats, votes, and chaos events that eliminate players one at a time. Survive to the end to win the majority of the pot and the Regret Royalty title.`,
  pickme: () => `<a:kiss:1545098398565142601> **Pick Me Pit — How to Play**\nEach round, 2-4 random players get tagged with a ridiculous "pick me" accusation. Everyone votes who deserves The Pit — one elimination per round, no threshold. Collect powers (immunity, vote redirects, double votes, vote cancels) to survive longer. Last one standing wins.`,
  stickers: () => `👻 **Drop It Like It's Hot — How to Play**\nJust chat! Enough real conversation in an allowed channel randomly spawns a collectible drop with a CATCH button. First click opens a 5-second window — anyone can jump in, then one random winner takes it. Higher rarities are rarer and stick around longer before escaping.\n\nUse \`/cards book\` to see your collection, \`/cards missing\` for what you don't have, \`/cards trade\` to swap 1-for-1 with someone, and \`/cards exchange\` to turn duplicates into sins.`,
};

async function sendHelpSlash(interaction) {
  const rulesGame = interaction.options.getString('rules');
  if (rulesGame && GAME_RULES[rulesGame]) {
    return interaction.reply({ content: GAME_RULES[rulesGame](), ephemeral: true });
  }
  await interaction.reply({ embeds: buildHelpEmbeds(), ephemeral: true });
}
async function sendHelp(message, args = []) {
  const rulesGame = (args[0] || '').toLowerCase();
  if (GAME_RULES[rulesGame]) {
    return message.reply(GAME_RULES[rulesGame]());
  }
  return message.reply({ embeds: buildHelpEmbeds() });
}

function buildHelpEmbeds() {
  const main = new EmbedBuilder()
    .setColor('#FFE4A0')
    .setTitle(`${E.BB_COIN} Play & Regret — Commands`)
    .setDescription('Use `/command` or `!command` — both work!\nMost games take `fee:true/false` right on the start command to charge sins or play free.\n\u200b')
    .addFields(
      { name: `${E.BB_COIN} Economy`, value: [
        '`/balance` `!bal` — Check your sins balance',
        '`/daily` `!daily` — Claim daily sins (every 7th day drops a bonus item)',
        '`/beg` `!beg` — Beg for sins (1hr cooldown)',
        '`/transfer @user amount` — Send sins',
        '`/leaderboard` `!lb` — All members ranked, with a Regrets button',
        '`/profile` `!profile` — Your stats',
        '`/gamble amount tier` — Bet sins on safe/risky/reckless odds',
        '`/items` `!items` — View your weekly streak items',
        '`/use item @target` — Use a weekly item',
      ].join('\n') },
      { name: `${E.BET_DICE} Bet & Regret`, value: [
        '`/createbet title` — Create a yes/no bet',
        '`/bet id side amount` — Place a bet',
        '`/bets` — Open bets',
        '`/resolvebet id outcome` — *(Admin)* Resolve',
        '`/polymarket` — Browse Polymarket',
      ].join('\n') },
      { name: `💸 Drops`, value: [
        '`/drop amount` — Drop sins, first click wins',
        '`/bigbag amount` — Throw a bag, everyone grabs',
        '`/autodrop setup` — *(Admin)* Random auto-drops across the server',
      ].join('\n') },
      { name: `<a:jackpot:1479203793806557385> Rich Pot`, value: [
        '`/richpot` — View the jackpot',
        '`/lotteryjoin number` — Enter (400 sins, pick 1-100)',
        '`/jackpothistory` — Past winners',
        '`/jackpotstart` *(Admin)* — Start a pot',
      ].join('\n') },
    )
    .setFooter({ text: 'Page 1/3 • Play & Regret' });

  const games = new EmbedBuilder()
    .setColor('#FFB3B3')
    .setTitle('<:conroller:1511532204415778897> Games — Commands')
    .addFields(
      { name: '✖️ Tic-Tac-Bruh', value: [
        '`/tictacbruh bet` — Challenge someone (bet required)',
        '`/inventory` — View & equip your tokens',
      ].join('\n') },
      { name: '<a:cards:1511530261551124561> Blackjack', value: '`/blackjack bet` — Solo or Multiplayer vs dealer' },
      { name: '🎴 Lotería', value: [
        '`/loteria bet` — Start a Lotería game',
        '`/help rules:loteria` — How to play',
      ].join('\n') },
      { name: '<a:cards:1511530261551124561> Cuarenta', value: [
        '`/cuarenta bet` — Start Cuarenta (1v1 or 2v2)',
        '`/help rules:cuarenta` — How to play',
      ].join('\n') },
      { name: '🐹 Find the Cuy', value: '`/findthecuy` — Click the hidden cuy to win!' },
      { name: '😈 Red Light, Green Light', value: '`/redlight` — Type to run, freeze on red! (Event Hosts)' },
      { name: '🦑 Squid Games', value: '`/squid host` — Tournament or single game (Event Hosts) • `/squid rules`' },
      { name: '<a:brain:1511530555588612126> Memory', value: '`/memory` — Match emoji pairs (solo or multiplayer)' },
      { name: '🎲 Rigged Numbers', value: '`/riggednumbers min max` — Secretly pick a number, first correct guess wins' },
      { name: '🧨 Fuck Around & Find Out', value: '`/fafo` — *(Admin)* Push-your-luck wagering game' },
      { name: '🚩 Walkin Red Flag', value: [
        '`/redflag [prize]` — *(Admin)* Accuse, defend, survive',
        '`!redflag stats` — Your red flag record',
      ].join('\n') },
      { name: '<a:kiss:1545098398565142601> Pick Me Pit', value: [
        '`/pickme [prize]` — *(Admin)* Vote out the most pick me player',
        '`!pickme stats` — Your Pick Me Pit record',
      ].join('\n') },
      { name: '<a:pray:1495665631775817778> Confession Box', value: [
        '`/confession text` — Confess something anonymously',
        '`/confessionchannel #channel` — *(Admin)* Set where confessions post',
        '`/confessiondelete number` — *(Admin)* Remove a confession',
      ].join('\n') },
      { name: '🗡️ Rumble Slaughter', value: [
        '`/rumbleslaughter bet [timestamp]` — Start the arena',
        '`!rsjoin` or click Join — Enter',
        '`/rskick @user` — *(Admin)* Remove + refund a signed-up player',
        '`/rsauto` — Auto-post recurring matches (by time and/or player count)',
        '`!rsprofile` — Level, power, kills, gear, all in one place',
        '`!rsleaderboard` — XP leaderboard',
        '`/openbackpack` — Open a backpack',
      ].join('\n') },
    )
    .setFooter({ text: 'Page 2/3 • Play & Regret' });

  const cards = new EmbedBuilder()
    .setColor('#FFE4A0')
    .setTitle('👻 Drop It Like It\'s Hot — Cards')
    .setDescription('Just chat! Real conversation in an allowed channel spawns collectible cards with a CATCH button. `/help rules:stickers` explains how drops work.\n\u200b')
    .addFields(
      { name: '📖 Your collection', value: [
        '`/cards book [user]` — See a collection and completion %',
        '`/cards missing` — Cards you don\'t have yet',
        '`/cards view card` — Look at one card',
        '`/cards duplicates` — Your spares and how many of each',
        '`/cards leaderboard` — Top collectors',
      ].join('\n') },
      { name: '🔁 Trade & exchange', value: [
        '`/cards trade @user offer request` — Swap one of your spares for one of theirs',
        '`/cards exchange` — Turn spares into sins (all duplicates, or one card)',
      ].join('\n') },
      { name: '🎁 Gifting', value: [
        '`/cards gift @user card` — *(Approved gifters)* Give any card; Collector cards only if you were allowed them. It is a new card, not taken from your own collection, and can\'t go to someone who already owns it. 1 gift per 24 hours.',
        '`/cards-admin giftpermission @user Add/Remove collectors:True/False` — *(Owner)* Approve or remove a gifter, and choose if they can gift Collector cards',
        '`/cards-admin giftlist` — *(Owner)* See who is approved and who can gift Collectors',
      ].join('\n') },
      { name: '🛠️ Card admin', value: [
        '`/cards-admin spawn [card]` — Force a drop',
        '`/cards-admin remove @user card` — Take card copies away',
        '`/cards-admin enable` / `disable card` — Turn a card on or off for drops',
        '`/cards-admin spawnchannel` `exchangechannel` `pingrole` `timer` — Where, when and who gets pinged',
        '`/cards-admin missing` `spawnlog` — Stats and the spawn/gift log',
      ].join('\n') },
    )
    .setFooter({ text: 'Page 3/3 • Play & Regret' });

  return [main, games, cards];
}

// ── Universal Cancel ─────────────────────────────────────────────────────────
async function handleUniversalCancel(interaction) {
  await interaction.deferReply({ ephemeral: false }).catch(() => {});
  const ch = interaction.channel;
  const userId = interaction.user.id;
  const username = interaction.user.username;
  const fakeReply = async (msg) => interaction.editReply(typeof msg === 'string' ? { content: msg } : msg);
  return await tryCancelAll(ch, userId, username, fakeReply, interaction.guild?.id);
}

async function handleUniversalCancelMsg(message) {
  const ch = message.channel;
  const userId = message.author.id;
  const username = message.author.username;
  return await tryCancelAll(ch, userId, username, msg => message.reply(msg), message.guild?.id);
}

// ─── Universal Leave ──────────────────────────────────────────────────────────
async function handleUniversalLeave(interaction) {
  const userId   = interaction.user.id;
  const username = interaction.user.username;
  const channel  = interaction.channel;
  const guildId  = interaction.guild?.id;
  await interaction.deferReply({ ephemeral: true });
  const msg = await tryLeave(channel, userId, username, guildId);
  return interaction.editReply(msg);
}

async function handleUniversalLeaveMsg(message) {
  const userId   = message.author.id;
  const username = message.author.username;
  const channel  = message.channel;
  const guildId  = message.guild?.id;
  const msg = await tryLeave(channel, userId, username, guildId);
  return message.reply(msg);
}

async function tryLeave(channel, userId, username, guildId) {
  const channelId = channel.id;
  const { db: leaveDb, economy: leaveEconomy } = require('./src/utils/database');

  // ── Regret Games ────────────────────────────────────────────────────────────
  try {
    const resolvedId = guildId || '';
    const rgSeason = resolvedId
      ? await leaveDb.get("SELECT * FROM rg_seasons WHERE guild_id = $1 AND status = 'signup'", [resolvedId]).catch(() => null)
      : null;
    const rgPlayer = rgSeason
      ? await leaveDb.get('SELECT * FROM rg_players WHERE season_id = $1 AND user_id = $2', [rgSeason.id, userId]).catch(() => null)
      : null;

    if (rgPlayer) {
      await leaveDb.run('DELETE FROM rg_players WHERE season_id = $1 AND user_id = $2', [rgSeason.id, userId]);
      await leaveDb.run('UPDATE rg_seasons SET pot = pot - $1 WHERE id = $2', [rgSeason.entry_fee, rgSeason.id]);
      await guildEconomy.addFunds(guildId, userId, username, rgSeason.entry_fee, 'Regret Games leave refund');
      await channel.send(`<:wrong:1495666083594502174> **${username}** left the Regret Games. Refunded **${rgSeason.entry_fee} sins**. *Smart.*`).catch(() => {});
      return `<:checkmark:1495666088417956002> You left the Regret Games. **${rgSeason.entry_fee} sins** refunded.`;
    }
  } catch(e) {}

  // ── Rumble Slaughter ─────────────────────────────────────────────────────────
  try {
    const rsGame = rsModule.activeGames?.get(channelId);
    if (rsGame && rsGame.phase === 'signup') {
      const rsPlayer = rsGame.players?.find(p => p.user_id === userId);
      if (rsPlayer) {
        rsGame.players = rsGame.players.filter(p => p.user_id !== userId);
        await guildEconomy.addFunds(guildId || channel.guild?.id, userId, username, rsGame.bet, 'Rumble Slaughter leave refund');
        await channel.send(`<:wrong:1495666083594502174> **${username}** left Rumble Slaughter. Refunded **${rsGame.bet} sins**.`).catch(() => {});
        return `<:checkmark:1495666088417956002> You left Rumble Slaughter. **${rsGame.bet} sins** refunded.`;
      }
    }
  } catch(e) {}

  // ── Blackjack ────────────────────────────────────────────────────────────────
  try {
    const bjGames = blackjackModule?.activeGames;
    if (bjGames?.has(channelId)) {
      const fakeMsg = { channel, author: { id: userId }, member: { permissions: { has: () => true } }, reply: () => {} };
      await blackjackModule.handleCommand(fakeMsg, [], 'stand');
      return `<:checkmark:1495666088417956002> You stood in Blackjack.`;
    }
  } catch(e) {}

  // ── Lotería ──────────────────────────────────────────────────────────────────
  try {
    const loteriaActive = require('./src/games/loteria');
    if (loteriaActive?.activeGames?.has(channelId)) {
      await loteriaActive.leaveGame?.(channelId, userId);
      return `<:checkmark:1495666088417956002> You left Lotería.`;
    }
  } catch(e) {}

  return `<:wrong:1495666083594502174> No active game found to leave in this channel.`;
}

async function tryCancelAll(channel, userId, username, replyFn, guildId = null) {
  const channelId = channel.id;
  let cancelled = false;
  let cancelMsg = '';

  // Try TTB — only if game exists in map
  try {
    const tttGames = tttModule.activeGames;
    if (tttGames && tttGames.has(channelId)) {
      const realMember = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      let tttReply = '';
      const fakeMsg = { channel, author: { id: userId }, member: realMember, commandName: null, reply: (m) => { tttReply = typeof m === 'string' ? m : (m?.content || ''); } };
      await tttModule.cancelGame(fakeMsg);
      if (tttReply.includes('<:wrong:')) {
        return replyFn(tttReply);
      }
      cancelMsg = tttReply || '<:checkmark:1495666088417956002> Tic-Tac-Bruh cancelled and refunded.';
      cancelled = true;
    }
  } catch(e) {}

  // Try Blackjack — only if game exists in map
  try {
    if (!cancelled && blackjackModule.activeGames && blackjackModule.activeGames.has(channelId)) {
      const realMember = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      let bjReply = '';
      await blackjackModule.handleCommand(
        { channel, author: { id: userId }, member: realMember, reply: (m) => { bjReply = typeof m === 'string' ? m : (m?.content || ''); } },
        [], 'cancelblackjack'
      );
      if (bjReply.includes('<:wrong:')) {
        return replyFn(bjReply);
      }
      cancelMsg = bjReply || '<:checkmark:1495666088417956002> Blackjack cancelled and refunded.';
      cancelled = true;
    }
  } catch(e) {}

  // Try Squid Games
  try {
    if (!cancelled && squidModule.sessions.has(channelId)) {
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const r = await squidModule.cancel(channel, userId, member);
      return replyFn(r.msg);
    }
  } catch(e) {}

  // Try Red Light, Green Light
  try {
    if (!cancelled && redlightModule.activeGames.has(channelId)) {
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const r = await redlightModule.cancel(channel, userId, member);
      return replyFn(r.msg);
    }
  } catch(e) {}

  // Try Find the Cuy
  try {
    const { activeGames: cuyGames } = require('./src/games/guineapig');
    if (cuyGames?.has(channelId)) {
      const g = cuyGames.get(channelId);
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const isHost  = g.hostId === userId;
      const isAdmin = require('./src/utils/hostAccess').canHost(member);
      if (!isHost && !isAdmin) {
        return replyFn('<:wrong:1495666083594502174> Only the host or admins can cancel.');
      }
      if (g.phase !== 'signup') return replyFn('<:wrong:1495666083594502174> The game is already running. Too late.');
      g.cancelled = true;
      cuyGames.delete(channelId);
      if (g?.timer) clearTimeout(g.timer);
      for (const p of (g?.players || []))
        await guildEconomy.addFunds(channel.guild.id, p.id, p.username, g.bet, 'Find the Cuy cancelled').catch(() => {});
      await economy.untrackGameChannel(channelId).catch(() => {});
      return replyFn(`<:checkmark:1495666088417956002> Find the Cuy cancelled. Players refunded.`);
    }
  } catch(e) {}

  // Try Memory
  try {
    if (memoryModule.activeGames?.has(channelId)) {
      const g = memoryModule.activeGames.get(channelId);
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const isHost  = g.hostId === userId;
      const isAdmin = require('./src/utils/hostAccess').canHost(member);
      if (!isHost && !isAdmin) {
        return replyFn('<:wrong:1495666083594502174> Only the host or admins can cancel.');
      }
      if (g.phase && g.phase !== 'signup') {
        return replyFn('<:wrong:1495666083594502174> The game is already running. Too late.');
      }
      memoryModule.activeGames.delete(channelId);
      await economy.untrackGameChannel(channelId).catch(() => {});
      for (const p of (g?.players || []))
        await guildEconomy.addFunds(channel.guild.id, p.id, p.username, g.bet, 'Memory Game cancelled').catch(() => {});
      return replyFn(`<:checkmark:1495666088417956002> Memory Game cancelled. Players refunded.`);
    }
  } catch(e) {}

  // Try Rigged Numbers
  try {
    if (!cancelled && riggedNumbersModule.activeGames.has(channelId)) {
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const result = await riggedNumbersModule.cancelViaUniversal(channel, userId, member);
      if (result?.blocked) {
        return replyFn('<:wrong:1495666083594502174> Only the host or admins can cancel.');
      }
      if (result) {
        cancelMsg = `<:checkmark:1495666088417956002> Rigged Numbers cancelled. The number was **${result.secretNumber}**.`;
        cancelled = true;
      }
    }
  } catch(e) {}

  // Try FAFO
  try {
    if (!cancelled && fafoModule.activeSessions.has(channelId)) {
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const result = await fafoModule.cancelViaUniversal(channel, userId, member);
      if (result?.blocked) {
        return replyFn(result.reason === 'running'
          ? '<:wrong:1495666083594502174> FAFO already started — can\'t cancel mid-session.'
          : '<:wrong:1495666083594502174> Only the host or admins can cancel.');
      }
      if (result) {
        cancelMsg = `<:checkmark:1495666088417956002> FAFO session cancelled. **${result.refunded}** player(s) refunded.`;
        cancelled = true;
      }
    }
  } catch(e) {}

  // Try Walkin Red Flag
  try {
    if (!cancelled && redflagModule.activeGames.has(channelId)) {
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const result = await redflagModule.cancelViaUniversal(channel, userId, member);
      if (result?.blocked) {
        return replyFn(result.reason === 'running'
          ? '<:wrong:1495666083594502174> Walkin Red Flag already started — can\'t cancel mid-session.'
          : '<:wrong:1495666083594502174> Only the host or admins can cancel.');
      }
      if (result) {
        cancelMsg = `<:checkmark:1495666088417956002> Walkin Red Flag cancelled.`;
        cancelled = true;
      }
    }
  } catch(e) {}

  // Try Pick Me Pit
  try {
    if (!cancelled && pickmeModule.activeGames.has(channelId)) {
      const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
      const result = await pickmeModule.cancelViaUniversal(channel, userId, member);
      if (result?.blocked) {
        return replyFn(result.reason === 'running'
          ? '<:wrong:1495666083594502174> Pick Me Pit already started — can\'t cancel mid-session.'
          : '<:wrong:1495666083594502174> Only the host or admins can cancel.');
      }
      if (result) {
        cancelMsg = `<:checkmark:1495666088417956002> Pick Me Pit cancelled.`;
        cancelled = true;
      }
    }
  } catch(e) {}

  // Try Lotería — only if active game map has this channel
  try {
    if (!cancelled) {
      const { activeGames: loteriaGames } = require('./src/games/loteria');
      if (loteriaGames && loteriaGames.has(channelId)) {
        let lotReply = '';
        await loteriaModule.cancelGame(channelId, userId, (m) => { lotReply = typeof m === 'string' ? m : (m?.content || ''); });
        if (lotReply.includes('<:wrong:')) {
          return replyFn(lotReply);
        }
        cancelMsg = lotReply || '<:checkmark:1495666088417956002> Lotería cancelled and refunded.';
        cancelled = true;
      }
    }
  } catch(e) {}

  // Try Cuarenta — only if active game exists
  try {
    if (!cancelled) {
      const { activeGames: cuarentaGames } = require('./src/games/cuarenta');
      if (cuarentaGames && cuarentaGames.has(channelId)) {
        let cqReply = '';
        await cuarentaModule.handleCommand(
          { channel, author: { id: userId }, reply: (m) => { cqReply = typeof m === 'string' ? m : (m?.content || ''); }, mentions: { users: { first: () => null } } },
          [], 'cancelcuarenta'
        );
        if (cqReply.includes('<:wrong:')) {
          return replyFn(cqReply);
        }
        cancelMsg = cqReply || '<:checkmark:1495666088417956002> Cuarenta cancelled and refunded.';
        cancelled = true;
      }
    }
  } catch(e) {}

  // Try Regret Games — check by guild ID from message
  try {
    if (!cancelled) {
      const { db: rgDb, economy: rgEconomy } = require('./src/utils/database');
      const resolvedGuildId = guildId || channel?.guild?.id || '';
      if (resolvedGuildId) {
        const rgActive = await rgDb.get(
          "SELECT id, guild_id FROM rg_seasons WHERE guild_id = $1 AND status IN ('signup','active')",
          [resolvedGuildId]
        ).catch(() => null);
        if (rgActive) {
          const member = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
          const isAdmin = member && (member.permissions.has('Administrator') || member.roles.cache.some(r => r.name === (process.env.ADMIN_ROLE || 'Admin')));
          if (!isAdmin) {
            return replyFn('<:wrong:1495666083594502174> Only admins can cancel Regret Games.');
          }
          // Clear all running timers
          const rgMod = require('./src/games/regretgames');
          const activeRGGames = rgMod.activeRGGames;
          const timers = activeRGGames ? (activeRGGames.get(resolvedGuildId) || []) : [];
          timers.forEach(t => clearTimeout(t));
          if (activeRGGames) activeRGGames.delete(resolvedGuildId);
          // Refund players
          const players = await rgDb.all("SELECT * FROM rg_players WHERE season_id = $1", [rgActive.id]).catch(() => []);
          const season  = await rgDb.get("SELECT * FROM rg_seasons WHERE id = $1", [rgActive.id]).catch(() => null);
          if (season) {
            const refundPer = season.entry_fee || 0;
            for (const p of players) await rgEconomy.addFunds(p.user_id, refundPer, 'Regret Games cancelled refund').catch(() => {});
          }
          await rgDb.run("UPDATE rg_seasons SET status = 'ended' WHERE id = $1", [rgActive.id]).catch(() => {});
          cancelMsg = `<:checkmark:1495666088417956002> Regret Games cancelled. ${players.length} player(s) refunded.`;
          cancelled = true;
        }
      }
    }
  } catch(e) { console.error('[cancel RG error]', e); }

  // Try Rumble Slaughter — only if a pending schedule or active game exists
  try {
    if (!cancelled) {
      const { db } = require('./src/utils/database');
      const rsActive = await db.get(
        "SELECT id FROM rs_schedules WHERE channel_id = ? AND status = 'pending'",
        [channelId]
      ).catch(() => null);
      if (rsActive) {
        const realMember = channel.guild ? await channel.guild.members.fetch(userId).catch(() => null) : null;
        let rsReply = '';
        await rsModule.handleCommand(
          { channel, author: { id: userId, username }, member: realMember, reply: (m) => { rsReply = typeof m === 'string' ? m : (m?.content || ''); }, mentions: { users: { first: () => null } } },
          [], 'cancelevent'
        );
        if (rsReply.includes('<:wrong:')) {
          return replyFn(rsReply);
        }
        cancelMsg = rsReply || '<:checkmark:1495666088417956002> Rumble Slaughter cancelled and players refunded.';
        cancelled = true;
      }
    }
  } catch(e) {}

  if (!cancelled) {
    return replyFn('<:wrong:1495666083594502174> No active game found in this channel.');
  }
  return replyFn(cancelMsg);
}

// ── Boot ────────────────────────────────────────────────────────────────────────
const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('<:wrong:1495666083594502174> DISCORD_TOKEN is not set!');
  process.exit(1);
}

initDB()
  .then(async () => {
    await shopUtil.init();
    await jackpotUtil.init();
    client.login(token);
  })
  .catch(err => {
    console.error('<:wrong:1495666083594502174> Failed to initialize database:', err);
    process.exit(1);
  });
